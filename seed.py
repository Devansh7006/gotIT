import csv
import json
import sqlite3
from datetime import datetime
from collections import Counter
import bcrypt

import config
from db import init_db, get_main_db, get_all_zones
from normaliser import normalize_report_data, clean_text
from matching import compute_and_save_all_matches

def hash_pin(pin: str) -> str:
    salt = bcrypt.gensalt(rounds=10)
    return bcrypt.hashpw(pin.encode("utf-8"), salt).decode("utf-8")

def generate_username(name: str, existing_usernames: set) -> str:
    cleaned = clean_text(name).replace(" ", "_")
    base = cleaned if cleaned else "user"
    username = base
    counter = 1
    while username in existing_usernames:
        username = f"{base}{counter}"
        counter += 1
    existing_usernames.add(username)
    return username

def run_seed(force: bool = True):
    print("Initializing databases and loading zones...")
    init_db()

    conn = get_main_db()
    cursor = conn.cursor()

    if force:
        print("Clearing existing data from main tables...")
        cursor.execute("DELETE FROM messages;")
        cursor.execute("DELETE FROM claims;")
        cursor.execute("DELETE FROM matches;")
        cursor.execute("DELETE FROM pings;")
        cursor.execute("DELETE FROM notifications;")
        cursor.execute("DELETE FROM reports;")
        cursor.execute("DELETE FROM sessions;")
        cursor.execute("DELETE FROM users;")
        cursor.execute("DELETE FROM sqlite_sequence WHERE name IN ('users', 'reports', 'matches', 'claims', 'messages', 'notifications', 'pings');")
        conn.commit()

    if not config.SEED_FILE.exists():
        print(f"Error: {config.SEED_FILE} does not exist!")
        return

    # Read CSV
    with open(config.SEED_FILE, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        rows = list(reader)

    print(f"Read {len(rows)} rows from {config.SEED_FILE.name}")

    # 1. Create users for distinct person_name
    distinct_names = []
    for r in rows:
        name = r.get("person_name", "").strip()
        if name and name not in distinct_names:
            distinct_names.append(name)

    existing_usernames = set()
    user_id_map = {}
    default_pin_hash = hash_pin(config.DEFAULT_USER_PIN)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    for name in distinct_names:
        username = generate_username(name, existing_usernames)
        cursor.execute("""
        INSERT INTO users (name, username, pin_hash, created_at)
        VALUES (?, ?, ?, ?);
        """, (name, username, default_pin_hash, now_str))
        user_id_map[name] = cursor.lastrowid

    # Pre-seed devansh (@goyal) with PIN 1234 so active sessions have live test reports
    cursor.execute("""
    INSERT INTO users (name, username, pin_hash, created_at)
    VALUES (?, ?, ?, ?);
    """, ("devansh", "goyal", default_pin_hash, now_str))
    devansh_id = cursor.lastrowid

    conn.commit()
    print(f"Created {len(user_id_map) + 1} users with default PIN '{config.DEFAULT_USER_PIN}'.")

    # 2. Insert reports through normaliser
    inserted_count = 0
    unresolved_locations = 0
    category_counter = Counter()
    zone_counter = Counter()

    zones = get_all_zones()
    zones_by_id = {z["id"]: z["name"] for z in zones}

    for idx, r in enumerate(rows):
        r_type = r.get("type", "lost").strip().lower()
        person_name = r.get("person_name", "").strip()
        # Give devansh a few sample lost & found items for immediate UI testing under "My Reports"
        if idx in (0, 1, 2, 7):
            user_id = devansh_id
            person_name = "devansh"
        else:
            user_id = user_id_map.get(person_name, 1)
        cat_raw = r.get("category_raw", "").strip()
        desc_raw = r.get("description_raw", "").strip()
        loc_raw = r.get("location_text", "").strip()
        event_time_raw = r.get("event_time", "").strip()
        verif_q = r.get("verification_question", "").strip() if r_type == "found" else None

        # Pass through normaliser
        norm_data = normalize_report_data(
            category_raw=cat_raw,
            description_raw=desc_raw,
            location_text=loc_raw,
            event_time_raw=event_time_raw,
            report_type=r_type
        )

        category_counter[norm_data["category_norm"]] += 1
        if norm_data["zone_id"]:
            zone_name = zones_by_id.get(norm_data["zone_id"], f"Zone {norm_data['zone_id']}")
            zone_counter[zone_name] += 1
        else:
            unresolved_locations += 1

        cursor.execute("""
        INSERT INTO reports (
            user_id, type, person_name, category_raw, description_raw,
            location_text, event_time, verification_question, created_at,
            category_norm, colours, brand, marks, tokens, zone_id, lat, lng, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open');
        """, (
            user_id,
            r_type,
            person_name,
            norm_data["category_raw"],
            norm_data["description_raw"],
            norm_data["location_text"],
            norm_data["event_time"],
            verif_q,
            now_str,
            norm_data["category_norm"],
            norm_data["colours"],
            norm_data["brand"],
            norm_data["marks"],
            norm_data["tokens"],
            norm_data["zone_id"],
            norm_data["lat"],
            norm_data["lng"]
        ))
        inserted_count += 1

    conn.commit()
    print(f"\n--- SEEDING COMPLETED ---")
    print(f"Number of rows inserted: {inserted_count}")
    print(f"Unresolved locations count: {unresolved_locations}")

    print("\nTop 3 categories:")
    for cat, count in category_counter.most_common(3):
        print(f"  - {cat}: {count}")

    print("\nTop 3 zones:")
    for zone, count in zone_counter.most_common(3):
        print(f"  - {zone}: {count}")

    # 3. Compute and save matches for all lost reports
    print("\nComputing and saving matches for all open lost reports...")
    compute_and_save_all_matches()

    match_count = cursor.execute("SELECT COUNT(*) FROM matches").fetchone()[0]
    print(f"Saved {match_count} total matches across reports.")

if __name__ == "__main__":
    run_seed(force=True)
