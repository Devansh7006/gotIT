import pytest
import time
from fastapi.testclient import TestClient
from main import app
from db import init_db, get_main_db, get_completed_db

client1 = TestClient(app)  # Lost owner
client2 = TestClient(app)  # Finder
client3 = TestClient(app)  # Third party

@pytest.fixture(autouse=True)
def setup_db():
    init_db()

def _create_users_and_reports():
    ts = int(time.time() * 1000)
    u1_name = f"lost_user_{ts}"
    u2_name = f"found_user_{ts}"
    u3_name = f"third_user_{ts}"

    # Register 3 users
    r1 = client1.post("/auth/register", json={"name": "Alice Lost", "username": u1_name, "pin": "1234"})
    r2 = client2.post("/auth/register", json={"name": "Bob Finder", "username": u2_name, "pin": "1234"})
    r3 = client3.post("/auth/register", json={"name": "Charlie Third", "username": u3_name, "pin": "1234"})
    
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 200

    u1_id = r1.json()["user"]["id"]
    u2_id = r2.json()["user"]["id"]
    u3_id = r3.json()["user"]["id"]

    # Alice posts lost report
    lost_resp = client1.post("/api/lost", json={
        "person_name": "Alice Lost",
        "category_raw": "water bottle",
        "description_raw": "Navy Borosil water bottle with dent on cap",
        "location_text": "Central Library",
        "event_time": "yesterday 2 pm"
    })
    assert lost_resp.status_code == 200
    lost_id = lost_resp.json()["id"]

    # Bob posts found report
    found_resp = client2.post("/api/found", json={
        "person_name": "Bob Finder",
        "category_raw": "bottle",
        "description_raw": "Blue steel water bottle with dented cap",
        "location_text": "Central Library",
        "event_time": "today 10 am",
        "verification_question": "What brand is printed on the side?"
    })
    assert found_resp.status_code == 200
    found_id = found_resp.json()["id"]

    return u1_id, u2_id, u3_id, lost_id, found_id

def test_ping_and_duplicate_ping():
    _, _, _, lost_id, found_id = _create_users_and_reports()

    # Bob (finder) pings Alice (lost owner)
    resp1 = client2.post(f"/api/found/{found_id}/ping/{lost_id}")
    assert resp1.status_code == 200
    assert resp1.json()["ok"] is True

    # Duplicate ping should be 409
    resp2 = client2.post(f"/api/found/{found_id}/ping/{lost_id}")
    assert resp2.status_code == 409
    assert "already pinged" in resp2.json()["detail"].lower()

def test_full_claim_lifecycle_to_completed_db():
    u1_id, u2_id, u3_id, lost_id, found_id = _create_users_and_reports()

    # 1. Alice creates claim
    c_resp = client1.post("/api/claims", json={"lost_id": lost_id, "found_id": found_id})
    assert c_resp.status_code == 200
    claim_id = c_resp.json()["claim_id"]
    assert c_resp.json()["status"] == "awaiting_answer"

    # Unauthorized access guard: Charlie (client3) cannot see or answer Alice's claim
    guard_resp = client3.get(f"/api/claims/{claim_id}")
    assert guard_resp.status_code == 403

    # Alice fetches claim details
    detail_resp = client1.get(f"/api/claims/{claim_id}")
    assert detail_resp.status_code == 200
    assert detail_resp.json()["role"] == "claimant"

    # 2. Alice submits verification answer
    ans_resp = client1.post(f"/api/claims/{claim_id}/answer", json={"answer_text": "Borosil with small dent"})
    assert ans_resp.status_code == 200
    assert ans_resp.json()["status"] == "answer_submitted"

    # 3. Bob decides: approves claim
    dec_resp = client2.post(f"/api/claims/{claim_id}/decision", json={"approved": True})
    assert dec_resp.status_code == 200
    assert dec_resp.json()["status"] == "chat_open"

    # 4. Chat messages back and forth
    m1 = client1.post(f"/api/claims/{claim_id}/messages", json={"text": "Hi Bob! Thanks for finding my bottle."})
    assert m1.status_code == 200
    m2 = client2.post(f"/api/claims/{claim_id}/messages", json={"text": "Sure Alice! Where should we meet?"})
    assert m2.status_code == 200

    chat_history = client1.get(f"/api/claims/{claim_id}/messages")
    assert chat_history.status_code == 200
    messages = chat_history.json()
    assert len(messages) >= 2

    # 5. Set meeting place
    meet_resp = client2.post(f"/api/claims/{claim_id}/meeting", json={"meeting_zone_id": 2})
    assert meet_resp.status_code == 200
    assert meet_resp.json()["status"] == "meeting_set"

    # 6. Issue OTP (finder initiates handover verification)
    otp_issue = client2.post(f"/api/claims/{claim_id}/otp")
    assert otp_issue.status_code == 200
    assert otp_issue.json()["status"] == "otp_issued"
    otp_code = otp_issue.json()["otp"]  # Only returned for notifications/simulation

    # 7. Bob verifies OTP provided by Alice
    verify_resp = client2.post(f"/api/claims/{claim_id}/otp/verify", json={"otp": otp_code})
    assert verify_resp.status_code == 200
    assert verify_resp.json()["status"] == "completed"

    # 8. Check that transaction exists in completed.db
    completed_resp = client1.get("/api/completed?type=lost")
    assert completed_resp.status_code == 200
    records = completed_resp.json()
    assert len(records) >= 1
    assert records[0]["claim_id"] == claim_id
    assert records[0]["lost_snapshot"]["category_norm"] == "water_bottle"

def test_claim_rejection_flow():
    _, _, _, lost_id, found_id = _create_users_and_reports()

    # Alice creates claim
    c_resp = client1.post("/api/claims", json={"lost_id": lost_id, "found_id": found_id})
    claim_id = c_resp.json()["claim_id"]

    # Alice submits incorrect answer
    client1.post(f"/api/claims/{claim_id}/answer", json={"answer_text": "Milton bottle"})

    # Bob rejects
    dec_resp = client2.post(f"/api/claims/{claim_id}/decision", json={"approved": False})
    assert dec_resp.status_code == 200
    assert dec_resp.json()["status"] == "rejected"
