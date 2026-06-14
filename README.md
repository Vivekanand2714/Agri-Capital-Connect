# AgriCapital Connect

This project is a full-stack application with a Next.js frontend, FastAPI backend, and PostgreSQL database.

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed on your machine.

## How to Install and Run Everything

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Vallurikeerthiram/agricapital-connect.git
   cd agricapital-connect
   ```

2. **Run with Docker (Recommended):**
   This will automatically set up the database, backend, and frontend.
   ```bash
   docker compose up --build
   ```
   - Frontend: [http://localhost:3000](http://localhost:3000)
   - Backend API: [http://localhost:8000](http://localhost:8000)
   - Database: Running on port 5432

3. **Database Setup:**
   If the database is empty, you can initialize it with the `schema.sql` file (if provided) or by running migrations.

## Manual Setup (Alternative)

### Backend
1. Create a virtual environment: `python -m venv venv`
2. Activate it: `venv\Scripts\activate` (Windows) or `source venv/bin/activate` (Mac/Linux)
3. Install dependencies: `pip install -r requirements.txt`
4. Run: `uvicorn main:app --reload`

### Frontend
1. Install dependencies: `npm install`
2. Run: `npm run dev`

### Database
1. Install PostgreSQL.
2. Create a database named `agricapital`.
3. Update `.env` with your credentials.
