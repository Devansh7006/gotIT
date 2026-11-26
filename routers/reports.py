import json
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Request, HTTPException, Query, Depends
from pydantic import BaseModel

import config
from db import get_main_db, get_all_zones, get_zone_by_id
from normaliser import normalize_report_data
from matching import match_new_report
from routers.auth import require_user

router = APIRouter(prefix="/api", tags=["reports"])


# ─── Schemas ─────────────────────────────────────────────────────────────────

class LostIn(BaseModel):
    person_name: str
    category_raw: str
    description_raw: str
    location_text: str
    event_time: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None


class FoundIn(BaseModel):
    person_name: str
    category_raw: str
    description_raw: str
    location_text: str
    event_time: Optional[str] = None
    verification_question: str
    lat: Optional[float] = None
    lng: Optional[float] = None


# ─── Helpers ─────────────────────────────────────────────────────────────────

def _report_to_dict(row, with_matches: bool = False) -> dict:
    r = dict(row)
    r["colours"] = json.loads(r.get("colours") or "[]")
    r["marks"] = json.loads(r.get("marks") or "[]")
    if with_matches:
        with get_main_db() as conn:
            m_rows = conn.execute(
                "SELECT m.*, "
                "  fr.category_norm AS f_cat, fr.description_raw AS f_desc, "
                "  fr.person_name AS f_name, fr.location_text AS f_loc, "
                "  fr.status AS f_status "
                "FROM matches m "
                "JOIN reports fr ON fr.id = m.found_id "
                "WHERE m.lost_id = ? ORDER BY m.score DESC LIMIT 5",
                (r["id"],),
            ).fetchall()
        r["matches"] = [
            {
                "id": mr["found_id"],
                "found_id": mr["found_id"],
                "score": mr["score"],
                "label": mr["label"],
                "reasons": json.loads(mr["reasons"] or "[]"),
                "category_raw": mr["f_cat"],
                "category_norm": mr["f_cat"],
                "description_raw": mr["f_desc"],
                "person_name": mr["f_name"],
                "location_text": mr["f_loc"],
                "status": mr["f_status"],
                "found_category": mr["f_cat"],
                "found_description": mr["f_desc"],
                "found_person": mr["f_name"],
                "found_location": mr["f_loc"],
                "found_status": mr["f_status"],
            }
            for mr in m_rows
        ]
    return r


def _found_with_matches(row) -> dict:
    r = dict(row)
    r["colours"] = json.loads(r.get("colours") or "[]")
    r["marks"] = json.loads(r.get("marks") or "[]")
    with get_main_db() as conn:
        m_rows = conn.execute(
            "SELECT m.*, "
            "  lr.category_norm AS l_cat, lr.description_raw AS l_desc, "
            "  lr.person_name AS l_name, lr.location_text AS l_loc, "
            "  lr.status AS l_status "
            "FROM matches m "
            "JOIN reports lr ON lr.id = m.lost_id "
            "WHERE m.found_id = ? ORDER BY m.score DESC LIMIT 5",
            (r["id"],),
        ).fetchall()
    r["matches"] = [
        {
            "id": mr["lost_id"],
            "lost_id": mr["lost_id"],
            "score": mr["score"],
            "label": mr["label"],
            "reasons": json.loads(mr["reasons"] or "[]"),
            "category_raw": mr["l_cat"],
            "category_norm": mr["l_cat"],
            "description_raw": mr["l_desc"],
            "person_name": mr["l_name"],
            "location_text": mr["l_loc"],
            "status": mr["l_status"],
            "lost_category": mr["l_cat"],
            "lost_description": mr["l_desc"],
            "lost_person": mr["l_name"],
            "lost_location": mr["l_loc"],
            "lost_status": mr["l_status"],
        }
        for mr in m_rows
    ]
    return r


# ─── Zones ───────────────────────────────────────────────────────────────────

@router.get("/zones")
def get_zones(format: Optional[str] = Query(None)):
    db_zones = get_all_zones()
    if format == "list":
        return db_zones
        
    try:
        with open(config.ZONES_FILE, "r", encoding="utf-8") as f:
            raw_data = json.load(f)
    except Exception:
        raw_data = {}

    lats = [z["lat"] for z in db_zones if z.get("lat") is not None]
    lngs = [z["lng"] for z in db_zones if z.get("lng") is not None]

    bounds = raw_data.get("campus_bounds") or {}
    if not bounds.get("top_left") or not bounds.get("bottom_right"):
        if lats and lngs:
            pad = 0.006
            bounds = {
                "top_left": {"lat": max(lats) + pad, "lng": min(lngs) - pad},
                "bottom_right": {"lat": min(lats) - pad, "lng": max(lngs) + pad},
            }

    center = raw_data.get("campus_center")
    if (not center or center.get("lat") is None) and lats and lngs:
        center = {"lat": sum(lats) / len(lats), "lng": sum(lngs) / len(lngs)}

    return {
        "campus_center": center,
        "campus_bounds": bounds,
        "zones": db_zones,
    }


# ─── Map reports (all open) ──────────────────────────────────────────────────

@router.get("/map/reports")
def map_reports(
    type: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
):
    query = "SELECT id, type, category_norm, description_raw, person_name, location_text, event_time, lat, lng, zone_id, status FROM reports WHERE status = 'open'"
    params = []
    if type in ("lost", "found"):
        query += " AND type = ?"
        params.append(type)
    if category:
        query += " AND category_norm = ?"
        params.append(category)

    with get_main_db() as conn:
        rows = conn.execute(query, params).fetchall()

    result = []
    for r in rows:
        if r["lat"] is not None and r["lng"] is not None:
            zone_name = None
            if r["zone_id"]:
                z = get_zone_by_id(r["zone_id"])
                zone_name = z["name"] if z else None
            result.append({
                "id": r["id"],
                "type": r["type"],
                "category": r["category_norm"].replace("_", " "),
                "description": r["description_raw"],
                "person": r["person_name"],
                "location": r["location_text"],
                "zone_name": zone_name,
                "event_time": r["event_time"],
                "lat": r["lat"],
                "lng": r["lng"],
                "status": r["status"],
            })
    return result


# ─── Hotspot stats ────────────────────────────────────────────────────────────

@router.get("/stats/hotspots")
def hotspot_stats():
    with get_main_db() as conn:
        # Top 3 most-lost categories
        cat_rows = conn.execute(
            "SELECT category_norm, COUNT(*) as cnt FROM reports "
            "WHERE type = 'lost' GROUP BY category_norm ORDER BY cnt DESC LIMIT 3"
        ).fetchall()

        # Top 3 hotspot zones (by combined lost + found pins)
        zone_rows = conn.execute(
            "SELECT zone_id, COUNT(*) as cnt FROM reports "
            "WHERE zone_id IS NOT NULL AND status = 'open' "
            "GROUP BY zone_id ORDER BY cnt DESC LIMIT 3"
        ).fetchall()

    top_categories = [{"category": r["category_norm"].replace("_", " "), "count": r["cnt"]} for r in cat_rows]

    top_zones = []
    for r in zone_rows:
        z = get_zone_by_id(r["zone_id"])
        if z:
            top_zones.append({"zone_id": r["zone_id"], "name": z["name"], "lat": z["lat"], "lng": z["lng"], "count": r["cnt"]})

    return {"top_categories": top_categories, "top_zones": top_zones}


# ─── Create lost report ──────────────────────────────────────────────────────

@router.post("/lost")
def create_lost(body: LostIn, request: Request, user: dict = Depends(require_user)):
    if not body.category_raw.strip() or not body.description_raw.strip():
        raise HTTPException(status_code=400, detail="category and description are required")

    norm = normalize_report_data(
        category_raw=body.category_raw,
        description_raw=body.description_raw,
        location_text=body.location_text,
        event_time_raw=body.event_time,
        report_type="lost",
        user_lat=body.lat,
        user_lng=body.lng,
    )
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    with get_main_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """INSERT INTO reports (
                user_id, type, person_name, category_raw, description_raw,
                location_text, event_time, verification_question, created_at,
                category_norm, colours, brand, marks, tokens, zone_id, lat, lng, status
            ) VALUES (?,?,?,?,?,?,?,NULL,?,?,?,?,?,?,?,?,?,'open')""",
            (
                user["id"], "lost", body.person_name.strip(),
                norm["category_raw"], norm["description_raw"], norm["location_text"],
                norm["event_time"], now_str,
                norm["category_norm"], norm["colours"], norm["brand"],
                norm["marks"], norm["tokens"], norm["zone_id"], norm["lat"], norm["lng"],
            ),
        )
        report_id = cursor.lastrowid
        conn.commit()

    # Match immediately — lost report against existing open found reports
    matches = match_new_report(report_id, "lost", notify=False)
    
    with get_main_db() as conn:
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    
    result = _report_to_dict(row, with_matches=True)
    result["message"] = (
        "No found items yet — we'll notify you when a match arrives."
        if not matches
        else f"Found {len(matches)} potential match(es)!"
    )
    return result


# ─── Create found report ─────────────────────────────────────────────────────

@router.post("/found")
def create_found(body: FoundIn, request: Request, user: dict = Depends(require_user)):
    if not body.category_raw.strip() or not body.description_raw.strip():
        raise HTTPException(status_code=400, detail="category and description are required")
    if not body.verification_question.strip():
        raise HTTPException(status_code=400, detail="verification_question is required for found reports")

    norm = normalize_report_data(
        category_raw=body.category_raw,
        description_raw=body.description_raw,
        location_text=body.location_text,
        event_time_raw=body.event_time,
        report_type="found",
        user_lat=body.lat,
        user_lng=body.lng,
    )
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    with get_main_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """INSERT INTO reports (
                user_id, type, person_name, category_raw, description_raw,
                location_text, event_time, verification_question, created_at,
                category_norm, colours, brand, marks, tokens, zone_id, lat, lng, status
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'open')""",
            (
                user["id"], "found", body.person_name.strip(),
                norm["category_raw"], norm["description_raw"], norm["location_text"],
                norm["event_time"], body.verification_question.strip(), now_str,
                norm["category_norm"], norm["colours"], norm["brand"],
                norm["marks"], norm["tokens"], norm["zone_id"], norm["lat"], norm["lng"],
            ),
        )
        report_id = cursor.lastrowid
        conn.commit()

    # Match new found report against all open lost reports + notify Strong/Likely
    matches = match_new_report(report_id, "found", notify=True)

    with get_main_db() as conn:
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()

    result = _report_to_dict(row)
    result["similar_lost"] = [
        {
            "lost_id": m["lost_id"],
            "score": m["score"],
            "label": m["label"],
            "reasons": json.loads(m["reasons"]) if isinstance(m["reasons"], str) else m["reasons"],
        }
        for m in matches
    ]
    return result


# ─── All reports (campus feed / seed archive) ─────────────────────────────────

@router.get("/reports/all")
def all_reports(
    type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    limit: Optional[int] = Query(300),
):
    with get_main_db() as conn:
        query = "SELECT * FROM reports WHERE 1=1"
        params = []
        if type in ("lost", "found"):
            query += " AND type = ?"
            params.append(type)
        if status:
            if status == "open":
                query += " AND status = 'open'"
            elif status != "all":
                query += " AND status = ?"
                params.append(status)
        if category:
            query += " AND category_norm = ?"
            params.append(category)
        if q:
            query += " AND (description_raw LIKE ? OR location_text LIKE ? OR person_name LIKE ?)"
            q_like = f"%{q}%"
            params.extend([q_like, q_like, q_like])

        query += " ORDER BY id ASC LIMIT ?"
        params.append(limit)

        rows = conn.execute(query, params).fetchall()

    if type == "lost":
        return [_report_to_dict(r, with_matches=True) for r in rows]
    elif type == "found":
        return [_found_with_matches(r) for r in rows]
    else:
        return [
            _report_to_dict(r, with_matches=True) if r["type"] == "lost" else _found_with_matches(r)
            for r in rows
        ]


# ─── My reports ──────────────────────────────────────────────────────────────

@router.get("/reports/mine")
def my_reports(
    request: Request,
    type: Optional[str] = Query(None),
    tab: Optional[str] = Query("pending"),
    user: dict = Depends(require_user),
):
    with get_main_db() as conn:
        if tab == "pending":
            query = "SELECT * FROM reports WHERE user_id = ? AND status != 'reunited'"
        else:
            query = "SELECT * FROM reports WHERE user_id = ? AND status = 'reunited'"
        
        params = [user["id"]]
        if type in ("lost", "found"):
            query += " AND type = ?"
            params.append(type)
        query += " ORDER BY created_at DESC"
        rows = conn.execute(query, params).fetchall()

    with_matches = (tab == "pending" and type == "lost")
    return [_report_to_dict(r, with_matches=with_matches) for r in rows]


# ─── Single report matches ────────────────────────────────────────────────────

@router.get("/reports/{report_id}/matches")
def report_matches(report_id: int, request: Request, user: dict = Depends(require_user)):
    with get_main_db() as conn:
        rep = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        if not rep:
            raise HTTPException(status_code=404, detail="Report not found")
        if rep["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Forbidden")
        
        m_rows = conn.execute(
            "SELECT m.*, "
            "  fr.category_norm, fr.description_raw, fr.person_name, "
            "  fr.location_text, fr.status AS f_status, fr.verification_question "
            "FROM matches m JOIN reports fr ON fr.id = m.found_id "
            "WHERE m.lost_id = ? ORDER BY m.score DESC LIMIT 5",
            (report_id,),
        ).fetchall()

    return [
        {
            "match_id": mr["id"],
            "found_id": mr["found_id"],
            "score": mr["score"],
            "label": mr["label"],
            "reasons": json.loads(mr["reasons"] or "[]"),
            "found_category": mr["category_norm"],
            "found_description": mr["description_raw"],
            "found_person": mr["person_name"],
            "found_location": mr["location_text"],
            "found_status": mr["f_status"],
            "verification_question": mr["verification_question"],
        }
        for mr in m_rows
    ]
