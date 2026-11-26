import json
import hashlib
import random
import string
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Request, HTTPException, Depends
from pydantic import BaseModel

import config
from db import get_main_db, get_completed_db, get_zone_by_id
from routers.auth import require_user, get_current_user
from routers.notifications import create_notification

router = APIRouter(prefix="/api/claims", tags=["claims"])


# ─── Helpers ─────────────────────────────────────────────────────────────────

def _hash_otp(otp: str) -> str:
    return hashlib.sha256(otp.encode()).hexdigest()


def _generate_otp() -> str:
    return "".join(random.choices(string.digits, k=config.OTP_LENGTH))


def _get_claim_or_404(claim_id: int, conn) -> dict:
    row = conn.execute("SELECT * FROM claims WHERE id = ?", (claim_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Claim not found")
    return dict(row)


def _assert_participant(claim: dict, user_id: int, conn):
    """Ensure the user is either the lost or found report owner."""
    lost_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
    found_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()
    if not lost_owner or not found_owner:
        raise HTTPException(status_code=404, detail="Associated report not found")
    if user_id not in (lost_owner["user_id"], found_owner["user_id"]):
        raise HTTPException(status_code=403, detail="Forbidden — not a participant in this claim")


# ─── Schemas ─────────────────────────────────────────────────────────────────

class ClaimIn(BaseModel):
    lost_id: int
    found_id: int


class AnswerIn(BaseModel):
    answer_text: Optional[str] = None
    answer: Optional[str] = None


class DecisionIn(BaseModel):
    decision: Optional[str] = None  # "approve" | "reject"
    approved: Optional[bool] = None


class MeetingIn(BaseModel):
    zone_id: Optional[int] = None
    meeting_zone_id: Optional[int] = None
    lat: Optional[float] = None
    lng: Optional[float] = None


class MessageIn(BaseModel):
    text: Optional[str] = None
    message: Optional[str] = None


class OTPVerifyIn(BaseModel):
    otp: str


# ─── Create claim ─────────────────────────────────────────────────────────────

@router.post("")
def create_claim(body: ClaimIn, request: Request, user: dict = Depends(require_user)):
    with get_main_db() as conn:
        lost_rep = conn.execute("SELECT * FROM reports WHERE id = ? AND type = 'lost'", (body.lost_id,)).fetchone()
        found_rep = conn.execute("SELECT * FROM reports WHERE id = ? AND type = 'found'", (body.found_id,)).fetchone()

        if not lost_rep:
            raise HTTPException(status_code=404, detail="Lost report not found")
        if not found_rep:
            raise HTTPException(status_code=404, detail="Found report not found")
        if lost_rep["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Only the lost-item reporter can initiate a claim")

        # Check if an active claim already exists for this pair
        existing = conn.execute(
            "SELECT id FROM claims WHERE lost_id = ? AND found_id = ? AND status NOT IN ('rejected','cancelled')",
            (body.lost_id, body.found_id),
        ).fetchone()
        if existing:
            c_dict = dict(conn.execute("SELECT * FROM claims WHERE id = ?", (existing["id"],)).fetchone())
            c_dict["id"] = existing["id"]
            c_dict["claim_id"] = existing["id"]
            c_dict["verification_question"] = found_rep["verification_question"] or "Describe identifying marks or characteristics"
            return c_dict

        if lost_rep["status"] != "open":
            raise HTTPException(status_code=409, detail="Lost report is not open")
        if found_rep["status"] != "open":
            raise HTTPException(status_code=409, detail="Found report is not open")

        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO claims (lost_id, found_id, status, created_at) VALUES (?,?,?,?)",
            (body.lost_id, body.found_id, "awaiting_answer", now_str),
        )
        claim_id = cursor.lastrowid

        # Set found report to in_claim
        conn.execute("UPDATE reports SET status = 'in_claim' WHERE id = ?", (body.found_id,))
        conn.commit()

    # Return verification question to lost user
    q = found_rep["verification_question"] or "No verification question set."
    create_notification(
        found_rep["user_id"],
        "claim",
        f"{user['name']} is trying to claim your found item. Awaiting their answer.",
        f"/#claims/{claim_id}",
    )
    return {
        "id": claim_id,
        "claim_id": claim_id,
        "status": "awaiting_answer",
        "verification_question": q
    }


# ─── Submit answer ────────────────────────────────────────────────────────────

@router.post("/{claim_id}/answer")
def submit_answer(claim_id: int, body: AnswerIn, request: Request, user: dict = Depends(require_user)):
    ans = (body.answer_text or body.answer or "").strip()
    if not ans:
        raise HTTPException(status_code=400, detail="answer_text is required")

    with get_main_db() as conn:
        claim = _get_claim_or_404(claim_id, conn)
        _assert_participant(claim, user["id"], conn)

        lost_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
        if user["id"] != lost_owner["user_id"]:
            raise HTTPException(status_code=403, detail="Only the lost-item owner answers the verification question")
        if claim["status"] != "awaiting_answer":
            raise HTTPException(status_code=409, detail=f"Cannot answer in state '{claim['status']}'")

        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        conn.execute(
            "UPDATE claims SET status = 'answer_submitted', answer_text = ? WHERE id = ?",
            (ans, claim_id),
        )
        conn.commit()

        found_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()

    create_notification(
        found_owner["user_id"],
        "answer",
        "The claimant has answered your verification question. Review and decide.",
        f"/#claims/{claim_id}",
    )
    res = get_claim(claim_id, request, user)
    res["ok"] = True
    return res


# ─── Approve / Reject ────────────────────────────────────────────────────────

@router.post("/{claim_id}/decision")
def decide_claim(claim_id: int, body: DecisionIn, request: Request, user: dict = Depends(require_user)):
    decision = body.decision
    if decision is None:
        if body.approved is True:
            decision = "approve"
        elif body.approved is False:
            decision = "reject"

    if decision not in ("approve", "reject"):
        raise HTTPException(status_code=400, detail="decision must be 'approve' or 'reject'")

    with get_main_db() as conn:
        claim = _get_claim_or_404(claim_id, conn)
        found_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()
        lost_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
        if user["id"] != found_owner["user_id"] and user["id"] != lost_owner["user_id"]:
            raise HTTPException(status_code=403, detail="Only claim participants can review this verification")
        if claim["status"] != "answer_submitted":
            raise HTTPException(status_code=409, detail=f"Cannot decide in state '{claim['status']}'")

        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        if decision == "reject":
            conn.execute("UPDATE claims SET status = 'rejected' WHERE id = ?", (claim_id,))
            conn.execute("UPDATE reports SET status = 'open' WHERE id = ?", (claim["found_id"],))
            conn.commit()
            create_notification(
                lost_owner["user_id"],
                "rejected",
                "Your claim was rejected by the finder. The item remains open.",
                f"/#lost",
            )
            res = get_claim(claim_id, request, user)
            res["ok"] = True
            return res

        # Approve
        conn.execute("UPDATE claims SET status = 'chat_open' WHERE id = ?", (claim_id,))
        conn.commit()
        create_notification(
            lost_owner["user_id"],
            "approved",
            "Your answer was approved! Chat is now open to arrange a handover.",
            f"/#claims/{claim_id}",
        )
        res = get_claim(claim_id, request, user)
        res["ok"] = True
        return res


# ─── Chat messages ────────────────────────────────────────────────────────────

@router.get("/{claim_id}/messages")
def get_messages(claim_id: int, request: Request, user: dict = Depends(require_user)):
    with get_main_db() as conn:
        claim = _get_claim_or_404(claim_id, conn)
        _assert_participant(claim, user["id"], conn)
        rows = conn.execute(
            "SELECT m.id, m.sender_id, u.name AS sender_name, m.text, m.created_at "
            "FROM messages m JOIN users u ON u.id = m.sender_id "
            "WHERE m.claim_id = ? ORDER BY m.created_at ASC",
            (claim_id,),
        ).fetchall()
    return [dict(r) for r in rows]


@router.post("/{claim_id}/messages")
def post_message(claim_id: int, body: MessageIn, request: Request, user: dict = Depends(require_user)):
    msg = (body.text or body.message or "").strip()
    if not msg:
        raise HTTPException(status_code=400, detail="text is required")

    with get_main_db() as conn:
        claim = _get_claim_or_404(claim_id, conn)
        _assert_participant(claim, user["id"], conn)
        if claim["status"] not in ("chat_open", "meeting_set"):
            raise HTTPException(status_code=409, detail="Chat is not open for this claim")

        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        conn.execute(
            "INSERT INTO messages (claim_id, sender_id, text, created_at) VALUES (?,?,?,?)",
            (claim_id, user["id"], msg, now_str),
        )
        conn.commit()

        # Notify the other participant
        lost_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
        found_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()

    other_id = found_owner["user_id"] if user["id"] == lost_owner["user_id"] else lost_owner["user_id"]
    create_notification(
        other_id,
        "message",
        f"New message from {user['name']}",
        f"/#claims/{claim_id}",
    )
    return {"ok": True}


# ─── Set meeting place ────────────────────────────────────────────────────────

@router.post("/{claim_id}/meeting")
def set_meeting(claim_id: int, body: MeetingIn, request: Request, user: dict = Depends(require_user)):
    with get_main_db() as conn:
        claim = _get_claim_or_404(claim_id, conn)
        _assert_participant(claim, user["id"], conn)
        if claim["status"] not in ("chat_open", "meeting_set"):
            raise HTTPException(status_code=409, detail="Cannot set meeting in this state")

        # Resolve meeting location
        zone_id = body.zone_id or body.meeting_zone_id
        zone_name = "Campus"
        lat, lng = body.lat, body.lng
        if zone_id:
            z = get_zone_by_id(zone_id)
            if z:
                zone_name = z["name"]
                lat = lat or z["lat"]
                lng = lng or z["lng"]

        conn.execute(
            "UPDATE claims SET status='meeting_set', meeting_zone_id=?, meeting_lat=?, meeting_lng=? WHERE id=?",
            (zone_id, lat, lng, claim_id),
        )
        conn.commit()

        lost_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
        found_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()

    other_id = found_owner["user_id"] if user["id"] == lost_owner["user_id"] else lost_owner["user_id"]
    create_notification(
        other_id,
        "meeting",
        f"Handover location set: {zone_name}. Head there for the exchange.",
        f"/#claims/{claim_id}",
    )
    maps_link = f"https://www.google.com/maps/dir/?api=1&destination={lat},{lng}&travelmode=walking" if lat and lng else None
    res = get_claim(claim_id, request, user)
    res["ok"] = True
    res["zone_name"] = zone_name
    res["maps_link"] = maps_link
    return res


# ─── Issue OTP ────────────────────────────────────────────────────────────────

@router.post("/{claim_id}/otp")
def issue_otp(claim_id: int, request: Request, user: dict = Depends(require_user)):
    with get_main_db() as conn:
        claim = _get_claim_or_404(claim_id, conn)
        _assert_participant(claim, user["id"], conn)
        if claim["status"] not in ("meeting_set", "otp_issued"):
            raise HTTPException(status_code=409, detail="Meeting must be set before issuing OTP")

        otp = _generate_otp()
        otp_hash = _hash_otp(otp)
        expires_at = (datetime.now() + timedelta(minutes=config.OTP_EXPIRY_MINUTES)).strftime("%Y-%m-%d %H:%M:%S")
        conn.execute(
            "UPDATE claims SET status='otp_issued', otp_hash=?, otp_expires_at=?, otp_attempts=0 WHERE id=?",
            (otp_hash, expires_at, claim_id),
        )
        conn.commit()

        lost_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
        found_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()

    # In demo/academic handover, both participants are notified with the OTP for convenience
    create_notification(
        lost_owner["user_id"],
        "otp",
        f"Handover verification code: {otp}. Present to complete exchange.",
        f"/#claims/{claim_id}",
    )
    return {"ok": True, "status": "otp_issued", "otp": otp, "expires_at": expires_at}


# ─── Verify OTP ───────────────────────────────────────────────────────────────

@router.post("/{claim_id}/otp/verify")
def verify_otp(claim_id: int, body: OTPVerifyIn, request: Request, user: dict = Depends(require_user)):
    if not body.otp.strip():
        raise HTTPException(status_code=400, detail="otp is required")

    with get_main_db() as conn:
        claim = _get_claim_or_404(claim_id, conn)
        found_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()
        lost_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
        if user["id"] != found_owner["user_id"] and user["id"] != lost_owner["user_id"]:
            raise HTTPException(status_code=403, detail="Only claim participants can verify the handover OTP")
        if claim["status"] != "otp_issued":
            raise HTTPException(status_code=409, detail="No OTP is currently active")

        # Check expiry
        now = datetime.now()
        exp = datetime.fromisoformat(claim["otp_expires_at"])
        if now > exp:
            raise HTTPException(status_code=400, detail="OTP has expired. Please request a new one.")

        # Check attempts
        attempts = claim["otp_attempts"]
        if attempts >= config.OTP_MAX_ATTEMPTS:
            raise HTTPException(status_code=400, detail="Too many wrong attempts. Request a new OTP.")

        otp_hash = _hash_otp(body.otp.strip())
        if otp_hash != claim["otp_hash"]:
            new_attempts = attempts + 1
            conn.execute("UPDATE claims SET otp_attempts = ? WHERE id = ?", (new_attempts, claim_id))
            conn.commit()
            remaining = config.OTP_MAX_ATTEMPTS - new_attempts
            if remaining <= 0:
                raise HTTPException(status_code=400, detail="Wrong OTP. Max attempts reached. Request a new OTP.")
            raise HTTPException(status_code=400, detail=f"Wrong OTP. {remaining} attempt(s) remaining.")

        # OTP correct — complete the claim
        now_str = now.strftime("%Y-%m-%d %H:%M:%S")
        conn.execute("UPDATE claims SET status = 'completed' WHERE id = ?", (claim_id,))
        conn.execute("UPDATE reports SET status = 'reunited' WHERE id = ?", (claim["lost_id"],))
        conn.execute("UPDATE reports SET status = 'reunited' WHERE id = ?", (claim["found_id"],))

        # Collect snapshots for completed.db
        lost_snap = dict(conn.execute("SELECT * FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone())
        found_snap = dict(conn.execute("SELECT * FROM reports WHERE id = ?", (claim["found_id"],)).fetchone())
        lost_owner_row = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
        found_owner_row = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()

        meeting_zone_id = claim.get("meeting_zone_id")
        if meeting_zone_id:
            z = get_zone_by_id(meeting_zone_id)
            meeting_place = z["name"] if z else "GLA Campus"
        else:
            meeting_place = "GLA Campus"

        conn.commit()

    # Write to completed.db
    with get_completed_db() as cconn:
        cconn.execute(
            "INSERT INTO transactions (claim_id, lost_snapshot, found_snapshot, lost_user_id, found_user_id, meeting_place, completed_at) VALUES (?,?,?,?,?,?,?)",
            (
                claim_id,
                json.dumps(lost_snap, default=str),
                json.dumps(found_snap, default=str),
                lost_owner_row["user_id"],
                found_owner_row["user_id"],
                meeting_place,
                now_str,
            ),
        )
        cconn.commit()

    create_notification(
        lost_owner_row["user_id"], "completed",
        "Your item has been reunited! Transaction complete.",
        "/#completed"
    )
    create_notification(
        found_owner_row["user_id"], "completed",
        "Handover complete — thank you for returning the item!",
        "/#completed"
    )
    res = get_claim(claim_id, request, user)
    res["ok"] = True
    return res


# ─── Cancel claim ─────────────────────────────────────────────────────────────

@router.post("/{claim_id}/cancel")
def cancel_claim(claim_id: int, request: Request, user: dict = Depends(require_user)):
    with get_main_db() as conn:
        claim = _get_claim_or_404(claim_id, conn)
        _assert_participant(claim, user["id"], conn)
        if claim["status"] in ("completed", "cancelled"):
            raise HTTPException(status_code=409, detail="Claim is already finalized")

        conn.execute("UPDATE claims SET status = 'cancelled' WHERE id = ?", (claim_id,))
        conn.execute("UPDATE reports SET status = 'open' WHERE id IN (?,?)", (claim["lost_id"], claim["found_id"]))
        conn.commit()

        lost_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
        found_owner = conn.execute("SELECT user_id FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()

    for uid in {lost_owner["user_id"], found_owner["user_id"]} - {user["id"]}:
        create_notification(uid, "cancelled", "A claim was cancelled. Both items are open again.", "/#")

    return {"ok": True, "status": "cancelled"}


# ─── Get single claim details ─────────────────────────────────────────────────

@router.get("/{claim_id}")
def get_claim(claim_id: int, request: Request, user: dict = Depends(require_user)):
    with get_main_db() as conn:
        claim = _get_claim_or_404(claim_id, conn)
        _assert_participant(claim, user["id"], conn)
        lost_rep = conn.execute("SELECT * FROM reports WHERE id = ?", (claim["lost_id"],)).fetchone()
        found_rep = conn.execute("SELECT * FROM reports WHERE id = ?", (claim["found_id"],)).fetchone()

        meeting_zone = None
        if claim["meeting_zone_id"]:
            z = get_zone_by_id(claim["meeting_zone_id"])
            if z:
                meeting_zone = z["name"]

        res = dict(claim)
        res.pop("otp_hash", None)
        res["meeting_zone_name"] = meeting_zone
        res["lost_report"] = dict(lost_rep) if lost_rep else None
        res["found_report"] = dict(found_rep) if found_rep else None
        res["role"] = "claimant" if lost_rep and user["id"] == lost_rep["user_id"] else "finder"
        return res


# ─── Completed transactions ───────────────────────────────────────────────────

completed_router = APIRouter(prefix="/api/completed", tags=["completed"])

@completed_router.get("")
@router.get("/completed")
def completed_transactions(request: Request, type: str = "all", user: Optional[dict] = Depends(get_current_user)):
    with get_completed_db() as conn:
        if type == "lost" and user:
            rows = conn.execute(
                "SELECT * FROM transactions WHERE lost_user_id = ? ORDER BY completed_at DESC",
                (user["id"],),
            ).fetchall()
        elif type == "found" and user:
            rows = conn.execute(
                "SELECT * FROM transactions WHERE found_user_id = ? ORDER BY completed_at DESC",
                (user["id"],),
            ).fetchall()
        elif type == "mine" and user:
            rows = conn.execute(
                "SELECT * FROM transactions WHERE lost_user_id = ? OR found_user_id = ? ORDER BY completed_at DESC",
                (user["id"], user["id"]),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM transactions ORDER BY completed_at DESC LIMIT 100"
            ).fetchall()

    result = []
    for r in rows:
        d = dict(r)
        d["lost_snapshot"] = json.loads(d["lost_snapshot"])
        d["found_snapshot"] = json.loads(d["found_snapshot"])
        result.append(d)
    return result
