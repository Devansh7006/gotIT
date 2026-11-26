import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
import config
from db import init_db, get_main_db
from normaliser import normalize_report_data
from matching import match_new_report
from seed import run_seed

@pytest.fixture(scope="module", autouse=True)
def seed_test_data():
    run_seed(force=True)

def test_gate_case_grey_hoodie_library():
    """
    The gate case: lost 'grey hoodie, library, yesterday 4 pm' returns
    at least one match (the seed contains a found 'gray jacket' at the library).
    """
    # 1. Normalize the test query
    norm = normalize_report_data(
        category_raw="hoodie",
        description_raw="lost my grey hoodie with white logo",
        location_text="outside Central Library",
        event_time_raw="2026-11-24 16:00",
        report_type="lost"
    )
    assert norm["category_norm"] == "hoodie"
    assert norm["zone_id"] == 2  # Central Library

    # 2. Insert as a test report
    with get_main_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO reports (
            user_id, type, person_name, category_raw, description_raw,
            location_text, event_time, verification_question, created_at,
            category_norm, colours, brand, marks, tokens, zone_id, lat, lng, status
        ) VALUES (1, 'lost', 'Test Gate User', ?, ?, ?, ?, NULL, datetime('now'),
                  ?, ?, ?, ?, ?, ?, ?, ?, 'open');
        """, (
            norm["category_raw"], norm["description_raw"], norm["location_text"],
            norm["event_time"], norm["category_norm"], norm["colours"],
            norm["brand"], norm["marks"], norm["tokens"], norm["zone_id"],
            norm["lat"], norm["lng"]
        ))
        test_lost_id = cursor.lastrowid
        conn.commit()

    # 3. Match against seeded found reports
    matches = match_new_report(test_lost_id, "lost", notify=False)
    assert len(matches) > 0, "Gate test failed: expected at least one match"

    # Find the matching jacket report
    with get_main_db() as conn:
        found_rep_ids = [m["found_id"] for m in matches]
        found_reps = conn.execute(
            f"SELECT id, category_norm, description_raw, zone_id FROM reports WHERE id IN ({','.join(map(str, found_rep_ids))})"
        ).fetchall()

    descriptions = [r["description_raw"].lower() for r in found_reps]
    categories = [r["category_norm"] for r in found_reps]

    assert "hoodie" in categories
    assert any("gray" in d or "jacket" in d for d in descriptions), "Expected found gray jacket to match lost grey hoodie"
    assert matches[0]["score"] >= config.THRESHOLD_LIKELY, f"Top match score was {matches[0]['score']}, expected >= {config.THRESHOLD_LIKELY}"

def test_navy_bottle_matches_blue_water_bottle():
    """
    'navy bottle' matches 'blue water bottle'.
    """
    lost_norm = normalize_report_data(
        category_raw="bottle",
        description_raw="lost navy bottle with steel cap",
        location_text="near food court",
        event_time_raw="2026-11-20 12:00",
        report_type="lost"
    )
    found_norm = normalize_report_data(
        category_raw="water bottle",
        description_raw="found blue water bottle on a bench",
        location_text="Canteen",
        event_time_raw="2026-11-20 13:00",
        report_type="found"
    )

    assert lost_norm["category_norm"] == "water_bottle"
    assert found_norm["category_norm"] == "water_bottle"

    with get_main_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO reports (
            user_id, type, person_name, category_raw, description_raw,
            location_text, event_time, created_at, category_norm, colours,
            brand, marks, tokens, zone_id, lat, lng, status
        ) VALUES (1, 'lost', 'User 1', ?, ?, ?, ?, datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, 'open');
        """, (
            lost_norm["category_raw"], lost_norm["description_raw"], lost_norm["location_text"],
            lost_norm["event_time"], lost_norm["category_norm"], lost_norm["colours"],
            lost_norm["brand"], lost_norm["marks"], lost_norm["tokens"], lost_norm["zone_id"],
            lost_norm["lat"], lost_norm["lng"]
        ))
        lost_id = cursor.lastrowid

        cursor.execute("""
        INSERT INTO reports (
            user_id, type, person_name, category_raw, description_raw,
            location_text, event_time, created_at, category_norm, colours,
            brand, marks, tokens, zone_id, lat, lng, status
        ) VALUES (2, 'found', 'User 2', ?, ?, ?, ?, datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, 'open');
        """, (
            found_norm["category_raw"], found_norm["description_raw"], found_norm["location_text"],
            found_norm["event_time"], found_norm["category_norm"], found_norm["colours"],
            found_norm["brand"], found_norm["marks"], found_norm["tokens"], found_norm["zone_id"],
            found_norm["lat"], found_norm["lng"]
        ))
        found_id = cursor.lastrowid
        conn.commit()

    matches = match_new_report(lost_id, "lost", notify=False)
    matched_ids = [m["found_id"] for m in matches]
    assert found_id in matched_ids

    match_entry = next(m for m in matches if m["found_id"] == found_id)
    assert match_entry["score"] >= config.THRESHOLD_STRONG, f"Expected Strong score, got {match_entry['score']}"

def test_every_seed_row_resolves_to_category():
    """
    Verifies that every seeded report resolved to a recognized category (not empty, not None).
    """
    with get_main_db() as conn:
        reports = conn.execute("SELECT id, category_norm FROM reports").fetchall()
        for r in reports:
            assert r["category_norm"] is not None and len(r["category_norm"].strip()) > 0
            assert r["category_norm"] != "", f"Report {r['id']} has empty category_norm"
