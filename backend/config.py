import os
from urllib.parse import quote_plus

POSTGRES_USER = os.getenv("POSTGRES_USER", "postgres")
POSTGRES_PASSWORD = os.getenv("POSTGRES_PASSWORD", "Postgres@123")
POSTGRES_HOST = os.getenv("POSTGRES_HOST", "localhost")
POSTGRES_PORT = os.getenv("POSTGRES_PORT", "5432")
POSTGRES_DB = os.getenv("POSTGRES_DB", "agricapital")

ENCODED_PASSWORD = quote_plus(POSTGRES_PASSWORD)

if os.getenv("USE_SQLITE") == "1":
    DATABASE_URL = "sqlite:///./agricapital.db"
else:
    DATABASE_URL = os.getenv(
        "DATABASE_URL",
        f"postgresql://{POSTGRES_USER}:{ENCODED_PASSWORD}@{POSTGRES_HOST}:{POSTGRES_PORT}/{POSTGRES_DB}",
    )

OTP_EXPIRY_MINUTES = int(os.getenv("OTP_EXPIRY_MINUTES", "10"))
PASSWORD_MIN_LENGTH = int(os.getenv("PASSWORD_MIN_LENGTH", "8"))
MAX_FAILED_LOGINS_BEFORE_FORGOT_SUGGESTION = int(
    os.getenv("MAX_FAILED_LOGINS_BEFORE_FORGOT_SUGGESTION", "3")
)
