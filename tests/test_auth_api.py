import pytest
from fastapi.testclient import TestClient
from main import app
from db import init_db

client = TestClient(app)

@pytest.fixture(autouse=True)
def setup_db():
    init_db()

def test_register_success():
    username = f"test_reg_user_{id(client)}"
    resp = client.post("/auth/register", json={
        "name": "Test User",
        "username": username,
        "pin": "1234"
    })
    assert resp.status_code == 200
    data = resp.json()
    assert data["ok"] is True
    assert data["user"]["username"] == username
    assert "session_token" in resp.cookies

def test_register_duplicate_username():
    username = f"dup_user_{id(client)}"
    resp1 = client.post("/auth/register", json={
        "name": "First User",
        "username": username,
        "pin": "1234"
    })
    assert resp1.status_code == 200

    resp2 = client.post("/auth/register", json={
        "name": "Second User",
        "username": username,
        "pin": "5678"
    })
    assert resp2.status_code == 409
    assert "already taken" in resp2.json()["detail"].lower()

def test_register_invalid_pin():
    resp = client.post("/auth/register", json={
        "name": "Bad Pin User",
        "username": "badpin_user",
        "pin": "12"  # must be 4 digits
    })
    assert resp.status_code == 400

    resp_letters = client.post("/auth/register", json={
        "name": "Letter Pin User",
        "username": "letterpin_user",
        "pin": "abcd"
    })
    assert resp_letters.status_code == 400

def test_login_success_and_wrong_pin():
    username = f"login_user_{id(client)}"
    client.post("/auth/register", json={
        "name": "Login Tester",
        "username": username,
        "pin": "4321"
    })

    # Wrong PIN
    resp_wrong = client.post("/auth/login", json={
        "username": username,
        "pin": "0000"
    })
    assert resp_wrong.status_code == 401

    # Correct PIN
    resp_ok = client.post("/auth/login", json={
        "username": username,
        "pin": "4321"
    })
    assert resp_ok.status_code == 200
    assert resp_ok.json()["user"]["username"] == username
    assert "session_token" in resp_ok.cookies

def test_auth_me_and_logout():
    username = f"me_user_{id(client)}"
    reg_resp = client.post("/auth/register", json={
        "name": "Me Tester",
        "username": username,
        "pin": "9999"
    })
    assert reg_resp.status_code == 200

    # /auth/me with cookie
    me_resp = client.get("/auth/me")
    assert me_resp.status_code == 200
    assert me_resp.json()["username"] == username

    # Logout
    logout_resp = client.post("/auth/logout")
    assert logout_resp.status_code == 200

    # /auth/me after logout should be 401
    me_after = client.get("/auth/me")
    assert me_after.status_code == 401
