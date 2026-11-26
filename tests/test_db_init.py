import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import sqlite3
import pytest
import config
from db import init_db, get_main_db, get_completed_db, get_all_zones

def test_db_initialization():
    init_db()
    
    # Check main database tables
    with get_main_db() as conn:
        tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
        expected_tables = ["users", "sessions", "zones", "reports", "matches", "claims", "messages", "notifications", "pings"]
        for table in expected_tables:
            assert table in tables, f"Expected table {table} not in main db"
            
        # Check required indexes
        indexes = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='index'").fetchall()]
        expected_indexes = [
            "idx_reports_type_status",
            "idx_reports_category_norm",
            "idx_reports_zone_id",
            "idx_matches_lost_id",
            "idx_matches_found_id",
            "idx_notifications_user_read"
        ]
        for idx in expected_indexes:
            assert idx in indexes, f"Expected index {idx} not in main db"
            
    # Check completed database table
    with get_completed_db() as conn:
        comp_tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
        assert "transactions" in comp_tables, "Expected transactions table in completed.db"

def test_zones_loaded():
    zones = get_all_zones()
    assert len(zones) >= 23, "Expected at least 23 zones loaded from zones.json"
    
    # Verify zone structure
    library_zone = next((z for z in zones if "Library" in z["name"]), None)
    assert library_zone is not None
    assert library_zone["lat"] is not None
    assert library_zone["lng"] is not None
    assert isinstance(library_zone["aliases"], list)
    assert isinstance(library_zone["nearby_zone_ids"], list)
