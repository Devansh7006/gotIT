import sqlite3
import json
import logging
from pathlib import Path
from typing import Optional, List, Dict, Any
from datetime import datetime

import config

logger = logging.getLogger("lostfound.db")

def get_main_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(config.MAIN_DB_PATH), timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    return conn

def get_completed_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(config.COMPLETED_DB_PATH), timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    return conn

def init_db():
    """Initializes schemas for both lostfound.db and completed.db, and loads zones."""
    # 1. Main Database (lostfound.db)
    with get_main_db() as conn:
        cursor = conn.cursor()
        
        # users table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            username TEXT UNIQUE NOT NULL,
            pin_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """)
        
        # sessions table for token cookie auth
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        """)
        
        # zones table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS zones (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            aliases TEXT NOT NULL, -- JSON array
            lat REAL,
            lng REAL,
            nearby_zone_ids TEXT NOT NULL -- JSON array
        );
        """)
        
        # reports table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            type TEXT NOT NULL CHECK(type IN ('lost', 'found')),
            person_name TEXT NOT NULL,
            category_raw TEXT NOT NULL,
            description_raw TEXT NOT NULL,
            location_text TEXT NOT NULL,
            event_time TEXT NOT NULL,
            verification_question TEXT,
            created_at TEXT NOT NULL,
            -- Understood fields
            category_norm TEXT NOT NULL,
            colours TEXT NOT NULL, -- JSON list
            brand TEXT,
            marks TEXT NOT NULL, -- JSON list
            tokens TEXT NOT NULL,
            zone_id INTEGER,
            lat REAL,
            lng REAL,
            -- Status
            status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'in_claim', 'reunited')),
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (zone_id) REFERENCES zones(id)
        );
        """)
        
        # matches table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS matches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            lost_id INTEGER NOT NULL,
            found_id INTEGER NOT NULL,
            score REAL NOT NULL,
            label TEXT NOT NULL CHECK(label IN ('Strong', 'Likely', 'Possible')),
            reasons TEXT NOT NULL, -- JSON list of strings
            notified INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            UNIQUE(lost_id, found_id),
            FOREIGN KEY (lost_id) REFERENCES reports(id) ON DELETE CASCADE,
            FOREIGN KEY (found_id) REFERENCES reports(id) ON DELETE CASCADE
        );
        """)
        
        # claims table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS claims (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            lost_id INTEGER NOT NULL,
            found_id INTEGER NOT NULL,
            status TEXT NOT NULL CHECK(status IN (
                'awaiting_answer', 'answer_submitted', 'rejected',
                'chat_open', 'meeting_set', 'otp_issued', 'completed', 'cancelled'
            )),
            answer_text TEXT,
            meeting_zone_id INTEGER,
            meeting_lat REAL,
            meeting_lng REAL,
            otp_hash TEXT,
            otp_expires_at TEXT,
            otp_attempts INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (lost_id) REFERENCES reports(id),
            FOREIGN KEY (found_id) REFERENCES reports(id),
            FOREIGN KEY (meeting_zone_id) REFERENCES zones(id)
        );
        """)
        
        # messages table (chat between lost and found users)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            claim_id INTEGER NOT NULL,
            sender_id INTEGER NOT NULL,
            text TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (claim_id) REFERENCES claims(id) ON DELETE CASCADE,
            FOREIGN KEY (sender_id) REFERENCES users(id)
        );
        """)
        
        # notifications table
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            type TEXT NOT NULL,
            text TEXT NOT NULL,
            link TEXT NOT NULL,
            read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        """)
        
        # pings table (finder pinging lost owner)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS pings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            found_id INTEGER NOT NULL,
            lost_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(found_id, lost_id),
            FOREIGN KEY (found_id) REFERENCES reports(id) ON DELETE CASCADE,
            FOREIGN KEY (lost_id) REFERENCES reports(id) ON DELETE CASCADE
        );
        """)
        
        # Indexes required by specification
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_reports_type_status ON reports(type, status);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_reports_category_norm ON reports(category_norm);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_reports_zone_id ON reports(zone_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_matches_lost_id ON matches(lost_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_matches_found_id ON matches(found_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read);")

    # 2. Completed Database (completed.db)
    with get_completed_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            claim_id INTEGER NOT NULL,
            lost_snapshot TEXT NOT NULL, -- JSON
            found_snapshot TEXT NOT NULL, -- JSON
            lost_user_id INTEGER NOT NULL,
            found_user_id INTEGER NOT NULL,
            meeting_place TEXT NOT NULL,
            completed_at TEXT NOT NULL
        );
        """)

    # 3. Load zones from zones.json
    load_zones()

def load_zones():
    """Loads zone definitions from data/zones.json into the database."""
    if not config.ZONES_FILE.exists():
        logger.warning(f"Zones file {config.ZONES_FILE} not found!")
        return

    with open(config.ZONES_FILE, "r", encoding="utf-8") as f:
        data = json.load(f)

    zones_list = data.get("zones", [])
    with get_main_db() as conn:
        cursor = conn.cursor()
        for z in zones_list:
            cursor.execute("""
            INSERT OR REPLACE INTO zones (id, name, aliases, lat, lng, nearby_zone_ids)
            VALUES (?, ?, ?, ?, ?, ?);
            """, (
                z["id"],
                z["name"],
                json.dumps(z.get("aliases", []), ensure_ascii=False),
                z.get("lat"),
                z.get("lng"),
                json.dumps(z.get("nearby_zone_ids", []), ensure_ascii=False)
            ))
        conn.commit()
    logger.info(f"Loaded {len(zones_list)} zones into zones table.")

def get_all_zones() -> List[Dict[str, Any]]:
    """Retrieves all zones parsed from DB."""
    with get_main_db() as conn:
        rows = conn.execute("SELECT id, name, aliases, lat, lng, nearby_zone_ids FROM zones ORDER BY id").fetchall()
        result = []
        for r in rows:
            result.append({
                "id": r["id"],
                "name": r["name"],
                "aliases": json.loads(r["aliases"]) if r["aliases"] else [],
                "lat": r["lat"],
                "lng": r["lng"],
                "nearby_zone_ids": json.loads(r["nearby_zone_ids"]) if r["nearby_zone_ids"] else []
            })
        return result

def get_zone_by_id(zone_id: int) -> Optional[Dict[str, Any]]:
    with get_main_db() as conn:
        r = conn.execute("SELECT id, name, aliases, lat, lng, nearby_zone_ids FROM zones WHERE id = ?", (zone_id,)).fetchone()
        if not r:
            return None
        return {
            "id": r["id"],
            "name": r["name"],
            "aliases": json.loads(r["aliases"]) if r["aliases"] else [],
            "lat": r["lat"],
            "lng": r["lng"],
            "nearby_zone_ids": json.loads(r["nearby_zone_ids"]) if r["nearby_zone_ids"] else []
        }

if __name__ == "__main__":
    init_db()
    print("Database initialized successfully!")
    zones = get_all_zones()
    print(f"Verified {len(zones)} zones in DB.")
