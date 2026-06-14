# AgriCapital Connect

A full-stack agricultural lease management platform that connects **landowners**, **farmers**, and **investors** on a single system. Landowners list and lease their land parcels, farmers browse and apply for leases, and investors track financial settlements and profit-sharing — all with map-based visualization, document OCR, and a complete lease lifecycle from application to settlement.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [User Roles](#user-roles)
- [Features by Role](#features-by-role)
  - [Landowner Features](#landowner-features)
  - [Farmer Features](#farmer-features)
  - [Investor Features](#investor-features)
  - [Shared Features](#shared-features)
- [System Modules](#system-modules)
- [Project Structure](#project-structure)
- [Quick Start with Docker](#quick-start-with-docker)
- [Manual Setup](#manual-setup)
- [Environment Variables](#environment-variables)
- [API Overview](#api-overview)
- [Running Tests](#running-tests)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS |
| Maps | Leaflet + React-Leaflet |
| Backend | FastAPI (Python 3.11) |
| ORM | SQLAlchemy |
| Database | PostgreSQL 15 |
| OCR | Tesseract OCR (via pytesseract) |
| PDF Generation | ReportLab |
| Auth | Passlib (PBKDF2-SHA256) + OTP-based verification |
| Containerization | Docker, Docker Compose |

---

## User Roles

The platform supports three roles. A user can hold multiple roles simultaneously (e.g., a landowner is also auto-enrolled as an investor).

| Role | Who They Are |
|---|---|
| **Landowner** | Owns agricultural land parcels. Lists land, creates lease offers, manages applications, tracks finances. |
| **Farmer** | Looks for land to farm. Browses lease listings, applies for leases, records crop expenses and yields. |
| **Investor** | Tracks investments, browses land-for-sale listings, monitors profit-sharing and ROI. Any user who registers as a farmer or landowner is automatically an investor too. |

---

## Features by Role

### Landowner Features

#### Land Management (My Lands)
- Add a land parcel with location name, acreage, crop type (19 crop categories supported), and a GeoJSON polygon drawn on the map
- Upload a verification document for each parcel (supports any file type)
- Edit land details with password confirmation for security
- Delete a land parcel with password confirmation
- View whether each land has an active lease or an open lease post

#### Lease Post Management
- Create a lease post for any owned land parcel with:
  - Yield details and estimated crops per year (1–12)
  - Requirement / consideration terms
  - Optional asking price per year
  - Optional description
- Edit or update an existing lease post
- View all lease posts with counts of submitted and accepted applications
- Close or manage the lifecycle of lease posts (open → partially assigned → closed)

#### Application Review
- View all farmer applications received for each lease post
- See applicant name, phone, email, message, and offered price
- Accept an application and assign a specific acreage to that farmer
- When a portion of land is leased out, the post transitions to `partially_assigned` so more applications can still come in for the remaining acreage

#### Current Leases Management
- View all active leases (accepted applications) across all land parcels
- See farmer contact details, assigned acreage, accepted date, and lease terms
- Download a legally formatted **Indian Agricultural Lease Agreement PDF** for any active lease
  - PDF includes both parties' details, land details, assigned acreage, commercial terms, legal clauses compliant with Indian law, and signature blocks

#### Finance & Billing — Landowner Side
- View all expenses and yield records submitted by farmers on active leases
- Verify or reject farmer-submitted bills (expenses and yield sale bills)
- View settlement proposals raised by farmers
- Approve or reject settlement proposals
- Bill verification statuses: `pending_verification` → `system_verified` (OCR) → `landowner_verified` or `rejected`

#### Land Sale Listings
- List any owned land parcel for sale with a price and description
- View all your own land sale listings with inquiry counts
- Update or delete a sale listing

#### Land Sale Inquiries
- View all inquiries received on land sale listings
- See buyer name, phone, email, message, and offered price

---

### Farmer Features

#### Lease Feed (Browse & Discover)
- Browse all open lease posts from all landowners
- Each listing shows: land location, acreage, crop type, yield details, crops per year, asking price, remaining acreage, and landowner contact info
- **Map view** — all listings plotted on an interactive Leaflet map with polygon boundaries
- Filter listings by location (text search)
- Sort listings by:
  - Most recent
  - Acreage (low to high / high to low)
  - Price (low to high / high to low)
  - Distance from current location (uses Haversine formula)
- See **historical ROI** of the land and the landowner before applying
- Listings already applied to are marked — no duplicate applications

#### Lease Applications
- Apply for any open or partially assigned lease post
- Application form includes: name, phone, email, a message to the landowner, and an optional counter-offer price
- One application per farmer per lease post (duplicate prevention enforced)

#### My Leaseholds (Active Leases)
- View all currently active leases (accepted applications)
- See assigned acreage, yield details, crops per year, requirement terms, landowner contact details
- View land polygon on map
- See historical ROI for the land and landowner

#### Finance & Billing — Farmer Side
- Record **expenses** for an active lease:
  - Category, amount, description
  - Mandatory bill upload (image or PDF)
  - Bill is auto-verified using OCR (Tesseract) against the declared amount
- Record **yield sales** for an active lease:
  - Crop name, quantity, unit, total revenue
  - Mandatory sale bill upload with OCR verification
- Propose a **settlement** for a lease:
  - Total amount paid, optional landowner profit share percentage
  - Optional proof of payment upload with OCR verification
  - System auto-calculates: total expenses, total revenue, net profit, landowner share, farmer share

---

### Investor Features

#### Land-for-Sale Feed
- Browse all open land sale listings from landowners
- Each listing shows: location, acreage, crop type, asking price, owner name, and historical ROI
- **Map view** — land polygons plotted on an interactive Leaflet map
- Filter by location, sort by acreage / price / distance
- Own listings are excluded from the feed

#### Land Inquiries
- Submit an inquiry on any land sale listing
- Inquiry includes: name, phone, email, message, and optional offered price
- Cannot inquire on own listings

#### ROI & Finance Tracking
- View historical ROI scores for any land or landowner
- ROI is calculated from verified expenses and revenue across past leases
- Finance history per lease: expenses, yield records, and settlements

---

### Shared Features

#### Authentication
- Register with username, first name, last name, phone number, email, password, and role selection
- **OTP-based email verification** — account is not activated until OTP is confirmed (OTP valid for 10 minutes)
- Login using email or phone number + password
- Failed login tracking — after 3 failed attempts, system suggests using Forgot Password
- **Forgot Password** — request OTP via email or phone, verify OTP, then reset password
- Passwords hashed with PBKDF2-SHA256 (passlib)
- Legacy plain-text passwords auto-migrated to hashed on next login

#### Profile Management
- Update username, first name, last name, and phone number
- Username and phone number uniqueness enforced on update

---

## System Modules

| Module | Description |
|---|---|
| `auth` | Registration, OTP verification, login, forgot password, profile update |
| `lands` | Land parcel CRUD, polygon GeoJSON validation, document upload |
| `lease_posts` | Lease post CRUD, feed with sorting/filtering, application review, lease agreement PDF generation |
| `lease_applications` | Farmer application submission, landowner review, acreage assignment |
| `finance` | Expense recording, yield recording, settlement proposals, bill OCR verification, ROI calculation |
| `land_posts` | Land sale listing CRUD, investor feed |
| `land_inquiries` | Buyer inquiries on land sale listings |

---

## Project Structure

```
Agri-Capital-Connect/
├── backend/
│   ├── api/
│   │   ├── auth.py               # Registration, OTP, login, forgot password
│   │   ├── lands.py              # Land parcel management
│   │   ├── lease_posts.py        # Lease post management, feed, PDF generation
│   │   ├── lease_applications.py # Lease application submission and review
│   │   ├── finance.py            # Expenses, yields, settlements, ROI
│   │   ├── land_posts.py         # Land sale listings
│   │   └── land_inquiries.py     # Land sale inquiries
│   ├── models/
│   │   ├── user.py
│   │   ├── land.py
│   │   ├── lease_post.py
│   │   ├── lease_application.py
│   │   ├── finance.py            # Expense, Yield, Settlement models
│   │   ├── land_post.py
│   │   └── land_inquiry.py
│   ├── database/
│   │   ├── connection.py
│   │   └── base.py
│   ├── services/
│   │   └── ocr_service.py        # Tesseract OCR bill verification
│   ├── tests/
│   │   └── test_lease_application_feature.py
│   ├── main.py                   # App entry point, CORS, schema migrations
│   ├── config.py
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── app/
│   │   ├── page.tsx              # Landing page
│   │   ├── login/                # Login page
│   │   ├── register/             # Registration page
│   │   ├── forgot-password/      # Forgot password page
│   │   ├── profile/              # Profile management
│   │   │   └── land-actions/     # Land add/edit actions
│   │   ├── owner/
│   │   │   └── land-details/     # Land detail view for landowner
│   │   └── dashboard/
│   │       ├── farmer/
│   │       │   └── leaseholds/   # Active leaseholds for farmer
│   │       ├── investor/
│   │       │   └── feed/         # Land-for-sale feed for investor
│   │       └── landowner/
│   │           ├── my-lands/     # Landowner's land parcels
│   │           ├── lease-posts/  # Landowner's lease listings
│   │           ├── leases/       # Current active leases
│   │           ├── finances/     # Finance and billing
│   │           └── inquiries/    # Land sale inquiries received
│   ├── components/
│   │   ├── MapComponent.tsx          # General Leaflet map
│   │   ├── RoleDashboard.tsx         # Role-based dashboard switcher
│   │   ├── SiteShell.tsx             # App shell / layout
│   │   ├── lands/LandPolygonMap.tsx  # Polygon drawing map for land parcels
│   │   └── lease/LeaseFeedMap.tsx    # Map for lease feed listings
│   ├── lib/
│   │   ├── auth.ts               # Auth utilities
│   │   └── session.ts            # Session management
│   ├── Dockerfile
│   └── package.json
├── docs/
│   └── architecture/             # Architecture diagrams (MD, PNG, SVG, DrawIO)
├── SRS/                          # Software Requirements Specification documents
├── archive/
│   ├── diagrams/                 # ER diagram, UML, SCRUM, sequence diagrams
│   ├── planning/                 # Jira sprint planning CSVs
│   └── scrum-materials/          # All scrum meeting notes (Sprint 1 & 2)
├── presentations/                # Project presentation slides (v0.1 → v2)
├── docker-compose.yml
├── start_local.bat
└── README.md
```

---

## Quick Start with Docker

The easiest way — Docker handles the database, backend, and frontend automatically.

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running

### Steps

**1. Clone the repository:**
```bash
git clone https://github.com/Vivekanand2714/Agri-Capital-Connect.git
cd Agri-Capital-Connect
```

**2. Set up environment variables:**
```bash
# Windows
copy backend\.env.example backend\.env

# Mac/Linux
cp backend/.env.example backend/.env
```
Open `backend/.env` and set a `POSTGRES_PASSWORD` of your choice.

**3. Start all services:**
```bash
docker compose up --build
```

**4. Access the app:**
- Frontend: [http://localhost:3000](http://localhost:3000)
- Backend API docs (Swagger): [http://localhost:8000/docs](http://localhost:8000/docs)
- Database: `localhost:5432`

**5. Stop:**
```bash
docker compose down
```

---

## Manual Setup

### Prerequisites
- Python 3.11+
- Node.js 20+
- PostgreSQL 15+
- Tesseract OCR — [installation guide](https://github.com/tesseract-ocr/tesseract#installing-tesseract)

### 1. Database

```sql
CREATE DATABASE agricapital;
```

### 2. Backend

```bash
cd backend

# Copy and configure environment
copy .env.example .env        # Windows
# cp .env.example .env        # Mac/Linux
# Edit .env with your PostgreSQL credentials

# Create virtual environment
python -m venv venv
venv\Scripts\activate         # Windows
# source venv/bin/activate    # Mac/Linux

# Install dependencies
pip install -r requirements.txt

# Start server
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

- API: [http://localhost:8000](http://localhost:8000)
- Swagger docs: [http://localhost:8000/docs](http://localhost:8000/docs)

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

- App: [http://localhost:3000](http://localhost:3000)

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env`:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password_here
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=agricapital

OTP_EXPIRY_MINUTES=10
PASSWORD_MIN_LENGTH=8
MAX_FAILED_LOGINS_BEFORE_FORGOT_SUGGESTION=3
CORS_ALLOW_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

---

## API Overview

| Prefix | Description |
|---|---|
| `POST /auth/register/request-otp` | Register and generate OTP |
| `POST /auth/register/verify-otp` | Verify OTP to activate account |
| `POST /auth/login` | Login with email/phone + password |
| `POST /auth/forgot-password/request-otp` | Request password reset OTP |
| `POST /auth/forgot-password/reset` | Reset password with OTP |
| `PUT /auth/profile` | Update profile details |
| `GET/POST /lands/` | List and create land parcels |
| `PUT/DELETE /lands/{id}` | Update or delete a land parcel |
| `GET/POST /lease-posts/` | List and create lease posts |
| `GET /lease-posts/feed` | Farmer lease discovery feed |
| `GET /lease-posts/farmer/{id}/leaseholds` | Farmer's active leaseholds |
| `GET /lease-posts/user/{id}/current-leases` | Landowner's active leases |
| `GET /lease-posts/user/{id}/current-leases/{app_id}/agreement` | Download lease agreement PDF |
| `POST /lease-applications/` | Submit a lease application |
| `GET /lease-applications/landowner/{id}` | Applications received by landowner |
| `POST /finance/expenses` | Record a farming expense with bill |
| `POST /finance/yields` | Record a crop yield sale with bill |
| `POST /finance/lease/{id}/settle` | Propose a lease settlement |
| `GET /finance/lease/{id}/roi` | Get ROI data for a lease |
| `POST /finance/verify/expense/{id}` | Landowner verifies an expense |
| `POST /finance/verify/yield/{id}` | Landowner verifies a yield record |
| `POST /finance/verify/settlement/{id}` | Landowner verifies a settlement |
| `GET/POST /land-posts/` | Land sale listings |
| `GET /land-posts/feed` | Investor land-for-sale feed |
| `POST /land-inquiries/` | Submit inquiry on a land sale listing |
| `GET /land-inquiries/landowner/{id}` | Inquiries received by landowner |

Full interactive API docs available at `/docs` (Swagger UI) when the backend is running.

---

## Running Tests

```bash
cd backend
pytest
```
