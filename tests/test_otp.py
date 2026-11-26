import pytest
import time
from datetime import datetime, timedelta
from fastapi.testclient import TestClient
from main import app
from db import init_db, get_main_db

client1 = TestClient(app)  # Lost owner
client2 = TestClient(app)  # Finder

@pytest.fixture(autouse=True)
def setup_db():
    init_db()

def _setup_active_claim_for_otp():
    ts = int(time.time() * 1000)
    u1 = f"otp_alice_{ts}"
    u2 = f"otp_bob_{ts}"

    client1.post("/auth/register", json={"name": "Alice OTP", "username": u1, "pin": "1234"})
    client2.post("/auth/register", json={"name": "Bob OTP", "username": u2, "pin": "1234"})

    lost_id = client1.post("/api/lost", json={
        "person_name": "Alice OTP",
        "category_raw": "calculator",
        "description_raw": "Black Casio scientific calculator fx-991EX",
        "location_text": "Central Library"
    }).json()["id"]

    found_id = client2.post("/api/found", json={
        "person_name": "Bob OTP",
        "category_raw": "calculator",
        "description_raw": "Black Casio scientific calculator",
        "location_text": "Central Library",
        "verification_question": "What model number is it?"
    }).json()["id"]

    claim_id = client1.post("/api/claims", json={"lost_id": lost_id, "found_id": found_id}).json()["claim_id"]
    client1.post(f"/api/claims/{claim_id}/answer", json={"answer_text": "fx-991EX"})
    client2.post(f"/api/claims/{claim_id}/decision", json={"approved": True})
    client2.post(f"/api/claims/{claim_id}/meeting", json={"meeting_zone_id": 2})
    
    otp_resp = client2.post(f"/api/claims/{claim_id}/otp")
    real_otp = otp_resp.json()["otp"]

    return claim_id, real_otp

def test_otp_wrong_attempts_and_lockout():
    claim_id, real_otp = _setup_active_claim_for_otp()

    # Attempt 1: wrong OTP
    r1 = client2.post(f"/api/claims/{claim_id}/otp/verify", json={"otp": "000000"})
    assert r1.status_code == 400
    assert "2 attempt(s) remaining" in r1.json()["detail"]

    # Attempt 2: wrong OTP
    r2 = client2.post(f"/api/claims/{claim_id}/otp/verify", json={"otp": "111111"})
    assert r2.status_code == 400
    assert "1 attempt(s) remaining" in r2.json()["detail"]

    # Attempt 3: wrong OTP (exhausted)
    r3 = client2.post(f"/api/claims/{claim_id}/otp/verify", json={"otp": "222222"})
    assert r3.status_code == 400
    assert "Max attempts reached" in r3.json()["detail"]

    # Attempt 4: even with correct OTP now, blocked because attempts >= 3
    r4 = client2.post(f"/api/claims/{claim_id}/otp/verify", json={"otp": real_otp})
    assert r4.status_code == 400
    assert "Too many wrong attempts" in r4.json()["detail"]

def test_otp_expiration():
    claim_id, real_otp = _setup_active_claim_for_otp()

    # Artificially set otp_expires_at to 1 hour ago
    past_time = (datetime.now() - timedelta(hours=1)).strftime("%Y-%m-%d %H:%M:%S")
    with get_main_db() as conn:
        conn.execute("UPDATE claims SET otp_expires_at = ? WHERE id = ?", (past_time, claim_id))
        conn.commit()

    # Attempt to verify expired OTP
    resp = client2.post(f"/api/claims/{claim_id}/otp/verify", json={"otp": real_otp})
    assert resp.status_code == 400
    assert "expired" in resp.json()["detail"].lower()
