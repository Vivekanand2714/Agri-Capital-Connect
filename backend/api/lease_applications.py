from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database.connection import SessionLocal
from models.land import Land
from models.lease_application import LeaseApplication
from models.lease_post import LeasePost
from models.user import User

router = APIRouter(prefix="/lease-applications", tags=["lease-applications"])


class LeaseApplicationCreateRequest(BaseModel):
    farmer_user_id: int
    lease_post_id: int
    applicant_name: str
    applicant_phone: str
    applicant_email: str
    message: str
    offered_price_per_year: float | None = None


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


def normalize_email(value: str) -> str:
    cleaned = value.strip().lower()
    if "@" not in cleaned or "." not in cleaned:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid email address.",
        )
    return cleaned


def normalize_phone(value: str) -> str:
    cleaned = value.strip().replace(" ", "").replace("-", "")
    if cleaned.startswith("+"):
        digits = cleaned[1:]
        normalized = f"+{digits}"
    else:
        digits = cleaned
        normalized = digits

    if not digits.isdigit() or len(digits) < 8 or len(digits) > 15:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid phone number.",
        )
    return normalized


def normalize_offered_price(value: float | None) -> float | None:
    if value is None:
        return None
    if value <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Offered price per year must be greater than 0.",
        )
    return float(value)


def ensure_farmer_user(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified users can apply for leases.",
        )

    roles = [role.strip() for role in (user.roles or "").split(",") if role.strip()]
    if "farmer" not in roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only farmer users can apply for leases.",
        )
    return user


def serialize_application(application: LeaseApplication) -> dict:
    return {
        "id": application.id,
        "lease_post_id": application.lease_post_id,
        "farmer_user_id": application.farmer_user_id,
        "applicant_name": application.applicant_name,
        "applicant_phone": application.applicant_phone,
        "applicant_email": application.applicant_email,
        "message": application.message,
        "offered_price_per_year": application.offered_price_per_year,
        "assigned_acreage": application.assigned_acreage,
        "status": application.status,
        "reviewed_at": application.reviewed_at.isoformat() if application.reviewed_at else None,
        "created_at": application.created_at.isoformat() if application.created_at else None,
        "updated_at": application.updated_at.isoformat() if application.updated_at else None,
    }


@router.post("/")
def create_lease_application(payload: LeaseApplicationCreateRequest, db: Session = Depends(get_db)):
    ensure_farmer_user(db, payload.farmer_user_id)
    row = (
        db.query(LeasePost, Land)
        .join(Land, Land.id == LeasePost.land_id)
        .filter(LeasePost.id == payload.lease_post_id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lease post not found.")
    post, land = row

    if post.status not in {"open", "partially_assigned"}:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="This lease post is not open for applications.",
        )
    remaining_acreage = float(land.acreage) - float(post.assigned_acreage or 0.0)
    if remaining_acreage <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No acreage remaining for this lease post.",
        )

    existing = (
        db.query(LeaseApplication)
        .filter(
            LeaseApplication.lease_post_id == payload.lease_post_id,
            LeaseApplication.farmer_user_id == payload.farmer_user_id,
        )
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already applied for this lease post.",
        )

    application = LeaseApplication(
        lease_post_id=payload.lease_post_id,
        farmer_user_id=payload.farmer_user_id,
        applicant_name=normalize_text("Applicant name", payload.applicant_name, 2, 200),
        applicant_phone=normalize_phone(payload.applicant_phone),
        applicant_email=normalize_email(payload.applicant_email),
        message=normalize_text("Message", payload.message, 5, 2000),
        offered_price_per_year=normalize_offered_price(payload.offered_price_per_year),
        assigned_acreage=None,
        status="submitted",
        reviewed_at=None,
        updated_at=datetime.utcnow(),
    )
    db.add(application)
    db.commit()
    db.refresh(application)

    return {
        "message": "Application submitted successfully.",
        "application": serialize_application(application),
    }


@router.get("/{application_id}")
def get_lease_application(application_id: int, db: Session = Depends(get_db)):
    application = db.query(LeaseApplication).filter(LeaseApplication.id == application_id).first()
    if not application:
        raise HTTPException(status_code=404, detail="Lease application not found.")
    
    post = db.query(LeasePost).filter(LeasePost.id == application.lease_post_id).first()
    land = db.query(Land).filter(Land.id == post.land_id).first()
    farmer = db.query(User).filter(User.id == application.farmer_user_id).first()
    owner = db.query(User).filter(User.id == post.user_id).first()

    return {
        "application": serialize_application(application),
        "post": {
            "id": post.id,
            "yield_details": post.yield_details,
            "crops_per_year": post.crops_per_year,
            "requirement_details": post.requirement_details,
            "price_per_year": post.price_per_year,
            "description": post.description,
            "status": post.status
        },
        "land": {
            "id": land.id,
            "location_name": land.location_name,
            "acreage": land.acreage,
            "crop_type": land.crop_type
        },
        "farmer": {
            "id": farmer.id,
            "name": f"{farmer.first_name} {farmer.last_name}",
            "email": farmer.email,
            "phone": farmer.phone_number
        },
        "owner": {
            "id": owner.id,
            "name": f"{owner.first_name} {owner.last_name}",
            "email": owner.email,
            "phone": owner.phone_number
        }
    }

@router.get("/landowner/{user_id}")
def get_received_applications(user_id: int, db: Session = Depends(get_db)):
    posts = db.query(LeasePost).filter(LeasePost.user_id == user_id).all()
    post_ids = [p.id for p in posts]
    
    if not post_ids:
        return {"applications": []}

    applications = db.query(LeaseApplication, LeasePost, Land).join(
        LeasePost, LeasePost.id == LeaseApplication.lease_post_id
    ).join(
        Land, Land.id == LeasePost.land_id
    ).filter(LeaseApplication.lease_post_id.in_(post_ids)).order_by(LeaseApplication.created_at.desc()).all()

    results = []
    for app, post, land in applications:
        results.append({
            "id": app.id,
            "land_location": land.location_name,
            "applicant_name": app.applicant_name,
            "applicant_phone": app.applicant_phone,
            "applicant_email": app.applicant_email,
            "message": app.message,
            "offered_price_per_year": app.offered_price_per_year,
            "status": app.status,
            "created_at": app.created_at.isoformat()
        })
    
    return {"applications": results}

@router.get("/post/{post_id}")
def get_post_applications(post_id: int, user_id: int, db: Session = Depends(get_db)):
    post = db.query(LeasePost).filter(LeasePost.id == post_id, LeasePost.user_id == user_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Lease post not found.")
    
    land = db.query(Land).filter(Land.id == post.land_id).first()
    
    applications = db.query(LeaseApplication).filter(LeaseApplication.lease_post_id == post_id).order_by(LeaseApplication.created_at.desc()).all()
    
    return {
        "post": {
            "id": post.id,
            "land_location": land.location_name,
            "acreage": land.acreage,
            "price_per_year": post.price_per_year
        },
        "applications": [serialize_application(app) for app in applications]
    }
