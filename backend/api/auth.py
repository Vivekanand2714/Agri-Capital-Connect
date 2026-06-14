from datetime import datetime, timedelta
import re
import secrets
from fastapi import APIRouter, Depends, HTTPException, status
from passlib.context import CryptContext
from pydantic import BaseModel
from sqlalchemy.orm import Session

from config import (
    MAX_FAILED_LOGINS_BEFORE_FORGOT_SUGGESTION,
    OTP_EXPIRY_MINUTES,
    PASSWORD_MIN_LENGTH,
)
from database.connection import SessionLocal
from models.user import User

router = APIRouter(prefix="/auth", tags=["auth"])

pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_REGEX = re.compile(r"^[0-9+\-\s]{8,20}$")
OTP_REGEX = re.compile(r"^\d{6}$")

ROLE_ALIASES = {
    "farmer": "farmer",
    "landowner": "landowner",
    "land owner": "landowner",
    "investor": "investor",
    # Backward-compatible aliases mapped to investor.
    "regular user": "investor",
    "regular_user": "investor",
    "land buyer": "investor",
    "landbuyer": "investor",
    "buyer": "investor",
}


class RegisterOtpRequest(BaseModel):
    username: str
    first_name: str
    last_name: str
    phone_number: str
    email: str
    password: str
    roles: list[str]


class VerifyOtpRequest(BaseModel):
    email: str
    otp: str


class LoginRequest(BaseModel):
    identifier: str
    password: str


class ForgotPasswordOtpRequest(BaseModel):
    identifier: str


class ForgotPasswordResetRequest(BaseModel):
    identifier: str
    otp: str
    new_password: str


class ProfileUpdateRequest(BaseModel):
    user_id: int
    username: str
    first_name: str
    last_name: str
    phone_number: str


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def normalize_text(field_name: str, value: str, min_len: int, max_len: int) -> str:
    cleaned = value.strip()
    if len(cleaned) < min_len or len(cleaned) > max_len:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{field_name} must be between {min_len} and {max_len} characters.",
        )
    return cleaned


def normalize_email(email: str) -> str:
    cleaned = email.strip().lower()
    if not EMAIL_REGEX.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid email address.",
        )
    return cleaned


def normalize_phone(phone_number: str) -> str:
    raw = phone_number.strip()
    if not PHONE_REGEX.match(raw):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Phone number can only contain digits, spaces, '+' and '-'.",
        )

    condensed = raw.replace(" ", "").replace("-", "")
    if condensed.count("+") > 1 or ("+" in condensed and not condensed.startswith("+")):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid phone number.",
        )

    if condensed.startswith("+"):
        digits = condensed[1:]
        normalized = f"+{digits}"
    else:
        digits = condensed
        normalized = digits

    if not digits.isdigit() or len(digits) < 8 or len(digits) > 15:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid phone number.",
        )

    return normalized


def normalize_password(password: str) -> str:
    if len(password) < PASSWORD_MIN_LENGTH:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Password must be at least {PASSWORD_MIN_LENGTH} characters.",
        )
    if len(password) > 128:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must be at most 128 characters.",
        )
    return password


def normalize_roles(raw_roles: list[str]) -> list[str]:
    if not raw_roles:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Select at least one role.",
        )

    normalized_roles: list[str] = []
    for role in raw_roles:
        cleaned = " ".join(role.strip().lower().replace("-", " ").replace("_", " ").split())
        normalized = ROLE_ALIASES.get(cleaned)
        if normalized is None:
            allowed_roles = ", ".join(sorted(set(ROLE_ALIASES.values())))
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Invalid role '{role}'. Allowed roles: {allowed_roles}.",
            )
        if normalized not in normalized_roles:
            normalized_roles.append(normalized)
    return normalized_roles


def apply_registration_role_rules(roles: list[str]) -> list[str]:
    has_operational_role = "farmer" in roles or "landowner" in roles
    if has_operational_role and "investor" not in roles:
        roles.append("investor")
    return roles


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "phone_number": user.phone_number,
        "email": user.email,
        "roles": user.roles.split(","),
        "is_verified": user.is_verified,
    }


def generate_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, stored_password: str | None) -> tuple[bool, bool]:
    if not stored_password:
        return False, False

    try:
        return pwd_context.verify(plain_password, stored_password), False
    except (TypeError, ValueError):
        return secrets.compare_digest(plain_password, stored_password), True


def raise_account_exists(matched_by: list[str]):
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail={
            "error_code": "ACCOUNT_EXISTS",
            "matched_by": matched_by,
            "message": (
                "You already have an account. Log in using email/phone "
                "or use Forgot Password."
            ),
        },
    )


def raise_account_not_found():
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={
            "error_code": "ACCOUNT_NOT_FOUND",
            "message": "No account found with this email/phone number.",
            "push_to": "register",
        },
    )


def parse_identifier(identifier: str) -> tuple[str, str]:
    cleaned = identifier.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Email or phone number is required.",
        )

    lower_cleaned = cleaned.lower()
    if "@" in cleaned:
        return "email", normalize_email(lower_cleaned)

    if PHONE_REGEX.match(cleaned):
        return "phone_number", normalize_phone(cleaned)

    if EMAIL_REGEX.match(lower_cleaned):
        return "email", normalize_email(lower_cleaned)

    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="Enter a valid email or phone number.",
    )


def find_user_by_identifier(db: Session, identifier: str) -> tuple[User | None, str, str]:
    field_name, normalized_value = parse_identifier(identifier)
    if field_name == "email":
        user = db.query(User).filter(User.email == normalized_value).first()
    else:
        user = db.query(User).filter(User.phone_number == normalized_value).first()
    return user, field_name, normalized_value


@router.post("/register/request-otp")
def request_registration_otp(payload: RegisterOtpRequest, db: Session = Depends(get_db)):
    username = normalize_text("Username", payload.username, 3, 50)
    first_name = normalize_text("First name", payload.first_name, 1, 100)
    last_name = normalize_text("Last name", payload.last_name, 1, 100)
    phone_number = normalize_phone(payload.phone_number)
    email = normalize_email(payload.email)
    password = normalize_password(payload.password)
    roles = apply_registration_role_rules(normalize_roles(payload.roles))

    existing_with_username = db.query(User).filter(User.username == username).first()
    existing_with_email = db.query(User).filter(User.email == email).first()
    existing_with_phone = db.query(User).filter(User.phone_number == phone_number).first()

    matched_by: list[str] = []
    if existing_with_email and existing_with_email.is_verified:
        matched_by.append("email")
    if existing_with_phone and existing_with_phone.is_verified:
        matched_by.append("phone_number")
    if matched_by:
        raise_account_exists(matched_by)

    candidate_ids = {
        user.id for user in [existing_with_email, existing_with_phone] if user is not None
    }
    if len(candidate_ids) > 1:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Email and phone number belong to different accounts. "
                "Use login/forgot password instead."
            ),
        )

    existing_user = existing_with_email or existing_with_phone
    if existing_with_username and (
        existing_user is None or existing_with_username.id != existing_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username is already in use.",
        )

    otp_code = generate_otp()
    otp_expires_at = datetime.utcnow() + timedelta(minutes=OTP_EXPIRY_MINUTES)

    user = existing_user or User(email=email)
    user.username = username
    user.first_name = first_name
    user.last_name = last_name
    user.phone_number = phone_number
    user.email = email
    user.roles = ",".join(roles)
    user.name = f"{first_name} {last_name}".strip()
    user.password = hash_password(password)
    user.role = roles[0]
    user.is_verified = False
    user.otp_code = otp_code
    user.otp_expires_at = otp_expires_at
    user.failed_login_attempts = 0
    user.last_failed_login_at = None

    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "message": "OTP generated. Verify your account to complete registration.",
        "email": user.email,
        "expires_in_minutes": OTP_EXPIRY_MINUTES,
        "otp": otp_code,
        "user": serialize_user(user),
    }


@router.post("/register/verify-otp")
def verify_registration_otp(payload: VerifyOtpRequest, db: Session = Depends(get_db)):
    email = normalize_email(payload.email)
    otp = payload.otp.strip()

    if not OTP_REGEX.match(otp):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="OTP should be exactly 6 digits.",
        )

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise_account_not_found()

    if user.is_verified:
        return {"message": "Account is already verified.", "user": serialize_user(user)}

    if not user.otp_code or user.otp_expires_at is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Request a new OTP.",
        )

    if datetime.utcnow() > user.otp_expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Request a new OTP.",
        )

    if otp != user.otp_code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OTP.",
        )

    user.is_verified = True
    user.otp_code = None
    user.otp_expires_at = None
    db.commit()
    db.refresh(user)

    return {"message": "Account verified successfully.", "user": serialize_user(user)}


@router.post("/login")
def login_with_password(payload: LoginRequest, db: Session = Depends(get_db)):
    password = normalize_text("Password", payload.password, 1, 128)
    user, _, _ = find_user_by_identifier(db, payload.identifier)

    if not user:
        raise_account_not_found()

    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error_code": "ACCOUNT_NOT_VERIFIED",
                "message": "Account is not verified. Complete OTP verification first.",
            },
        )

    is_valid, used_plain_legacy_password = verify_password(password, user.password)
    if not is_valid:
        user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
        user.last_failed_login_at = datetime.utcnow()
        db.commit()

        suggest_forgot_password = (
            user.failed_login_attempts >= MAX_FAILED_LOGINS_BEFORE_FORGOT_SUGGESTION
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "error_code": "INVALID_PASSWORD",
                "message": "Wrong password.",
                "failed_attempts": user.failed_login_attempts,
                "suggest_forgot_password": suggest_forgot_password,
            },
        )

    if used_plain_legacy_password:
        user.password = hash_password(password)

    user.failed_login_attempts = 0
    user.last_failed_login_at = None
    db.commit()
    db.refresh(user)

    return {"message": "Login successful.", "user": serialize_user(user)}


@router.post("/forgot-password/request-otp")
def request_forgot_password_otp(payload: ForgotPasswordOtpRequest, db: Session = Depends(get_db)):
    user, field_name, normalized_identifier = find_user_by_identifier(db, payload.identifier)
    if not user:
        raise_account_not_found()

    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error_code": "ACCOUNT_NOT_VERIFIED",
                "message": "Account is not verified. Complete registration OTP first.",
            },
        )

    user.otp_code = generate_otp()
    user.otp_expires_at = datetime.utcnow() + timedelta(minutes=OTP_EXPIRY_MINUTES)
    db.commit()
    db.refresh(user)

    return {
        "message": "OTP generated for password reset.",
        "identifier_type": field_name,
        "identifier": normalized_identifier,
        "expires_in_minutes": OTP_EXPIRY_MINUTES,
        "otp": user.otp_code,
    }


@router.post("/forgot-password/reset")
def reset_password(payload: ForgotPasswordResetRequest, db: Session = Depends(get_db)):
    otp = payload.otp.strip()
    new_password = normalize_password(payload.new_password)
    user, _, _ = find_user_by_identifier(db, payload.identifier)

    if not user:
        raise_account_not_found()

    if not OTP_REGEX.match(otp):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="OTP should be exactly 6 digits.",
        )

    if not user.otp_code or user.otp_expires_at is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Request a new OTP.",
        )

    if datetime.utcnow() > user.otp_expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Request a new OTP.",
        )

    if otp != user.otp_code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OTP.",
        )

    user.password = hash_password(new_password)
    user.otp_code = None
    user.otp_expires_at = None
    user.failed_login_attempts = 0
    user.last_failed_login_at = None
    db.commit()
    db.refresh(user)

    return {"message": "Password changed successfully. Please login."}


@router.put("/profile")
def update_profile(payload: ProfileUpdateRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == payload.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    username = normalize_text("Username", payload.username, 3, 50)
    first_name = normalize_text("First name", payload.first_name, 1, 100)
    last_name = normalize_text("Last name", payload.last_name, 1, 100)
    phone_number = normalize_phone(payload.phone_number)

    existing_with_username = (
        db.query(User)
        .filter(User.username == username, User.id != user.id)
        .first()
    )
    if existing_with_username is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username is already in use.",
        )

    existing_with_phone = (
        db.query(User)
        .filter(User.phone_number == phone_number, User.id != user.id)
        .first()
    )
    if existing_with_phone is not None and existing_with_phone.is_verified:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Phone number is already linked to another account.",
        )

    user.username = username
    user.first_name = first_name
    user.last_name = last_name
    user.phone_number = phone_number
    user.name = f"{first_name} {last_name}".strip()

    db.commit()
    db.refresh(user)

    return {"message": "Profile updated successfully.", "user": serialize_user(user)}
