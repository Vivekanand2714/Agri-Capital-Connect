# AgriCapital Connect

A role-based agricultural lease management platform connecting landowners, farmers, and investors. Features include land listing, lease applications, profit-sharing settlements, map-based visualization, OTP authentication, and document OCR — fully containerized with Docker.

## Tech Stack

- **Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS, Leaflet Maps
- **Backend:** FastAPI (Python), SQLAlchemy
- **Database:** PostgreSQL 15
- **Infrastructure:** Docker, Docker Compose

---

## Quick Start (Docker — Recommended)

The easiest way to run the full stack locally. Docker handles everything.

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running

### Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Vivekanand2714/Agri-Capital-Connect.git
   cd Agri-Capital-Connect
   ```

2. **Set up environment variables:**
   ```bash
   cp backend/.env.example backend/.env
   ```
   Open `backend/.env` and set a password for `POSTGRES_PASSWORD` (or leave the default for local dev).

3. **Build and start all services:**
   ```bash
   docker compose up --build
   ```
   This starts the database, backend, and frontend automatically.

4. **Access the app:**
   - Frontend: [http://localhost:3000](http://localhost:3000)
   - Backend API docs: [http://localhost:8000/docs](http://localhost:8000/docs)
   - Database: `localhost:5432`

5. **Stop the app:**
   ```bash
   docker compose down
   ```

---

## Manual Setup (Without Docker)

### Prerequisites
- Python 3.11+
- Node.js 20+
- PostgreSQL 15+
- Tesseract OCR ([install guide](https://github.com/tesseract-ocr/tesseract))

### 1. Database

1. Install and start PostgreSQL.
2. Create a database:
   ```sql
   CREATE DATABASE agricapital;
   ```

### 2. Backend

```bash
cd backend

# Copy and configure environment variables
cp .env.example .env
# Edit .env with your PostgreSQL credentials

# Create and activate virtual environment
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # Mac/Linux

# Install dependencies
pip install -r requirements.txt

# Start the server
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Backend runs at [http://localhost:8000](http://localhost:8000)  
API docs at [http://localhost:8000/docs](http://localhost:8000/docs)

### 3. Frontend

```bash
cd frontend

# Install dependencies
npm install

# Start the dev server
npm run dev
```

Frontend runs at [http://localhost:3000](http://localhost:3000)

---

## Project Structure

```
Agri-Capital-Connect/
├── backend/                  # FastAPI backend
│   ├── api/                  # Route handlers (auth, lands, leases, finance)
│   ├── models/               # SQLAlchemy ORM models
│   ├── database/             # DB connection and base
│   ├── services/             # OCR service
│   ├── tests/                # Pytest test suite
│   ├── main.py               # App entry point
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .env.example          # Environment variable template
├── frontend/                 # Next.js frontend
│   ├── app/                  # Pages (dashboard, login, register, profile)
│   ├── components/           # Reusable UI components + maps
│   ├── lib/                  # Auth and session utilities
│   ├── Dockerfile
│   └── package.json
├── docs/                     # Architecture diagrams and SRS
├── SRS/                      # Software Requirements Specification documents
├── archive/                  # Planning docs, scrum meetings, diagrams
├── presentations/            # Project presentation slides
├── docker-compose.yml        # Orchestrates all 3 services
└── README.md
```

---

## Roles

| Role | Capabilities |
|------|-------------|
| **Landowner** | List land parcels, post lease offers, review applications, track finances |
| **Farmer** | Browse lease listings, apply for leases, manage active leaseholds |
| **Investor** | View investment feed, track profit-sharing and settlements |

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in your values:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=agricapital

OTP_EXPIRY_MINUTES=10
PASSWORD_MIN_LENGTH=8
MAX_FAILED_LOGINS_BEFORE_FORGOT_SUGGESTION=3
CORS_ALLOW_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

---

## Running Tests

```bash
cd backend
pytest
```
