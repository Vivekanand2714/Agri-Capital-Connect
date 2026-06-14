import os
from pathlib import Path

OUTPUT_FILE = "AgriCapital_Connect_Master_System_Dump_Final.txt"

def read_file_safe(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return f.read()
    except Exception as e:
        return f"[FILE READ ERROR: {e}]"

def build_dump():
    lines = []
    lines.append("="*80)
    lines.append("AGRICAPITAL_CONNECT_V1 :: FULL SYSTEM RAW EXPORT [MARCH_2026]")
    lines.append("TARGET: SYSTEM DIAGNOSTICS, ARCHITECTURE REVIEW, & SECURITY AUDIT")
    lines.append("="*80)
    lines.append("")

    lines.append("-" * 80)
    lines.append("0. SYSTEM TOPOLOGY & DOMAIN BOUNDARIES")
    lines.append("-" * 80)
    lines.append("""Core Purpose: Geographic matching of agricultural land with automated partial leasing state management and synchronous legal draft generation.

[IN-SCOPE BOUNDARIES]
- User Role Orchestration (Farmer, Landowner, Investor).
- Geographic Distance Ordering (Haversine formula on GeoJSON centroids).
- Concurrent partial lease state reduction (`lands.acreage` - SUM(`lease_applications.assigned_acreage`)).
- Synchronous PDF Legal Draft Generation (ReportLab).
- Unverified OCR Service Pipeline (stubbed).

[OUT-OF-SCOPE / EXPLICIT NON-GUARANTEES]
- Financial Ledger & Payment Gateways: No fiat transactions occur on-platform. `offered_price_per_year` is tracked purely as metadata for the legal PDF. No escrow.
- Identity Verification: The system verifies possession of a phone number/email via OTP. It does NOT verify real-world identity (KYC/Aadhar integration missing).
- Transactional Uploads: File system updates are NOT atomic with DB updates.
- Rate Limiting & Gateway Auth: No JWT verification middleware. Backend relies on client-provided `user_id`.
""")

    lines.append("-" * 80)
    lines.append("1. PERSISTENCE LAYER: RAW DDL & SCHEMA VULNERABILITIES")
    lines.append("-" * 80)
    lines.append("""-- RAW POSTGRESQL SCHEMA DUMP
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL, -- ALGO: PBKDF2_SHA256
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    phone_number VARCHAR(20),
    roles TEXT, 
    -- VULNERABILITY: Stored as CSV string ("farmer,investor") instead of ENUM array or junction table.
    -- Makes role-based SQL queries rely on `LIKE '%farmer%'` which breaks index scans.
    is_verified BOOLEAN DEFAULT FALSE,
    otp_code VARCHAR(6),
    otp_expires_at TIMESTAMP,
    failed_login_attempts INTEGER DEFAULT 0,
    last_failed_login_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    name VARCHAR(255),
    role VARCHAR(100) -- Legacy field, overlapping with `roles` TEXT.
);
CREATE UNIQUE INDEX ix_users_username ON users (username);
CREATE UNIQUE INDEX ix_users_email ON users (email);
CREATE INDEX ix_users_phone_number ON users (phone_number);

CREATE TABLE lands (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    location_name VARCHAR(500) NOT NULL,
    acreage DOUBLE PRECISION NOT NULL, 
    -- VULNERABILITY: Missing `CHECK (acreage > 0)`. Application layer validates this, but DB allows manual insertion of negative acreage.
    crop_type VARCHAR(100) NOT NULL,
    other_crop VARCHAR(255),
    polygon_geojson TEXT NOT NULL, 
    -- VULNERABILITY: PostGIS is omitted. Coordinates stored as raw JSON string. DB cannot enforce spatial integrity.
    document_path VARCHAR(1000) NOT NULL,
    verification_status VARCHAR(50) NOT NULL DEFAULT 'dummy_verified',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_lands_user_id ON lands (user_id);

CREATE TABLE lease_posts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    land_id INTEGER NOT NULL REFERENCES lands(id) ON DELETE CASCADE,
    yield_details VARCHAR(600) NOT NULL,
    crops_per_year INTEGER NOT NULL,
    requirement_details VARCHAR(600) NOT NULL,
    price_per_year DOUBLE PRECISION,
    assigned_acreage DOUBLE PRECISION DEFAULT 0.0,
    description VARCHAR(2000),
    status VARCHAR(50) NOT NULL DEFAULT 'open', 
    -- VULNERABILITY: Missing ENUM type. Valid states: 'open', 'partially_assigned', 'fully_assigned'.
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_lease_posts_status_updated_at ON lease_posts (status, updated_at);

CREATE TABLE lease_applications (
    id SERIAL PRIMARY KEY,
    lease_post_id INTEGER NOT NULL REFERENCES lease_posts(id) ON DELETE CASCADE,
    farmer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    applicant_name VARCHAR(200) NOT NULL,
    applicant_phone VARCHAR(20) NOT NULL,
    applicant_email VARCHAR(255) NOT NULL,
    message VARCHAR(2000) NOT NULL,
    offered_price_per_year DOUBLE PRECISION,
    assigned_acreage DOUBLE PRECISION,
    status VARCHAR(50) NOT NULL DEFAULT 'submitted', -- Valid states: 'submitted', 'accepted'
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ix_lease_applications_farmer_post ON lease_applications (farmer_user_id, lease_post_id);
""")

    lines.append("-" * 80)
    lines.append("2. APPLICATION STATE MACHINES & CONCURRENCY")
    lines.append("-" * 80)
    lines.append("""[Lease Allocation Matrix]
TRIGGER                 | PRE-STATE           | CONDITION               | POST-STATE
------------------------|---------------------|-------------------------|--------------------------
Create Post             | N/A                 | N/A                     | lease_post.status = 'open'
Accept Application      | 'open'              | assigned < land.acreage | lease_post.status = 'partially_assigned'
Accept Application      | 'open'              | assigned == land.acreage| lease_post.status = 'fully_assigned'
Accept Application      | 'partially_assigned'| assigned < land.acreage | lease_post.status = 'partially_assigned'
Accept Application      | 'partially_assigned'| assigned == land.acreage| lease_post.status = 'fully_assigned'

Critical System Boundary: Concurrency vulnerability observed in acreage assignment.
State Mutation Logic:
    remaining = land.acreage - post.assigned_acreage
    assigned = normalize_assigned_acreage(payload.assigned_acreage, remaining)
    post.assigned_acreage += assigned
    if remaining_acreage <= 0: post.status = 'fully_assigned'

Failure Mode (Race Condition): No row-level lock (`WITH FOR UPDATE`) on `LeasePost`. Concurrent POST requests for the same post_id will read stale `assigned_acreage`, resulting in `post.assigned_acreage` exceeding `land.acreage`. Application-level check is bypassed by dirty DB reads.
""")

    lines.append("-" * 80)
    lines.append("3. DATA MUTATION FAILURES & ORPHANED STATE")
    lines.append("-" * 80)
    lines.append("""[3.1] File System Desync
Action Sequence for Land Registration:
    1. `document_path = await store_document(verification_document)` -> WRITES TO DISK
    2. `db.add(land)` -> ADDS TO SESSION
    3. `db.commit()` -> ATTEMPTS DB WRITE
Failure: If Step 3 fails (e.g., DB constraint violation), FastAPI throws 500/422.
Orphan Event: Step 1 is not reversed. The PDF remains on the server disk forever. No CRON job exists to garbage collect unlinked UUID files in `/uploads/land_documents/`.

[3.2] Float Precision Drift
System heavily relies on: `remaining_acreage = float(land.acreage) - float(post.assigned_acreage)`
PostgreSQL `DOUBLE PRECISION` causes drift: `12.5 - 2.1 = 10.399999999999999`.
Hack applied in code:
    `if assigned_acreage > remaining_acreage + 1e-9:`
This bypasses false-positive over-assignment blocks but allows microscopic state drift in the DB over thousands of transactions.

[3.3] Indefinite 'Submitted' State
When `lease_post.status` reaches `fully_assigned`, all other `lease_applications` for that post remain in `status = 'submitted'`.
No cleanup routine transitions them to 'rejected' or 'expired'. They clutter the DB and user UI permanently.
""")

    lines.append("-" * 80)
    lines.append("4. SOURCE CODE DUMP: INTERNAL MECHANICS & LOGIC")
    lines.append("-" * 80)

    # Walk through backend source files to show raw implementation
    backend_dir = Path("agriCapital_Connect/backend/api")
    if backend_dir.exists():
        for py_file in backend_dir.glob("*.py"):
            if py_file.name == "__init__.py": continue
            lines.append(f"--- FILE: {py_file} ---")
            lines.append(read_file_safe(py_file))
            lines.append("\n" + "="*80 + "\n")
            
    # Include services
    svc_dir = Path("agriCapital_Connect/backend/services")
    if svc_dir.exists():
        for py_file in svc_dir.glob("*.py"):
            if py_file.name == "__init__.py": continue
            lines.append(f"--- FILE: {py_file} ---")
            lines.append(read_file_safe(py_file))
            lines.append("\n" + "="*80 + "\n")
            
    # Include Models
    models_dir = Path("agriCapital_Connect/backend/models")
    if models_dir.exists():
        for py_file in models_dir.glob("*.py"):
            if py_file.name == "__init__.py": continue
            lines.append(f"--- FILE: {py_file} ---")
            lines.append(read_file_safe(py_file))
            lines.append("\n" + "="*80 + "\n")

    lines.append("-" * 80)
    lines.append("5. CLIENT-SIDE SESSION MANAGEMENT & VULNERABILITIES")
    lines.append("-" * 80)
    session_file = Path("agriCapital_Connect/frontend/lib/session.ts")
    if session_file.exists():
        lines.append(f"--- FILE: {session_file} ---")
        lines.append(read_file_safe(session_file))
    
    lines.append("""
[VULNERABILITY REPORT: CLIENT SESSION]
Storage Vector: `window.localStorage.setItem('agricapital_auth_user', JSON.stringify(user))`
Payload Example:
    {"id": 14, "username": "farm_pro", "roles": ["farmer"], "is_verified": true}
Execution Vulnerability:
1. Client-side routing depends entirely on `roles` array.
2. `hasRole(user, "landowner")` checks localStorage.
3. User manually edits LocalStorage -> `roles: ["farmer", "landowner"]`.
4. Client UI unlocks Landowner dashboard.
Mitigation Fallback: Backend `ensure_landowner_user()` queries DB on every HTTP call, throwing 403 Forbidden. The client UI breaks (renders empty cards) but DB integrity holds.
""")

    lines.append("-" * 80)
    lines.append("6. HARD LIMITS & SERVICE CONSTRAINTS")
    lines.append("-" * 80)
    lines.append("""[6.1] ReportLab PDF Generator Pipeline
Endpoint: GET `/user/{user_id}/current-leases/{application_id}/agreement`
Memory Profile: Generates PDF bytes directly into RAM via `io.BytesIO()`. Peak memory spikes observed if 100 concurrent users request PDFs.
Constraint Failure:
    `pdf.drawString(left_margin, y, line[:160])`
    System forces a hard truncation at 160 characters per line. If a user enters a 200-character `applicant_name`, the legal draft drops the last 40 characters silently. No text wrapping engine implemented.

[6.2] OCR Text Extraction Pipeline (STUB)
Module: `backend/services/ocr_service.py`
Status: Disconnected from main API router. 
Constraint: Synchronous blocking call. When wired, will drastically reduce API throughput unless pushed to background worker (e.g., Celery).

[6.3] Haversine Implementation
Radius hardcoded to 6371.0 km.
Centroid calculation assumes flat plane for small polygons: `sum(lat)/len`, `sum(lng)/len`. Valid for small agricultural lands, but warps significantly on large polygons spanning degrees.
""")

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
        
    print(f"Dump written to {OUTPUT_FILE}")

if __name__ == "__main__":
    build_dump()
