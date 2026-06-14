from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database.connection import SessionLocal
from models.land_inquiry import LandInquiry
from models.land_post import LandPost
from models.land import Land
from models.user import User

router = APIRouter(prefix="/land-inquiries", tags=["land-inquiries"])

class InquiryCreate(BaseModel):
    user_id: int
    land_post_id: int
    applicant_name: str
    applicant_phone: str
    applicant_email: str
    message: str
    offered_price: float | None = None

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

@router.post("/")
def create_inquiry(payload: InquiryCreate, db: Session = Depends(get_db)):
    post = db.query(LandPost).filter(LandPost.id == payload.land_post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Land sale listing not found.")
    
    if post.user_id == payload.user_id:
        raise HTTPException(status_code=400, detail="You cannot inquire about your own listing.")

    inquiry = LandInquiry(
        user_id=payload.user_id,
        land_post_id=payload.land_post_id,
        applicant_name=payload.applicant_name,
        applicant_phone=payload.applicant_phone,
        applicant_email=payload.applicant_email,
        message=payload.message,
        offered_price=payload.offered_price
    )
    db.add(inquiry)
    db.commit()
    db.refresh(inquiry)
    return {"message": "Inquiry submitted successfully.", "inquiry_id": inquiry.id}

@router.get("/landowner/{user_id}")
def get_received_inquiries(user_id: int, db: Session = Depends(get_db)):
    # Find all posts by this landowner
    posts = db.query(LandPost).filter(LandPost.user_id == user_id).all()
    post_ids = [p.id for p in posts]
    
    if not post_ids:
        return {"inquiries": []}

    inquiries = db.query(LandInquiry, LandPost, Land).join(
        LandPost, LandPost.id == LandInquiry.land_post_id
    ).join(
        Land, Land.id == LandPost.land_id
    ).filter(LandInquiry.land_post_id.in_(post_ids)).order_by(LandInquiry.created_at.desc()).all()

    results = []
    for inquiry, post, land in inquiries:
        results.append({
            "id": inquiry.id,
            "land_location": land.location_name,
            "applicant_name": inquiry.applicant_name,
            "applicant_phone": inquiry.applicant_phone,
            "applicant_email": inquiry.applicant_email,
            "message": inquiry.message,
            "offered_price": inquiry.offered_price,
            "status": inquiry.status,
            "created_at": inquiry.created_at.isoformat()
        })
    
    return {"inquiries": results}

@router.get("/post/{post_id}")
def get_post_inquiries(post_id: int, user_id: int, db: Session = Depends(get_db)):
    post = db.query(LandPost).filter(LandPost.id == post_id, LandPost.user_id == user_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Land sale listing not found.")
    
    land = db.query(Land).filter(Land.id == post.land_id).first()
    
    inquiries = db.query(LandInquiry).filter(LandInquiry.land_post_id == post_id).order_by(LandInquiry.created_at.desc()).all()
    
    return {
        "post": {
            "id": post.id,
            "land_location": land.location_name,
            "acreage": land.acreage,
            "price": post.price
        },
        "inquiries": inquiries
    }
