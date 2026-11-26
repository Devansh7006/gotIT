from datetime import datetime
from typing import List

from fastapi import APIRouter, Request, HTTPException, Depends
from pydantic import BaseModel

from db import get_main_db
from routers.auth import require_user

router = APIRouter(prefix="/api", tags=["notifications"])


@router.get("/notifications")
def get_notifications(request: Request, user: dict = Depends(require_user)):
    with get_main_db() as conn:
        rows = conn.execute(
            "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
            (user["id"],),
        ).fetchall()
    return [dict(r) for r in rows]


@router.post("/notifications/read")
def mark_read(request: Request, user: dict = Depends(require_user)):
    with get_main_db() as conn:
        conn.execute(
            "UPDATE notifications SET read = 1 WHERE user_id = ?", (user["id"],)
        )
        conn.commit()
    return {"ok": True}


def create_notification(user_id: int, type: str, text: str, link: str):
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_main_db() as conn:
        conn.execute(
            "INSERT INTO notifications (user_id, type, text, link, read, created_at) VALUES (?,?,?,?,0,?)",
            (user_id, type, text, link, now_str),
        )
        conn.commit()
