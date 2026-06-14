@echo off
echo ========================================================
echo Starting AgriCapital Connect Locally (SQLite fallback)
echo ========================================================

set USE_SQLITE=1

:: Start Backend
cd backend
echo Setting up Python Backend...
if not exist "venv" (
    echo Creating virtual environment...
    python -m venv venv
)
call venv\Scripts\activate.bat
echo Installing backend dependencies...
pip install -r requirements.txt
echo Starting Backend Server in new window...
start "AgriCapital Backend" cmd /k "title AgriCapital Backend & call venv\Scripts\activate.bat & set USE_SQLITE=1 & uvicorn main:app --reload"

cd ..

:: Start Frontend
cd frontend
echo Setting up Node Frontend...
echo Installing frontend dependencies...
call npm install
echo Starting Frontend Server in new window...
start "AgriCapital Frontend" cmd /k "title AgriCapital Frontend & npm run dev"

cd ..
echo ========================================================
echo Setup Complete!
echo Backend API will be available at: http://localhost:8000
echo Frontend will be available at: http://localhost:3000
echo ========================================================
pause