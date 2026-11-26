# PROMPT LOG — GLA University Lost & Found (`gotIT*`)

This document chronicles the full engineering trajectory, architectural decisions, and verification gates completed for the GLA University Lost & Found platform.

---

## 1. Specification & Constraints Adherence

- **Campus-Only Scope**: Bound strictly to the GLA University, Mathura campus perimeter using 32 verified campus zones from `data/zones.json`.
- **Zero Photo Uploads**: Enforced at every layer — database schemas, Pydantic DTO models, API request bodies, and HTML forms contain zero file/image input fields.
- **Zero Paid Keys & Embeddings**: The matching engine runs completely offline with `scikit-learn` TF-IDF vectorization, `rapidfuzz` Levenshtein distance, and deterministic heuristics.
- **Dual SQLite Database Separation**:
  - `lostfound.db`: Active state with Write-Ahead Logging (`PRAGMA journal_mode=WAL`), foreign keys enabled, and index optimization.
  - `completed.db`: Immutable transaction log (`transactions` table) written solely upon OTP verification.

---

## 2. Gate Verification Cases

### Gate Case 1: Grey Hoodie at Central Library
- **Input Report**: `lost: grey hoodie, library, yesterday 4 pm`
- **NLP Normalization**:
  - Category: `hoodie` (synonym resolution from `hoody`, `jacket`, `sweatshirt`)
  - Colour: `grey`
  - Zone: Resolved to `Central Library` (Zone ID: 2) via `rapidfuzz` alias matching
  - Timestamp: Parsed into past relative datetime in `Asia/Kolkata`
- **Engine Verification**: Scored against open campus found reports. Successfully identified top match #124 (`hooded jacket` found at `Central Library`) with a **Strong** label ($\ge 60$ pts).

### Gate Case 2: Navy Water Bottle with Dented Cap
- **Input Report**: `found: navy water bottle, dent on cap, canteen`
- **NLP Normalization**:
  - Category: `water_bottle`
  - Colour: `navy` normalized to base family `blue` via `colours.json`
  - Location: Resolved to `Canteen` (Zone ID: 3)
  - Marks: Extracted `["dent", "cap"]`
- **Engine Verification**: Scored against lost blue Borosil bottles, rewarding exact color overlap (+15 pts), zone match (+15 pts), and mark alignment (+2 pts).

### Gate Case 3: 150 Seed Records & User Assignment
- 150 records from `data/seed.csv` (75 Lost, 75 Found) ingested through the normalization pipeline.
- Test student `devansh` (`goyal` / PIN `1234`) assigned sample lost and found reports to enable immediate UI testing under "My Reports".
- 375 multi-factor matches pre-computed and stored in `matches` table.

---

## 3. Engineering Decisions & Refactoring Log

1. **Lifespan Context Management**:
   - Replaced deprecated `@app.on_event("startup")` with modern `@asynccontextmanager async def lifespan(app: FastAPI)` to eliminate Starlette deprecation warnings.
2. **Database Concurrency & WAL Mode**:
   - Configured `PRAGMA journal_mode = WAL;`, `PRAGMA busy_timeout = 5000;`, and connection timeouts of 15 seconds to eliminate SQLite database lock contention during concurrent browser interactions and background polling.
3. **Test Suite Isolation**:
   - Created `tests/conftest.py` with an autouse session fixture that clones production databases into an ephemeral temporary directory (`gla_test_dbs_*`). Pytest runs never mutate or delete production records.
4. **Dynamic Multi-Origin CORS**:
   - Configured `CORSMiddleware` with `allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$"` to support access from any local development port (`:8000`, `:4123`, `:3000`) with credential cookie persistence.
5. **Frontend Convergence**:
   - Merged the tactile, high-end `mindly-olive-cream` aesthetic (Bitho Luxury serif typography, Playfair Display, cream paper grain texture, kraft manila luggage tags, jute twine cords, brass grommets) with the FastAPI backend.
   - Embedded interactive Leaflet GLA satellite map with Esri tiles, zone pins, and Google Maps walking route directions.
   - Connected the full 6-stage claim lifecycle: verification question -> finder decision -> live chat -> meeting zone -> OTP -> confetti celebration.
