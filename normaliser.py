import re
import json
import string
import random
import os
from datetime import datetime
from typing import Optional, List, Dict, Any, Tuple
from pathlib import Path
import math

import dateparser
from rapidfuzz import fuzz, process

import config
from db import get_all_zones

# Load lookup files
def _load_json(path: Path, default: Any) -> Any:
    if path.exists():
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    return default

SYNONYMS: Dict[str, str] = _load_json(config.SYNONYMS_FILE, {})
COLOURS: Dict[str, List[str]] = _load_json(config.COLOURS_FILE, {})
BRANDS: List[str] = _load_json(config.BRANDS_FILE, [])
CATEGORY_GROUPS: Dict[str, List[str]] = _load_json(config.CATEGORY_GROUPS_FILE, {})

STANDARD_CATEGORIES = [
    "id_card", "water_bottle", "charger", "earphones",
    "backpack", "hoodie", "calculator", "umbrella",
    "keys", "wallet", "watch"
]

MARKS_KEYWORDS = [
    "dent", "sticker", "scratch", "scratches", "keychain", "torn",
    "crack", "cracked", "cracked glass", "stain", "tape", "lanyard",
    "logo", "strap", "cover", "tag", "broken", "handle", "zipper",
    "initials", "sports cap", "straw lid", "rain cover", "name tag",
    "red tag", "neckband", "wired", "fast charging", "brick plug",
    "transparent cover", "small teddy", "floral print", "long cable",
    "silicone strap", "case wid scratch", "bottle opener"
]

STOP_WORDS = {
    "a", "an", "the", "and", "or", "in", "on", "at", "to", "for", "of",
    "with", "by", "from", "my", "lost", "found", "it", "is", "this",
    "that", "there", "inside", "outside", "near", "left", "handed",
    "security", "floor", "bench", "ground", "block", "handed", "kept",
    "me", "wid", "one", "side", "two", "please", "help"
}

TOKEN_SYNONYM_REPLACEMENTS = {
    "flask": "bottle",
    "sipper": "bottle",
    "thermos": "bottle",
    "hoody": "hoodie",
    "jacket": "hoodie",
    "sweatshirt": "hoodie",
    "bagpack": "backpack",
    "calc": "calculator",
    "crd": "card",
    "earbuds": "earphones",
    "headphones": "earphones",
    "tws": "earphones",
    "airdopes": "earphones",
    "chhatri": "umbrella",
    "umbrela": "umbrella",
    "walet": "wallet",
    "purse": "wallet"
}

def clean_text(text: Optional[str]) -> str:
    """Lowercase, remove punctuation, normalise spaces."""
    if not text:
        return ""
    text = text.lower()
    # Replace punctuation with space
    for ch in string.punctuation:
        text = text.replace(ch, " ")
    # Normalise whitespace
    return " ".join(text.split())

def strip_phone_numbers(text: Optional[str]) -> str:
    """Privacy: strip anything that looks like a phone number from descriptions."""
    if not text:
        return ""
    # Matches 10-digit numbers, numbers with spaces/hyphens, +91 prefixes
    pattern = r'(\+?\d{1,3}[-.\s]?)?\(?\d{3,5}\)?[-.\s]?\d{3,5}[-.\s]?\d{3,5}'
    cleaned = re.sub(pattern, " ", text)
    # Also strip raw 8+ digit numbers
    cleaned = re.sub(r'\b\d{8,12}\b', " ", cleaned)
    return " ".join(cleaned.split())

def normalize_category(category_raw: Optional[str]) -> str:
    """Map category_raw to category_norm using synonyms.json, fallback to rapidfuzz."""
    cleaned = clean_text(category_raw)
    if not cleaned:
        return "other"
    
    # 1. Exact match in synonyms
    if cleaned in SYNONYMS:
        return SYNONYMS[cleaned]
    
    # Check if already a standard category
    if cleaned in STANDARD_CATEGORIES:
        return cleaned

    # Check substring matches in synonyms (longer keys first)
    sorted_synonyms = sorted(SYNONYMS.keys(), key=len, reverse=True)
    for syn_key in sorted_synonyms:
        if syn_key in cleaned:
            return SYNONYMS[syn_key]

    # 2. Rapidfuzz fallback against synonym keys and standard categories
    candidates = list(SYNONYMS.keys()) + STANDARD_CATEGORIES
    match = process.extractOne(cleaned, candidates, scorer=fuzz.token_sort_ratio)
    if match and match[1] >= config.FUZZY_CATEGORY_THRESHOLD:
        matched_str = match[0]
        return SYNONYMS.get(matched_str, matched_str)
    
    return "other"

def extract_colours(text: Optional[str]) -> List[str]:
    """Map shades to base colour families from colours.json."""
    if not text:
        return []
    cleaned = f" {clean_text(text)} "
    found_colours = set()

    for base_color, shades in COLOURS.items():
        # Sort shades by length descending to match compound shades first (e.g. navy blue before blue)
        sorted_shades = sorted(shades, key=len, reverse=True)
        for shade in sorted_shades:
            # Word boundary check
            pattern = rf'\b{re.escape(shade)}\b'
            if re.search(pattern, cleaned):
                found_colours.add(base_color)
                break

    return sorted(list(found_colours))

def extract_brand(text: Optional[str]) -> Optional[str]:
    """Fuzzy match brand against brands.json."""
    if not text:
        return None
    cleaned = clean_text(text)
    words = cleaned.split()
    
    # First check exact word / multi-word match
    for brand in BRANDS:
        b_clean = clean_text(brand)
        if re.search(rf'\b{re.escape(b_clean)}\b', cleaned):
            return brand

    # Fuzzy match with words
    for word in words:
        if len(word) >= 3:
            match = process.extractOne(word, BRANDS, scorer=fuzz.ratio)
            if match and match[1] >= config.FUZZY_BRAND_THRESHOLD:
                return match[0]

    return None

def extract_marks(text: Optional[str]) -> List[str]:
    """Extract keyword list of special marks or features."""
    if not text:
        return []
    cleaned = clean_text(text)
    found_marks = []
    for mark in MARKS_KEYWORDS:
        if mark in cleaned:
            found_marks.append(mark)
    return sorted(list(set(found_marks)))

def extract_tokens(description_raw: Optional[str], category_norm: str = "") -> str:
    """Clean words, remove stopwords, apply token synonyms, return single string for TF-IDF."""
    cleaned = clean_text(description_raw)
    words = cleaned.split()
    filtered = []
    for w in words:
        if w not in STOP_WORDS and len(w) > 1:
            # Apply token synonym replacement if available
            w_norm = TOKEN_SYNONYM_REPLACEMENTS.get(w, w)
            filtered.append(w_norm)
    if category_norm and category_norm != "other":
        filtered.append(category_norm)
    return " ".join(filtered)

def resolve_location(
    location_text: Optional[str],
    user_lat: Optional[float] = None,
    user_lng: Optional[float] = None
) -> Tuple[Optional[int], Optional[float], Optional[float]]:
    """
    Resolves location_text to a zone.
    If user_lat and user_lng are provided (picked on map), assigns the nearest zone.
    Returns (zone_id, lat, lng).
    """
    zones = get_all_zones()
    
    # Case 1: Coordinates directly provided by map picker
    if user_lat is not None and user_lng is not None:
        nearest_zone_id = None
        min_dist = float("inf")
        for z in zones:
            if z["lat"] is not None and z["lng"] is not None:
                dist = math.hypot(z["lat"] - user_lat, z["lng"] - user_lng)
                if dist < min_dist:
                    min_dist = dist
                    nearest_zone_id = z["id"]
        return nearest_zone_id, user_lat, user_lng

    if not location_text:
        return None, None, None

    # Case 2: Free-text resolution
    raw_clean = clean_text(location_text)
    
    # Strip common spatial prefixes
    prefixes = [
        "near", "outside", "inside", "2nd floor", "1st floor", "3rd floor",
        "ground floor", "floor", "behind", "in front of", "front of", "opposite",
        "at", "around", "towards", "beside", "by", "on"
    ]
    cleaned = raw_clean
    for p in prefixes:
        cleaned = re.sub(rf'^\b{re.escape(p)}\b\s*', '', cleaned).strip()
        cleaned = re.sub(rf'\b{re.escape(p)}\b', '', cleaned).strip()

    # Build candidates: (zone_id, text_to_match)
    best_zone = None
    highest_score = 0

    for z in zones:
        names_to_check = [z["name"]] + z.get("aliases", [])
        for name in names_to_check:
            name_clean = clean_text(name)
            if not name_clean:
                continue
            
            # 1. Exact match with cleaned or raw input
            if name_clean == cleaned or name_clean == raw_clean:
                score = 1000 + len(name_clean)
            # 2. Whole-word / whole-phrase match inside location string
            elif re.search(rf'\b{re.escape(name_clean)}\b', raw_clean) or re.search(rf'\b{re.escape(name_clean)}\b', cleaned):
                coverage = len(name_clean) / max(len(cleaned), len(name_clean), 1)
                score = 100 + (coverage * 100) + len(name_clean)
            # 3. Fuzzy match
            else:
                score = fuzz.token_sort_ratio(cleaned, name_clean)
            
            if score > highest_score:
                highest_score = score
                best_zone = z

    if best_zone and highest_score >= config.FUZZY_LOCATION_THRESHOLD:
        z_lat = best_zone.get("lat")
        z_lng = best_zone.get("lng")
        if z_lat is not None and z_lng is not None:
            # Add small random offset up to ~15m (approx 0.00012 deg) so pins don't stack
            offset_lat = random.uniform(-0.00012, 0.00012)
            offset_lng = random.uniform(-0.00012, 0.00012)
            return best_zone["id"], round(z_lat + offset_lat, 6), round(z_lng + offset_lng, 6)
        else:
            return best_zone["id"], None, None

    return None, None, None

def parse_event_time(time_str: Optional[str], default_now: bool = False) -> str:
    """Parse time string with dateparser in Asia/Kolkata, preference for past dates."""
    if not time_str or not time_str.strip():
        if default_now:
            return datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        return datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    settings = {
        "PREFER_DATES_FROM": "past",
        "TIMEZONE": config.TIMEZONE,
        "RETURN_AS_TIMEZONE_AWARE": False
    }
    parsed = dateparser.parse(time_str, settings=settings)
    if parsed:
        return parsed.strftime("%Y-%m-%d %H:%M:%S")
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")

def extract_with_llm(description: str) -> Optional[Dict[str, Any]]:
    """
    Optional LLM extraction using free Groq or Gemini API.
    Does not block or fail if API key is not provided.
    """
    groq_key = os.getenv("GROQ_API_KEY")
    gemini_key = os.getenv("GEMINI_API_KEY")
    
    if not groq_key and not gemini_key:
        return None

    # Graceful stub - will attempt if key is present
    try:
        if groq_key:
            import httpx
            prompt = (
                "Return only JSON {category, colour[], brand, material, size, features[], keywords[]} "
                "for this item description. Use base colours. Use empty values if unknown. Do not guess."
            )
            resp = httpx.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}"},
                json={
                    "model": "llama-3.1-8b-instant",
                    "messages": [
                        {"role": "system", "content": prompt},
                        {"role": "user", "content": description}
                    ],
                    "temperature": 0.1
                },
                timeout=3.0
            )
            if resp.status_code == 200:
                data = resp.json()["choices"][0]["message"]["content"]
                return json.loads(data)
    except Exception:
        pass
    return None

def normalize_report_data(
    category_raw: str,
    description_raw: str,
    location_text: str,
    event_time_raw: Optional[str],
    report_type: str = "lost",
    user_lat: Optional[float] = None,
    user_lng: Optional[float] = None
) -> Dict[str, Any]:
    """
    Complete normalisation pipeline producing raw and understood fields.
    """
    # 1. Privacy strip on description
    safe_description = strip_phone_numbers(description_raw)
    
    # 2. Category normalization
    combined_category_text = f"{category_raw} {safe_description}"
    category_norm = normalize_category(category_raw)
    if category_norm == "other":
        # Try category extraction from description
        fallback_cat = normalize_category(safe_description)
        if fallback_cat != "other":
            category_norm = fallback_cat

    # 3. Colours extraction from both category and description
    colours = extract_colours(combined_category_text)

    # 4. Brand extraction
    brand = extract_brand(combined_category_text)

    # 5. Marks extraction
    marks = extract_marks(combined_category_text)

    # 6. Tokens for TF-IDF
    tokens = extract_tokens(safe_description, category_norm)

    # 7. Location resolution
    zone_id, lat, lng = resolve_location(location_text, user_lat, user_lng)

    # 8. Time parsing
    event_time = parse_event_time(event_time_raw, default_now=(report_type == "found"))

    return {
        "category_raw": category_raw,
        "description_raw": safe_description,
        "location_text": location_text,
        "event_time": event_time,
        "category_norm": category_norm,
        "colours": json.dumps(colours, ensure_ascii=False),
        "brand": brand,
        "marks": json.dumps(marks, ensure_ascii=False),
        "tokens": tokens,
        "zone_id": zone_id,
        "lat": lat,
        "lng": lng
    }
