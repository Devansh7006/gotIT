from datetime import datetime

from fastapi import APIRouter, Request, HTTPException, Depends

from db import get_main_db
from routers.auth import require_user
from routers.notifications import create_notification

router = APIRouter(prefix="/api", tags=["pings"])


@router.post("/found/{found_id}/ping/{lost_id}")
def ping_owner(
    found_id: int,
    lost_id: int,
    request: Request,
    user: dict = Depends(require_user),
):
    with get_main_db() as conn:
        # Verify found report belongs to the current user
        found_rep = conn.execute(
            "SELECT * FROM reports WHERE id = ? AND type = 'found'", (found_id,)
        ).fetchone()
        if not found_rep:
            raise HTTPException(status_code=404, detail="Found report not found")
        if found_rep["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Forbidden — not your found report")

        # Verify lost report exists and is open
        lost_rep = conn.execute(
            "SELECT * FROM reports WHERE id = ? AND type = 'lost'", (lost_id,)
        ).fetchone()
        if not lost_rep:
            raise HTTPException(status_code=404, detail="Lost report not found")

        # One ping per found–lost pair
        existing = conn.execute(
            "SELECT id FROM pings WHERE found_id = ? AND lost_id = ?",
            (found_id, lost_id),
        ).fetchone()
        if existing:
            raise HTTPException(
                status_code=409,
                detail="You already pinged the owner of this lost item. Please wait for them to respond.",
            )

        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        conn.execute(
            "INSERT INTO pings (found_id, lost_id, created_at) VALUES (?, ?, ?)",
            (found_id, lost_id, now_str),
        )
        conn.commit()

    # Notify the lost-report owner
    cat = found_rep["category_norm"].replace("_", " ")
    create_notification(
        lost_rep["user_id"],
        "ping",
        f"{user['name']} may have found your {cat}! Tap to review.",
        f"/#lost?report={lost_id}",
    )

    return {"ok": True, "message": "Ping sent to the item owner."}
