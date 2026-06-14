import os
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from database.connection import engine
from database.base import Base
import models.user
import models.land
import models.lease_post
import models.lease_application
import models.finance
import models.land_post
import models.land_inquiry
from api.auth import router as auth_router
from api.lands import router as lands_router
from api.lease_posts import router as lease_posts_router
from api.lease_applications import router as lease_applications_router
from api.finance import router as finance_router
from api.land_posts import router as land_posts_router
from api.land_inquiries import router as land_inquiries_router

app = FastAPI()

Base.metadata.create_all(bind=engine)


def ensure_user_schema():
    statements = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS name VARCHAR(255)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS password VARCHAR(255)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(100)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(50)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name VARCHAR(100)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name VARCHAR(100)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS roles TEXT",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_code VARCHAR(6)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMP",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER DEFAULT 0",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_failed_login_at TIMESTAMP",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
    ]

    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))
        connection.execute(
            text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)")
        )
        connection.execute(
            text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email)")
        )
        connection.execute(
            text("CREATE INDEX IF NOT EXISTS ix_users_phone_number ON users (phone_number)")
        )


ensure_user_schema()


def ensure_lease_schema():
    if "sqlite" in str(engine.url):
        return
    statements = [
        "ALTER TABLE lease_posts ADD COLUMN IF NOT EXISTS price_per_year DOUBLE PRECISION",
        "ALTER TABLE lease_posts ADD COLUMN IF NOT EXISTS assigned_acreage DOUBLE PRECISION DEFAULT 0",
        "ALTER TABLE lease_applications ADD COLUMN IF NOT EXISTS assigned_acreage DOUBLE PRECISION",
        "ALTER TABLE lease_applications ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP",
    ]

    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_lease_posts_status_updated_at "
                "ON lease_posts (status, updated_at)"
            )
        )
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_lease_applications_farmer_post "
                "ON lease_applications (farmer_user_id, lease_post_id)"
            )
        )


ensure_lease_schema()


def ensure_finance_schema():
    statements = [
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS proof_path VARCHAR(1000)",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS total_expenses DOUBLE PRECISION DEFAULT 0",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS total_revenue DOUBLE PRECISION DEFAULT 0",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS net_profit DOUBLE PRECISION DEFAULT 0",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS landowner_share DOUBLE PRECISION DEFAULT 0",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS farmer_share DOUBLE PRECISION DEFAULT 0",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'proposed'",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS settlement_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
        "ALTER TABLE settlements ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
    ]

    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))


ensure_finance_schema()


def get_allowed_origins() -> list[str]:
    defaults = ["http://localhost:3000", "http://127.0.0.1:3000"]
    raw = os.getenv("CORS_ALLOW_ORIGINS", "")
    if not raw.strip():
        return defaults

    configured = [origin.strip() for origin in raw.split(",") if origin.strip()]
    merged: list[str] = []
    for origin in [*defaults, *configured]:
        if origin not in merged:
            merged.append(origin)
    return merged


app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(lands_router)
app.include_router(lease_posts_router)
app.include_router(lease_applications_router)
app.include_router(finance_router)
app.include_router(land_posts_router)
app.include_router(land_inquiries_router)


@app.get("/")
def root():
    return {"message": "Backend running"}
