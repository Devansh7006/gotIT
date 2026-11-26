import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import json
import pytest
from normaliser import (
    clean_text,
    strip_phone_numbers,
    normalize_category,
    extract_colours,
    extract_brand,
    extract_marks,
    extract_tokens,
    resolve_location,
    parse_event_time,
    normalize_report_data
)
from db import init_db

@pytest.fixture(scope="module", autouse=True)
def setup_database():
    init_db()

def test_category_normalization():
    examples = {
        "sipper": "water_bottle",
        "flask": "water_bottle",
        "thermos": "water_bottle",
        "bottle": "water_bottle",
        "steel bottle": "water_bottle",
        "water botle": "water_bottle",
        "id crd": "id_card",
        "college id": "id_card",
        "student id": "id_card",
        "GLA ID card": "id_card",
        "identity card": "id_card",
        "jacket": "hoodie",
        "sweatshirt": "hoodie",
        "hoody": "hoodie",
        "zipper jacket": "hoodie",
        "chhatri": "umbrella",
        "umbrela": "umbrella",
        "folding umbrella": "umbrella",
        "airdopes": "earphones",
        "tws": "earphones",
        "earbuds": "earphones",
        "headphones": "earphones",
        "earphone case": "earphones",
        "adapter": "charger",
        "cable": "charger",
        "phone charger": "charger",
        "charging cable": "charger",
        "chargr": "charger",
        "type c cable": "charger",
        "calc": "calculator",
        "casio calculator": "calculator",
        "scientific calculator": "calculator",
        "purse": "wallet",
        "walet": "wallet",
        "card holder": "wallet",
        "bag": "backpack",
        "bagpack": "backpack",
        "school bag": "backpack",
        "black bag": "backpack",
        "room key": "keys",
        "keychain": "keys",
        "key bunch": "keys",
        "keys with tag": "keys",
        "smartwatch": "watch",
        "wrist watch": "watch"
    }
    for raw, expected in examples.items():
        result = normalize_category(raw)
        assert result == expected, f"Failed for {raw}: got {result}, expected {expected}"

def test_colour_extraction():
    # Multi-shade mappings to base families
    assert "blue" in extract_colours("lost navy blue flask")
    assert "blue" in extract_colours("sky blue sipper")
    assert "grey" in extract_colours("charcoal jacket with ash strings")
    assert "red" in extract_colours("maroon wine bag")
    assert "silver" in extract_colours("metallic steel bottle")
    assert "brown" in extract_colours("tan leather wallet")
    assert "white" in extract_colours("off white id card in cream cover")
    assert "green" in extract_colours("olive green hoodie")

def test_brand_extraction():
    assert extract_brand("Milton sky blue steel bottle") == "Milton"
    assert extract_brand("Casio calculator with cover") == "Casio"
    assert extract_brand("Wrogn dark red hoodie") == "Wrogn"
    assert extract_brand("white Noise earbuds") == "Noise"
    assert extract_brand("dark black Puma bag") == "Puma"
    assert extract_brand("Borosil steel sipper") == "Borosil"

def test_privacy_strip():
    text_with_phone = "Found a wallet. Call me at 9876543210 or +91 9123456789 urgently."
    cleaned = strip_phone_numbers(text_with_phone)
    assert "9876543210" not in cleaned
    assert "9123456789" not in cleaned

def test_location_resolution():
    # Central Library
    zone_id, lat, lng = resolve_location("inside Central Library")
    assert zone_id == 2
    assert lat is not None and lng is not None

    # Food court -> Canteen (zone 3)
    zone_id, lat, lng = resolve_location("near food court")
    assert zone_id == 3

    # KC Ground (zone 19)
    zone_id, lat, lng = resolve_location("KC Ground")
    assert zone_id == 19

def test_normalize_report_data_full():
    report = normalize_report_data(
        category_raw="student id",
        description_raw="dark blue student id with red lanyard. Contact 9998887776",
        location_text="near Central Library",
        event_time_raw="2026-11-20 14:00",
        report_type="lost"
    )
    assert report["category_norm"] == "id_card"
    assert "blue" in json.loads(report["colours"])
    assert "red" in json.loads(report["colours"])
    assert "lanyard" in json.loads(report["marks"])
    assert "9998887776" not in report["description_raw"]
    assert report["zone_id"] == 2
    assert report["lat"] is not None
