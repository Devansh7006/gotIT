import json
import math
from datetime import datetime
from typing import List, Dict, Any, Tuple, Optional

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import rapidfuzz

import config
from db import get_main_db, get_all_zones, get_zone_by_id
from normaliser import clean_text

# Colour neighbours according to spec
NEIGHBOUR_COLOUR_PAIRS = {
    frozenset(["blue", "purple"]),
    frozenset(["grey", "black"]),
    frozenset(["grey", "silver"]),
    frozenset(["red", "pink"]),
    frozenset(["red", "purple"]),
    frozenset(["white", "silver"]),
    frozenset(["white", "cream"]),
    frozenset(["brown", "yellow"])
}

def haversine_distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371000.0  # Earth radius in meters
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return R * c

def score_category(lost_cat: str, found_cat: str, groups: Dict[str, List[str]]) -> Tuple[float, Optional[str]]:
    if not lost_cat or not found_cat or lost_cat == "other" or found_cat == "other":
        return 0.0, None
    if lost_cat == found_cat:
        display_name = lost_cat.replace("_", " ")
        return config.WEIGHT_CATEGORY_EXACT, f"category: {display_name}"
    
    # Check category groups
    for grp_name, cat_list in groups.items():
        if lost_cat in cat_list and found_cat in cat_list:
            return config.WEIGHT_CATEGORY_GROUP, f"category group: {lost_cat} ≈ {found_cat}"
            
    return 0.0, None

def score_colour(lost_colours: List[str], found_colours: List[str]) -> Tuple[float, Optional[str]]:
    # Missing/unknown on either side is neutral (7 points)
    if not lost_colours or not found_colours:
        return config.WEIGHT_COLOUR_UNKNOWN, None

    overlap = set(lost_colours) & set(found_colours)
    if overlap:
        matched = ", ".join(sorted(list(overlap)))
        return config.WEIGHT_COLOUR_EXACT, f"colour: {matched}"

    # Check neighbouring shades
    for c1 in lost_colours:
        for c2 in found_colours:
            if frozenset([c1, c2]) in NEIGHBOUR_COLOUR_PAIRS:
                return config.WEIGHT_COLOUR_NEIGHBOUR, f"colour: {c1} ≈ {c2}"

    # Real clash
    return config.WEIGHT_COLOUR_CLASH, None

def score_location(
    lost_zone_id: Optional[int],
    found_zone_id: Optional[int],
    lost_lat: Optional[float],
    lost_lng: Optional[float],
    found_lat: Optional[float],
    found_lng: Optional[float],
    zones_map: Dict[int, Dict[str, Any]]
) -> Tuple[float, Optional[str]]:
    if not lost_zone_id or not found_zone_id:
        return config.WEIGHT_LOCATION_UNKNOWN, None

    lost_zone = zones_map.get(lost_zone_id)
    found_zone = zones_map.get(found_zone_id)
    
    lost_name = lost_zone["name"] if lost_zone else f"Zone {lost_zone_id}"
    found_name = found_zone["name"] if found_zone else f"Zone {found_zone_id}"

    if lost_zone_id == found_zone_id:
        return config.WEIGHT_LOCATION_SAME, f"same zone: {lost_name}"

    # Check nearby zones
    lost_nearby = lost_zone.get("nearby_zone_ids", []) if lost_zone else []
    found_nearby = found_zone.get("nearby_zone_ids", []) if found_zone else []

    if found_zone_id in lost_nearby or lost_zone_id in found_nearby:
        return config.WEIGHT_LOCATION_NEARBY, f"nearby zone: {lost_name} ≈ {found_name}"

    # Scale down by geographic distance if lat/lng available
    if lost_lat is not None and lost_lng is not None and found_lat is not None and found_lng is not None:
        dist = haversine_distance_meters(lost_lat, lost_lng, found_lat, found_lng)
        if dist <= 120.0:
            return 6.0, f"within {int(dist)}m"
        elif dist <= 300.0:
            return 4.0, f"within {int(dist)}m"
        elif dist <= 600.0:
            return 2.0, f"distance: {int(dist)}m"
        else:
            return 1.0, None

    return 2.0, None

def score_time(lost_time_str: str, found_time_str: str) -> Tuple[float, Optional[str]]:
    try:
        t_lost = datetime.fromisoformat(lost_time_str.replace("Z", ""))
        t_found = datetime.fromisoformat(found_time_str.replace("Z", ""))
    except Exception:
        return 0.0, None

    diff_seconds = (t_found - t_lost).total_seconds()
    if diff_seconds < 0:
        # Found before lost scores zero
        return config.WEIGHT_TIME_BEFORE, None

    hours = diff_seconds / 3600.0
    days = hours / 24.0

    if hours <= 24.0:
        h_int = max(1, int(round(hours)))
        return config.WEIGHT_TIME_24H, f"found {h_int}h after loss"
    elif days <= 3.0:
        d_int = int(round(days))
        return config.WEIGHT_TIME_3D, f"found {d_int}d after loss"
    elif days <= 7.0:
        d_int = int(round(days))
        return config.WEIGHT_TIME_7D, f"found {d_int}d after loss"
    else:
        return 1.0, None

def score_brand_and_marks(
    lost_brand: Optional[str],
    found_brand: Optional[str],
    lost_marks: List[str],
    found_marks: List[str]
) -> Tuple[float, List[str]]:
    score = 0.0
    reasons = []

    # Brand match (max 3 points, missing = 1)
    if lost_brand and found_brand:
        if clean_text(lost_brand) == clean_text(found_brand):
            score += config.WEIGHT_BRAND_MATCH
            reasons.append(f"brand: {lost_brand}")
        else:
            # Brand clash scores 0 for brand
            pass
    elif not lost_brand and not found_brand:
        score += config.WEIGHT_BRAND_MISSING
    else:
        score += config.WEIGHT_BRAND_MISSING

    # Marks match (up to 2 points)
    if lost_marks and found_marks:
        shared = set(lost_marks) & set(found_marks)
        if len(shared) >= 2:
            score += config.WEIGHT_MARKS_MAX
            reasons.append(f"shared marks: {', '.join(sorted(list(shared)))}")
        elif len(shared) == 1:
            score += 1.0
            reasons.append(f"shared mark: {list(shared)[0]}")

    return score, reasons

def compute_single_match(
    lost: Dict[str, Any],
    found: Dict[str, Any],
    desc_sim: float,
    groups: Dict[str, List[str]],
    zones_map: Dict[int, Dict[str, Any]]
) -> Dict[str, Any]:
    reasons = []

    # 1. Category 30
    cat_score, cat_reason = score_category(lost.get("category_norm", ""), found.get("category_norm", ""), groups)
    if cat_reason:
        reasons.append(cat_reason)

    # 2. Description 25
    desc_score = desc_sim * config.WEIGHT_DESCRIPTION_MAX
    if desc_sim >= 0.15:
        reasons.append(f"description similarity: {int(desc_sim * 100)}%")

    # 3. Colour 15
    lost_colours = json.loads(lost.get("colours") or "[]")
    found_colours = json.loads(found.get("colours") or "[]")
    colour_score, colour_reason = score_colour(lost_colours, found_colours)
    if colour_reason:
        reasons.append(colour_reason)

    # 4. Location 15
    loc_score, loc_reason = score_location(
        lost.get("zone_id"),
        found.get("zone_id"),
        lost.get("lat"),
        lost.get("lng"),
        found.get("lat"),
        found.get("lng"),
        zones_map
    )
    if loc_reason:
        reasons.append(loc_reason)

    # 5. Time 10
    time_score, time_reason = score_time(lost.get("event_time", ""), found.get("event_time", ""))
    if time_reason:
        reasons.append(time_reason)

    # 6. Brand and marks 5
    lost_marks = json.loads(lost.get("marks") or "[]")
    found_marks = json.loads(found.get("marks") or "[]")
    brand_marks_score, bm_reasons = score_brand_and_marks(
        lost.get("brand"),
        found.get("brand"),
        lost_marks,
        found_marks
    )
    reasons.extend(bm_reasons)

    total_score = cat_score + desc_score + colour_score + loc_score + time_score + brand_marks_score
    total_score = min(100.0, max(0.0, round(total_score, 1)))

    if total_score >= config.THRESHOLD_STRONG:
        label = "Strong"
    elif total_score >= config.THRESHOLD_LIKELY:
        label = "Likely"
    else:
        label = "Possible"

    return {
        "lost_id": lost["id"],
        "found_id": found["id"],
        "score": total_score,
        "label": label,
        "reasons": json.dumps(reasons, ensure_ascii=False)
    }

def fit_tfidf_similarity(reports_a: List[Dict[str, Any]], reports_b: List[Dict[str, Any]]) -> Dict[Tuple[int, int], float]:
    """Fits TfidfVectorizer on all reports and returns cosine similarity matrix dictionary."""
    all_tokens = [r.get("tokens", "") or "" for r in reports_a] + [r.get("tokens", "") or "" for r in reports_b]
    sim_dict = {}
    if not all_tokens or not any(t.strip() for t in all_tokens):
        return sim_dict

    try:
        vectorizer = TfidfVectorizer(token_pattern=r'(?u)\b\w+\b')
        tfidf_matrix = vectorizer.fit_transform(all_tokens)
        
        n_a = len(reports_a)
        matrix_a = tfidf_matrix[:n_a]
        matrix_b = tfidf_matrix[n_a:]
        
        sim_matrix = cosine_similarity(matrix_a, matrix_b)
        for i, r_a in enumerate(reports_a):
            for j, r_b in enumerate(reports_b):
                sim_dict[(r_a["id"], r_b["id"])] = float(sim_matrix[i, j])
    except Exception:
        pass

    return sim_dict

def compute_and_save_all_matches():
    """
    Computes matches for all open lost reports against all open found reports
    and saves the top 5 matches into the matches table.
    """
    with get_main_db() as conn:
        lost_reports = [dict(r) for r in conn.execute("SELECT * FROM reports WHERE type = 'lost' AND status = 'open'").fetchall()]
        found_reports = [dict(r) for r in conn.execute("SELECT * FROM reports WHERE type = 'found' AND status = 'open'").fetchall()]

    if not lost_reports or not found_reports:
        return

    # Load category groups and zones
    with open(config.CATEGORY_GROUPS_FILE, "r", encoding="utf-8") as f:
        groups = json.load(f)
    zones = get_all_zones()
    zones_map = {z["id"]: z for z in zones}

    # Compute TF-IDF similarities
    sim_map = fit_tfidf_similarity(lost_reports, found_reports)

    with get_main_db() as conn:
        cursor = conn.cursor()
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        for lost in lost_reports:
            scored_candidates = []
            for found in found_reports:
                sim = sim_map.get((lost["id"], found["id"]), 0.0)
                m = compute_single_match(lost, found, sim, groups, zones_map)
                scored_candidates.append(m)

            # Sort by score descending, then same zone, then recency
            scored_candidates.sort(
                key=lambda x: (
                    x["score"],
                    1 if x.get("lost_zone_id") == x.get("found_zone_id") else 0
                ),
                reverse=True
            )

            # Keep top 5
            top_5 = scored_candidates[:5]
            for m in top_5:
                cursor.execute("""
                INSERT INTO matches (lost_id, found_id, score, label, reasons, notified, created_at)
                VALUES (?, ?, ?, ?, ?, 0, ?)
                ON CONFLICT(lost_id, found_id) DO UPDATE SET
                    score = excluded.score,
                    label = excluded.label,
                    reasons = excluded.reasons;
                """, (m["lost_id"], m["found_id"], m["score"], m["label"], m["reasons"], now_str))

        conn.commit()

def match_new_report(report_id: int, report_type: str, notify: bool = True):
    """
    Matches a newly created report against open reports of the opposite type.
    If report_type == 'found', matches against all open lost reports, saves top matches,
    and creates notifications for lost users with Strong or Likely labels.
    """
    with get_main_db() as conn:
        target = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        if not target or target["status"] != "open":
            return []

        target = dict(target)
        opposite_type = "found" if report_type == "lost" else "lost"
        candidates = [dict(r) for r in conn.execute("SELECT * FROM reports WHERE type = ? AND status = 'open'", (opposite_type,)).fetchall()]

    if not candidates:
        return []

    # Load category groups and zones
    with open(config.CATEGORY_GROUPS_FILE, "r", encoding="utf-8") as f:
        groups = json.load(f)
    zones = get_all_zones()
    zones_map = {z["id"]: z for z in zones}

    # TF-IDF
    if report_type == "lost":
        sim_map = fit_tfidf_similarity([target], candidates)
    else:
        sim_map = fit_tfidf_similarity(candidates, [target])

    scored = []
    for c in candidates:
        if report_type == "lost":
            sim = sim_map.get((target["id"], c["id"]), 0.0)
            m = compute_single_match(target, c, sim, groups, zones_map)
        else:
            sim = sim_map.get((c["id"], target["id"]), 0.0)
            m = compute_single_match(c, target, sim, groups, zones_map)
        scored.append(m)

    scored.sort(key=lambda x: x["score"], reverse=True)
    top_5 = scored[:5]

    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_main_db() as conn:
        cursor = conn.cursor()
        for m in top_5:
            cursor.execute("""
            INSERT INTO matches (lost_id, found_id, score, label, reasons, notified, created_at)
            VALUES (?, ?, ?, ?, ?, 0, ?)
            ON CONFLICT(lost_id, found_id) DO UPDATE SET
                score = excluded.score,
                label = excluded.label,
                reasons = excluded.reasons;
            """, (m["lost_id"], m["found_id"], m["score"], m["label"], m["reasons"], now_str))

            # If a found report was added, notify lost users if Strong or Likely
            if report_type == "found" and notify and m["label"] in ("Strong", "Likely"):
                lost_rep = conn.execute("SELECT user_id, category_norm FROM reports WHERE id = ?", (m["lost_id"],)).fetchone()
                if lost_rep:
                    cat_disp = lost_rep["category_norm"].replace("_", " ")
                    cursor.execute("""
                    INSERT INTO notifications (user_id, type, text, link, read, created_at)
                    VALUES (?, 'match', ?, ?, 0, ?);
                    """, (
                        lost_rep["user_id"],
                        f"New {m['label']} match for your lost {cat_disp} (Score: {m['score']})",
                        f"/#lost",
                        now_str
                    ))
        conn.commit()

    return top_5
