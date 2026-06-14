import json
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database.connection import SessionLocal
from models.land import Land
from models.land_post import LandPost
from models.user import User
from api.finance import get_land_historical_roi, get_farmer_historical_roi
from api.lease_posts import (
    compute_polygon_center,
    haversine_km,
    parse_polygon_points,
)

router = APIRouter(prefix="/land-posts", tags=["land-posts"])

class LandPostCreate(BaseModel):
    user_id: int
    land_id: int
    price: float
    description: str | None = None

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

@router.post("/")
def create_land_post(
    payload: LandPostCreate,
    db: Session = Depends(get_db)
):
    # Verify ownership
    land = db.query(Land).filter(Land.id == payload.land_id, Land.user_id == payload.user_id).first()
    if not land:
        raise HTTPException(status_code=403, detail="You can only sell your own land.")
    
    post = LandPost(
        user_id=payload.user_id,
        land_id=payload.land_id,
        price=payload.price,
        description=payload.description,
        status="open"
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return {"message": "Land sale listing created.", "post_id": post.id}

@router.put("/{post_id}")
def update_land_post(
    post_id: int,
    payload: LandPostCreate,
    db: Session = Depends(get_db)
):
    post = db.query(LandPost).filter(LandPost.id == post_id, LandPost.user_id == payload.user_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Listing not found.")

    post.price = payload.price
    post.description = payload.description
    post.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(post)
    return {"message": "Listing updated successfully.", "post_id": post.id}

@router.get("/feed")
def get_land_feed(
    user_id: int = Query(...),
    search_location: str = Query(None),
    sort_by: str = Query("recent"),
    reference_lat: float = Query(None),
    reference_lng: float = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(LandPost, Land, User).join(Land, Land.id == LandPost.land_id).join(User, User.id == LandPost.user_id).filter(LandPost.status == "open")
    
    # Exclude own listings
    query = query.filter(LandPost.user_id != user_id)
    
    if search_location:
        query = query.filter(Land.location_name.ilike(f"%{search_location}%"))
        
    rows = query.all()
    posts = []
    for post, land, owner in rows:
        points = parse_polygon_points(land.polygon_geojson or "")
        center = compute_polygon_center(points)
        
        distance_km = None
        if center and reference_lat is not None and reference_lng is not None:
            distance_km = round(haversine_km(reference_lat, reference_lng, center[0], center[1]), 2)
            
        posts.append({
            "id": post.id,
            "land_id": land.id,
            "location_name": land.location_name,
            "acreage": land.acreage,
            "crop_type": land.crop_type,
            "polygon_geojson": land.polygon_geojson,
            "center_lat": center[0] if center else None,
            "center_lng": center[1] if center else None,
            "price": post.price,
            "description": post.description,
            "owner_name": f"{owner.first_name} {owner.last_name}",
            "distance_km": distance_km,
            "land_historical_roi": get_land_historical_roi(land.id, db),
            "owner_historical_roi": get_farmer_historical_roi(owner.id, db)
        })
    
    # Sorting logic
    if sort_by == "acres_asc":
        posts.sort(key=lambda x: x["acreage"])
    elif sort_by == "acres_desc":
        posts.sort(key=lambda x: x["acreage"], reverse=True)
    elif sort_by == "price_asc":
        posts.sort(key=lambda x: x["price"])
    elif sort_by == "price_desc":
        posts.sort(key=lambda x: x["price"], reverse=True)
    elif sort_by == "distance" and reference_lat is not None:
        posts.sort(key=lambda x: x["distance_km"] if x["distance_km"] is not None else float('inf'))
        
    return {"posts": posts}

@router.get("/user/{user_id}")
def get_my_land_posts(user_id: int, db: Session = Depends(get_db)):
    rows = db.query(LandPost, Land).join(Land, Land.id == LandPost.land_id).filter(LandPost.user_id == user_id).order_by(LandPost.created_at.desc()).all()
    
    from models.land_inquiry import LandInquiry
    
    results = []
    for post, land in rows:
        inquiry_count = db.query(LandInquiry).filter(LandInquiry.land_post_id == post.id).count()
        results.append({
            "id": post.id,
            "land_id": land.id,
            "location_name": land.location_name,
            "acreage": land.acreage,
            "crop_type": land.crop_type,
            "price": post.price,
            "description": post.description,
            "status": post.status,
            "inquiry_count": inquiry_count,
            "created_at": post.created_at.isoformat()
        })
    return {"posts": results}

@router.delete("/{post_id}")
def delete_land_post(post_id: int, user_id: int, db: Session = Depends(get_db)):
    post = db.query(LandPost).filter(LandPost.id == post_id, LandPost.user_id == user_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Listing not found.")
    db.delete(post)
    db.commit()
    return {"message": "Listing deleted successfully."}
