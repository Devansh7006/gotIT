# gotIT* — GLA University Lost & Found System

<div align="center">

![gotIT Header Banner](docs/screenshots/hero_overview.png)

[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688.svg?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-18.3+-61DAFB.svg?style=flat-square&logo=react&logoColor=black)](https://reactjs.org)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB.svg?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20Mode-003B57.svg?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![License](https://img.shields.io/badge/License-MIT-amber.svg?style=flat-square)](LICENSE)
[![Zero-Photo Architecture](https://img.shields.io/badge/Privacy-Zero%20Photos%20Guaranteed-283618.svg?style=flat-square)](#-privacy--zero-photo-architecture)

**A production-grade, campus-only Lost and Found application engineered for GLA University, Mathura.**  
*Mindly Olive & Warm Cream aesthetic (`#283618` / `#F7F4EE`) · Skeuomorphic physical animations · TF-IDF algorithmic matching · 6-stage cryptographic OTP verification.*

</div>

---

## 🌟 Visual Showcase

### 1. Interactive Campus Satellite Telemetry Map
Real-time geospatial tracking across 32 registered GLA University campus zones with Esri World Satellite imagery and hotspot telemetry.

![GLA Campus Satellite Map](docs/screenshots/campus_satellite_map.png)

---

### 2. Physical Hanging Kraft Luggage Tags
Every property record is suspended from a brass wall tack via realistic multi-tone twisted jute twine loops with 4-phase pendulum physics sway and spring hover deflection.

![Hanging Luggage Tags](docs/screenshots/hanging_luggage_tags.png)

---

### 3. Thermal Receipt Printer Simulation
Filing a lost property report triggers an authentic commercial thermal receipt dispenser simulation (`GLA* THERMAL-PRINT MK-IV`) with stepped mechanical extrusion, Web Audio motor synthesis, sawtooth tear, SVG barcode, and red cursive signature.

| Mechanical Extrusion & Receipt Output | Verified Reunited Handover Audit Ledger |
| :---: | :---: |
| ![Thermal Receipt Printer](docs/screenshots/thermal_receipt_printer.png) | ![Reunited Rubber Stamp](docs/screenshots/reunited_rubber_stamp.png) |
| *Vintage denim store receipt simulation with barcode & cutter snap* | *3D wooden stamp tool slam & permanent diagonal rubber ink seal* |

---

## 🔒 Privacy & Zero-Photo Architecture

Unlike generic platforms that expose photos of student possessions (ID cards, wallets, notebooks, keys), **gotIT enforces a strict zero-photo architecture**:
- **Zero Photo Upload Fields**: No file pickers, canvas camera captures, or image inputs exist across frontend or backend schemas.
- **NLP Attribute Parsing**: Item categories, brand names, color shade clusters, and identifying physical marks are parsed using `rapidfuzz` and structured lexical lookups.
- **Anti-Phishing Verification Question**: Found items mandate a secret security question (e.g. *"What sticker is on the back?"*) answered only by the true claimant before chat or meeting coordination opens.

---

## 🧠 Multi-Factor Algorithmic Matching (0–100 Pts)

Matching runs automatically whenever a report is saved, evaluating candidates across 6 independent dimensions:

```
┌─────────────────────────────────────────────────────────────┐
│ Category Normalization (30 Pts) · Rapidfuzz Dictionary      │
├─────────────────────────────────────────────────────────────┤
│ Description Cosine Similarity (25 Pts) · Scikit-Learn TF-IDF│
├─────────────────────────────────────────────────────────────┤
│ Color Family Clustering (15 Pts) · 12 Curated Shade Clusters│
├─────────────────────────────────────────────────────────────┤
│ Campus Zone Proximity (15 Pts) · Geodesic & Neighbor Bounds │
├─────────────────────────────────────────────────────────────┤
│ Timeline Consistency (10 Pts) · 24h / 3d / 7d Decay Windows │
├─────────────────────────────────────────────────────────────┤
│ Brand & Unique Marks (5 Pts) · Normalized Fuzzy Recognition │
└─────────────────────────────────────────────────────────────┘
```

- **Strong Match ($\ge 60$)**: Triggers immediate in-app notification to the claimant.
- **Likely Match ($35 - 59$)**: Highlighted with amber badge and detailed algorithmic reasoning.
- **Possible Match ($< 35$)**: Preserved for manual campus search review.

---

## 🤝 6-Stage Handover & OTP Verification Protocol

```
[Lost Match Found]
       │
       ▼
[1. Start Claim] ────► [2. Security Question] ────► [3. Finder Decision]
                             (Answered by Claimant)       (Approve / Reject)
                                                                │ Approved
                                                                ▼
[6. Handover Verified] ◄─── [5. Issue OTP] ◄─── [4. Safe Campus Meeting]
(Written to completed.db)    (6-digit expiring token)   (Zone selection + Chat)
```

1. **Anti-Phishing Barrier**: Claimant answers the finder's secret security prompt.
2. **Finder Decision**: Finder verifies the response and approves handover coordination.
3. **Campus Meeting Spot**: A safe public GLA campus zone is selected (e.g., *Central Library*, *Main Canteen*).
4. **Direct Coordination Chat**: Ephemeral real-time messaging opens between finder and claimant.
5. **Cryptographic OTP**: A secure 6-digit OTP is issued with a 10-minute expiry window and 3-attempt limit.
6. **Verification & Ledger Commit**: Finder inputs OTP in person. Upon verification:
   - Report status transitions to `reunited`.
   - Immutable JSON snapshots are committed to `completed.db`.
   - 3D wooden stamp slams down with acoustic thud, ink shockwave, and confetti.

---

## 🏗️ System Architecture

```
                  ┌────────────────────────────────────────┐
                  │          gotIT* Web Client             │
                  │  Vite React 18 SPA + Vanilla Fallback  │
                  └───────────────────┬────────────────────┘
                                      │ HTTP / REST & Cookies
                                      ▼
                  ┌────────────────────────────────────────┐
                  │            FastAPI Backend             │
                  │       (routers, CORS, Auth, Pings)     │
                  └─────────┬────────────────────┬─────────┘
                            │                    │
            ┌───────────────▼──────┐      ┌──────▼────────────────┐
            │    NLP Normaliser    │      │ Multi-Factor Matcher  │
            │  (rapidfuzz / rules) │      │ (scikit-learn TF-IDF) │
            └───────────────┬──────┘      └──────┬────────────────┘
                            │                    │
                  ┌─────────▼────────────────────▼─────────┐
                  │       Dual SQLite Database Layer       │
                  │   PRAGMA WAL Mode & Busy Timeout 5000  │
                  ├───────────────────┬────────────────────┤
                  │   lostfound.db    │   completed.db     │
                  │  (Active Records) │ (Handover Ledger)  │
                  └───────────────────┴────────────────────┘
```

---

## 🚀 Quickstart

### Option 1: Double-Click Launcher (Windows)
Double-click **`start_app.bat`** in the repository root. It automatically checks Python, verifies dependencies, starts the FastAPI production server, and opens your default browser at `http://127.0.0.1:8000/`.

### Option 2: Linux / macOS Launcher
```bash
chmod +x start_app.sh
./start_app.sh
```

### Option 3: Manual Terminal Setup
```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Seed database (loads 32 zones, 150 seed reports, 375 matches)
python seed.py

# 3. Launch server
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Open **`http://127.0.0.1:8000`** in your browser.

- **Classic Standalone View**: `http://127.0.0.1:8000/classic`
- **Interactive OpenAPI Docs**: `http://127.0.0.1:8000/docs`
- **Demo Credentials**: Username `devansh` | PIN `1234`

---

## 🧪 Automated Test Suite

Run the full pytest test suite:
```bash
pytest tests/ -v
```

```
============================= test session starts =============================
collected 25 items

tests\test_auth_api.py .....                                             [ 20%]
tests\test_claims.py ...                                                 [ 32%]
tests\test_db_init.py ..                                                 [ 40%]
tests\test_gate.py ...                                                   [ 52%]
tests\test_matching.py ....                                              [ 68%]
tests\test_normaliser.py ......                                          [ 92%]
tests\test_otp.py ..                                                     [100%]

======================= 25 passed in 8.41s ====================================
```
*Tests execute in isolated transactional environments via `tests/conftest.py`, ensuring zero mutation of production databases.*

---

## 📄 License

Distributed under the MIT License. Built with pride for **GLA University, Mathura**.
