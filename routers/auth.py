import secrets
import bcrypt
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Request, Response, HTTPException, Form, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel

import config
from db import get_main_db

router = APIRouter(prefix="/auth", tags=["auth"])


# ─── Helpers ────────────────────────────────────────────────────────────────

def hash_pin(pin: str) -> str:
    salt = bcrypt.gensalt(rounds=10)
    return bcrypt.hashpw(pin.encode("utf-8"), salt).decode("utf-8")


def check_pin(pin: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pin.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = (datetime.now() + timedelta(hours=config.SESSION_EXPIRE_HOURS)).strftime("%Y-%m-%d %H:%M:%S")
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_main_db() as conn:
        conn.execute(
            "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (token, user_id, now_str, expires),
        )
        conn.commit()
    return token


def get_current_user(request: Request) -> Optional[dict]:
    """Read session cookie and return user dict, or None if invalid/expired."""
    token = request.cookies.get(config.SESSION_COOKIE_NAME)
    if not token:
        return None
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_main_db() as conn:
        row = conn.execute(
            "SELECT s.user_id, u.name, u.username FROM sessions s "
            "JOIN users u ON u.id = s.user_id "
            "WHERE s.token = ? AND s.expires_at > ?",
            (token, now_str),
        ).fetchone()
    if not row:
        return None
    return {"id": row["user_id"], "name": row["name"], "username": row["username"]}


def require_user(request: Request) -> dict:
    """FastAPI dependency — 401 if not authenticated."""
    user = get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


# ─── Schemas ─────────────────────────────────────────────────────────────────

class RegisterIn(BaseModel):
    name: str
    username: str
    pin: str


class LoginIn(BaseModel):
    username: str
    pin: str


# ─── Endpoints ───────────────────────────────────────────────────────────────

@router.post("/register")
def register(body: RegisterIn, response: Response):
    name = body.name.strip()
    username = body.username.strip().lower()
    pin = body.pin.strip()

    if not name or not username or not pin:
        raise HTTPException(status_code=400, detail="name, username and pin are required")
    if len(pin) != 4 or not pin.isdigit():
        raise HTTPException(status_code=400, detail="PIN must be exactly 4 digits")
    if len(username) < 3:
        raise HTTPException(status_code=400, detail="username must be at least 3 characters")

    pin_hash = hash_pin(pin)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    with get_main_db() as conn:
        existing = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Username already taken")
        conn.execute(
            "INSERT INTO users (name, username, pin_hash, created_at) VALUES (?, ?, ?, ?)",
            (name, username, pin_hash, now_str),
        )
        conn.commit()
        user_id = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()["id"]

    token = create_session(user_id)
    response.set_cookie(
        config.SESSION_COOKIE_NAME,
        token,
        max_age=config.SESSION_EXPIRE_HOURS * 3600,
        httponly=True,
        samesite="lax",
    )
    return {"ok": True, "user": {"id": user_id, "name": name, "username": username}}


@router.post("/login")
def login(body: LoginIn, response: Response):
    username = body.username.strip().lower()
    pin = body.pin.strip()

    if not username or not pin:
        raise HTTPException(status_code=400, detail="username and pin required")

    with get_main_db() as conn:
        row = conn.execute(
            "SELECT id, name, username, pin_hash FROM users WHERE username = ?", (username,)
        ).fetchone()

    if not row or not check_pin(pin, row["pin_hash"]):
        raise HTTPException(status_code=401, detail="Invalid username or PIN")

    token = create_session(row["id"])
    response.set_cookie(
        config.SESSION_COOKIE_NAME,
        token,
        max_age=config.SESSION_EXPIRE_HOURS * 3600,
        httponly=True,
        samesite="lax",
    )
    return {"ok": True, "user": {"id": row["id"], "name": row["name"], "username": row["username"]}}


@router.post("/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(config.SESSION_COOKIE_NAME)
    if token:
        with get_main_db() as conn:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
    response.delete_cookie(config.SESSION_COOKIE_NAME)
    return {"ok": True}


@router.get("/me")
def me(request: Request):
    user = get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user
