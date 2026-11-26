import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import json
import pytest
import config
from db import init_db, get_main_db
from normaliser import normalize_report_data
from matching import (
    score_category,
    score_colour,
    score_location,
    score_time,
    score_brand_and_marks,
    match_new_report
)

def test_empty_found_table_handling():
    """
    A lost report with an empty found table still saves and handles gracefully without crashing.
    """
    init_db()
    saved_found = []
    saved_cols = []
    with get_main_db() as conn:
        cursor = conn.cursor()
        found_rows = cursor.execute("SELECT * FROM reports WHERE type = 'found'").fetchall()
        if found_rows:
            saved_found = [tuple(r) for r in found_rows]
            saved_cols = [d[0] for d in cursor.description]
        cursor.execute("DELETE FROM reports WHERE type = 'found';")
        conn.commit()

        cursor.execute("""
        INSERT INTO reports (
            user_id, type, person_name, category_raw, description_raw,
            location_text, event_time, created_at, category_norm, colours,
            brand, marks, tokens, zone_id, lat, lng, status
        ) VALUES (1, 'lost', 'Solo Lost User', 'calculator', 'lost my casio calculator',
                  'Library', '2026-11-25 10:00:00', datetime('now'), 'calculator', '[]',
                  'Casio', '[]', 'calculator casio', 2, 27.606, 77.593, 'open');
        """)
        lost_id = cursor.lastrowid
        conn.commit()

    try:
        # Match when found table has 0 records
        matches = match_new_report(lost_id, "lost", notify=False)
        assert matches == []
    finally:
        with get_main_db() as conn:
            conn.execute("DELETE FROM reports WHERE id = ?", (lost_id,))
            if saved_found:
                placeholders = ",".join("?" * len(saved_cols))
                col_names = ",".join(saved_cols)
                conn.executemany(f"INSERT OR REPLACE INTO reports ({col_names}) VALUES ({placeholders})", saved_found)
            conn.commit()

def test_category_scoring_rules():
    groups = {"bag_backpack": ["backpack", "wallet"]}
    
    # Exact category = 30
    score, reason = score_category("backpack", "backpack", groups)
    assert score == config.WEIGHT_CATEGORY_EXACT
    assert "category: backpack" in reason

    # Group category = 15
    score, reason = score_category("backpack", "wallet", groups)
    assert score == config.WEIGHT_CATEGORY_GROUP
    assert "category group" in reason

    # Different category = 0
    score, reason = score_category("backpack", "charger", groups)
    assert score == 0.0

def test_colour_scoring_rules():
    # Exact overlap = 15
    score, reason = score_colour(["blue", "black"], ["blue", "white"])
    assert score == config.WEIGHT_COLOUR_EXACT
    assert "blue" in reason

    # Neighbouring shade = 8 (navy blue -> blue, black -> grey/black)
    score, reason = score_colour(["grey"], ["black"])
    assert score == config.WEIGHT_COLOUR_NEIGHBOUR

    # Missing / unknown = 7
    score, _ = score_colour([], ["blue"])
    assert score == config.WEIGHT_COLOUR_UNKNOWN

    # Clash = 0
    score, _ = score_colour(["red"], ["green"])
    assert score == config.WEIGHT_COLOUR_CLASH

def test_time_scoring_rules():
    # Found within 24h of loss = 10
    score, reason = score_time("2026-11-20 10:00:00", "2026-11-20 14:00:00")
    assert score == config.WEIGHT_TIME_24H
    assert "found" in reason

    # Found before loss = 0
    score, _ = score_time("2026-11-20 14:00:00", "2026-11-20 10:00:00")
    assert score == config.WEIGHT_TIME_BEFORE
