from datetime import datetime
from io import BytesIO
import json
import math
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database.connection import SessionLocal
from models.land import Land
from models.lease_application import LeaseApplication
from models.lease_post import LeasePost
from models.user import User
from api.finance import get_land_historical_roi, get_farmer_historical_roi

router = APIRouter(prefix="/lease-posts", tags=["lease-posts"])

ALLOWED_FEED_SORTS = {
    "recent",
    "acres_asc",
    "acres_desc",
    "price_asc",
    "price_desc",
    "distance",
}


class LeasePostCreateRequest(BaseModel):
    user_id: int
    land_id: int
    yield_details: str
    crops_per_year: int
    requirement_details: str
    price_per_year: float | None = None
    description: str | None = None


class LeasePostUpdateRequest(BaseModel):
    user_id: int
    land_id: int
    yield_details: str
    crops_per_year: int
    requirement_details: str
    price_per_year: float | None = None
    description: str | None = None


class LeaseApplicationAcceptRequest(BaseModel):
    user_id: int
    assigned_acreage: float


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


def normalize_optional_text(value: str | None, max_len: int) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > max_len:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Description must be at most {max_len} characters.",
        )
    return cleaned


def normalize_crops_per_year(crops_per_year: int) -> int:
    if crops_per_year < 1 or crops_per_year > 12:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Crops per year must be between 1 and 12.",
        )
    return crops_per_year


def normalize_price_per_year(price_per_year: float | None) -> float | None:
    if price_per_year is None:
        return None
    if price_per_year <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Price per year must be greater than 0.",
        )
    return float(price_per_year)


def normalize_assigned_acreage(assigned_acreage: float, remaining_acreage: float) -> float:
    if assigned_acreage <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Assigned acreage must be greater than 0.",
        )
    if assigned_acreage > remaining_acreage + 1e-9:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Assigned acreage cannot exceed remaining acreage ({remaining_acreage}).",
        )
    return float(assigned_acreage)


def ensure_landowner_user(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified users can post land for lease.",
        )

    roles = [role.strip() for role in (user.roles or "").split(",") if role.strip()]
    if "landowner" not in roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only landowner users can access lease posts.",
        )
    return user


def ensure_farmer_user(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified users can access lease feed.",
        )

    roles = [role.strip() for role in (user.roles or "").split(",") if role.strip()]
    if "farmer" not in roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only farmer users can access lease feed.",
        )
    return user


def ensure_owned_land(db: Session, user_id: int, land_id: int) -> Land:
    land = db.query(Land).filter(Land.id == land_id).first()
    if not land:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Land not found.")
    if land.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only use your own land.",
        )
    return land


def ensure_owned_lease_post(db: Session, user_id: int, post_id: int) -> LeasePost:
    post = db.query(LeasePost).filter(LeasePost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lease post not found.")
    if post.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only access your own lease posts.",
        )
    return post


def parse_polygon_points(polygon_geojson: str) -> list[tuple[float, float]]:
    try:
        payload = json.loads(polygon_geojson)
    except json.JSONDecodeError:
        return []

    coordinates = payload.get("coordinates")
    if not isinstance(coordinates, list) or len(coordinates) == 0:
        return []
    ring = coordinates[0]
    if not isinstance(ring, list):
        return []

    points: list[tuple[float, float]] = []
    for point in ring:
        if (
            not isinstance(point, list)
            or len(point) != 2
            or not isinstance(point[0], (int, float))
            or not isinstance(point[1], (int, float))
        ):
            continue
        lng = float(point[0])
        lat = float(point[1])
        points.append((lat, lng))

    if len(points) >= 2 and points[0] == points[-1]:
        points.pop()
    return points


def compute_polygon_center(points: list[tuple[float, float]]) -> tuple[float, float] | None:
    if not points:
        return None
    lat_total = sum(point[0] for point in points)
    lng_total = sum(point[1] for point in points)
    return lat_total / len(points), lng_total / len(points)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    lat1_rad = math.radians(lat1)
    lng1_rad = math.radians(lng1)
    lat2_rad = math.radians(lat2)
    lng2_rad = math.radians(lng2)

    dlat = lat2_rad - lat1_rad
    dlng = lng2_rad - lng1_rad
    angle = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(dlng / 2) ** 2
    )
    # Clamp angle between 0.0 and 1.0 to prevent domain errors with sqrt/atan2 due to floating point precision
    angle = max(0.0, min(1.0, angle))
    arc = 2 * math.atan2(math.sqrt(angle), math.sqrt(1.0 - angle))
    return radius * arc


def safe_assigned_acreage(post: LeasePost) -> float:
    assigned = float(post.assigned_acreage or 0.0)
    if assigned < 0:
        return 0.0
    return assigned


def remaining_acreage(post: LeasePost, land: Land) -> float:
    remaining = float(land.acreage) - safe_assigned_acreage(post)
    if remaining < 0:
        return 0.0
    return round(remaining, 4)


def serialize_lease_post(post: LeasePost, land: Land) -> dict:
    assigned = round(safe_assigned_acreage(post), 4)
    remaining = remaining_acreage(post, land)
    return {
        "id": post.id,
        "user_id": post.user_id,
        "land_id": post.land_id,
        "land_location_name": land.location_name,
        "land_acreage": land.acreage,
        "land_crop_type": land.crop_type,
        "yield_details": post.yield_details,
        "crops_per_year": post.crops_per_year,
        "requirement_details": post.requirement_details,
        "price_per_year": post.price_per_year,
        "assigned_acreage": assigned,
        "remaining_acreage": remaining,
        "description": post.description,
        "status": post.status,
        "created_at": post.created_at.isoformat() if post.created_at else None,
        "updated_at": post.updated_at.isoformat() if post.updated_at else None,
    }


def serialize_application(application: LeaseApplication, farmer: User) -> dict:
    return {
        "id": application.id,
        "lease_post_id": application.lease_post_id,
        "farmer_user_id": application.farmer_user_id,
        "farmer_name": f"{farmer.first_name} {farmer.last_name}".strip(),
        "farmer_phone": farmer.phone_number,
        "farmer_email": farmer.email,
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


def format_datetime(value: datetime | None) -> str:
    if value is None:
        return "N/A"
    return value.strftime("%d %B %Y %H:%M UTC")


def build_legal_agreement_lines(
    *,
    application: LeaseApplication,
    post: LeasePost,
    land: Land,
    landowner: User,
    farmer: User,
) -> list[str]:
    accepted_on = format_datetime(application.reviewed_at)
    generated_on = format_datetime(datetime.utcnow())
    assigned_acreage = application.assigned_acreage or 0.0

    return [
        "AGRICULTURAL LAND LEASE AGREEMENT",
        "(Indian Legal Draft - AgriCapital Connect Verified)",
        "",
        f"This Agreement is made on {accepted_on} between the parties below.",
        "",
        "1. PARTIES",
        f"1.1 Lessor (Landowner): {landowner.first_name} {landowner.last_name}",
        f"    Contact: {landowner.phone_number} | {landowner.email}",
        f"1.2 Lessee (Farmer): {farmer.first_name} {farmer.last_name}",
        f"    Contact: {farmer.phone_number} | {farmer.email}",
        "",
        "2. LEASED LAND DETAILS",
        f"2.1 Land ID: {land.id}",
        f"2.2 Location: {land.location_name}",
        f"2.3 Total Land Extent: {land.acreage} acres",
        f"2.4 Crop Category: {land.crop_type}",
        f"2.5 Acreage Assigned Under This Agreement: {assigned_acreage} acres",
        "",
        "3. COMMERCIAL AND OPERATIONAL TERMS",
        f"3.1 Lease Post ID: {post.id}",
        f"3.2 Estimated Yield Per Crop: {post.yield_details}",
        f"3.3 Estimated Number of Crops Per Year: {post.crops_per_year}",
        f"3.4 Stated Requirement/Consideration Terms: {post.requirement_details}",
        f"3.5 Lessor Listed Price Per Year: {post.price_per_year if post.price_per_year is not None else 'Not specified'}",
        f"3.6 Lessee Offered Price Per Year: {application.offered_price_per_year if application.offered_price_per_year is not None else 'Not specified'}",
        "",
        "4. APPLICATION AND ACCEPTANCE RECORD",
        f"4.1 Application ID: {application.id}",
        f"4.2 Application Message: {application.message}",
        f"4.3 Accepted On: {accepted_on}",
        "",
        "5. LEGAL CLAUSES (INDIA)",
        "5.1 This agreement is intended to comply with applicable Indian laws and state-level land leasing rules.",
        "5.2 The Lessee shall use the land strictly for lawful agricultural purposes.",
        "5.3 Rights, possession terms, irrigation, crop sharing and payment schedule shall be honoured as mutually agreed.",
        "5.4 The parties shall comply with taxation, revenue and local authority requirements applicable in India.",
        "5.5 Any modification shall be valid only if reduced to writing and signed by both parties.",
        "5.6 Disputes shall first be attempted through mutual settlement; failing that, parties may seek remedies before competent courts in India.",
        "",
        "6. PLATFORM VERIFICATION",
        "This document is generated and verified by AgriCapital Connect based on accepted lease application data.",
        "This is a legal draft format and parties are advised to obtain legal vetting before execution.",
        "",
        "7. SIGNATURES",
        "Lessor Signature: _____________________    Date: _____________________",
        "Lessee Signature: _____________________    Date: _____________________",
        "Witness 1: ____________________________    Date: _____________________",
        "Witness 2: ____________________________    Date: _____________________",
        "",
        f"Generated by AgriCapital Connect on {generated_on}",
    ]


def build_legal_agreement_pdf(lines: list[str]) -> bytes:
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas
    except ModuleNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="PDF generator is not installed. Install reportlab in backend environment.",
        ) from exc

    output = BytesIO()
    pdf = canvas.Canvas(output, pagesize=A4)
    width, height = A4
    left_margin = 48
    top_margin = height - 48
    line_height = 14
    y = top_margin

    pdf.setTitle("AgriCapital_Lease_Agreement")
    pdf.setAuthor("AgriCapital Connect")
    pdf.setSubject("Indian Agricultural Lease Agreement")

    for line in lines:
        if y < 56:
            pdf.showPage()
            y = top_margin
        if line.startswith("AGRICULTURAL LAND LEASE AGREEMENT"):
            pdf.setFont("Helvetica-Bold", 13)
        elif line.startswith("(") or line.startswith("This Agreement"):
            pdf.setFont("Helvetica", 10)
        elif len(line) > 0 and line[0].isdigit() and line[1:2] == ".":
            pdf.setFont("Helvetica-Bold", 10)
        else:
            pdf.setFont("Helvetica", 10)

        pdf.drawString(left_margin, y, line[:160])
        y -= line_height

    if y < 120:
        pdf.showPage()
        y = top_margin
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(left_margin, y - 10, "VERIFIED BY AGRICAPITAL CONNECT")
    pdf.setFont("Helvetica", 9)
    pdf.drawString(left_margin, y - 26, "System Verification ID: AGC-LEASE-AUTO")
    pdf.save()
    return output.getvalue()


@router.get("/user/{user_id}")
def get_user_lease_posts(user_id: int, db: Session = Depends(get_db)):
    ensure_landowner_user(db, user_id)

    rows = (
        db.query(LeasePost, Land)
        .join(Land, Land.id == LeasePost.land_id)
        .filter(LeasePost.user_id == user_id)
        .order_by(LeasePost.updated_at.desc(), LeasePost.created_at.desc())
        .all()
    )

    post_ids = [post.id for post, _ in rows]
    submitted_counts: dict[int, int] = {}
    accepted_counts: dict[int, int] = {}
    if post_ids:
        applications = (
            db.query(LeaseApplication)
            .filter(LeaseApplication.lease_post_id.in_(post_ids))
            .all()
        )
        for application in applications:
            if application.status == "accepted":
                accepted_counts[application.lease_post_id] = (
                    accepted_counts.get(application.lease_post_id, 0) + 1
                )
            elif application.status == "submitted":
                submitted_counts[application.lease_post_id] = (
                    submitted_counts.get(application.lease_post_id, 0) + 1
                )

    posts = []
    for post, land in rows:
        serialized = serialize_lease_post(post, land)
        serialized["submitted_applications"] = submitted_counts.get(post.id, 0)
        serialized["accepted_applications"] = accepted_counts.get(post.id, 0)
        posts.append(serialized)

    return {"posts": posts}


@router.get("/user/{user_id}/current-leases")
def get_current_leases(user_id: int, db: Session = Depends(get_db)):
    ensure_landowner_user(db, user_id)

    rows = (
        db.query(LeaseApplication, LeasePost, Land, User)
        .join(LeasePost, LeasePost.id == LeaseApplication.lease_post_id)
        .join(Land, Land.id == LeasePost.land_id)
        .join(User, User.id == LeaseApplication.farmer_user_id)
        .filter(LeasePost.user_id == user_id, LeaseApplication.status.in_(["accepted", "pending_termination"]))
        .order_by(LeaseApplication.reviewed_at.desc(), LeaseApplication.updated_at.desc())
        .all()
    )

    leases: list[dict] = []
    for application, post, land, farmer in rows:
        leases.append(
            {
                "application_id": application.id,
                "post_id": post.id,
                "land_id": land.id,
                "land_location_name": land.location_name,
                "land_acreage": land.acreage,
                "land_crop_type": land.crop_type,
                "assigned_acreage": application.assigned_acreage,
                "price_per_year": post.price_per_year,
                "requirement_details": post.requirement_details,
                "farmer_user_id": farmer.id,
                "farmer_name": f"{farmer.first_name} {farmer.last_name}".strip(),
                "farmer_phone": farmer.phone_number,
                "farmer_email": farmer.email,
                "applicant_message": application.message,
                "offered_price_per_year": application.offered_price_per_year,
                "accepted_at": application.reviewed_at.isoformat() if application.reviewed_at else None,
                "status": application.status,
            }
        )

    return {"leases": leases}


@router.get("/user/{user_id}/current-leases/{application_id}/agreement")
def download_current_lease_agreement(
    user_id: int,
    application_id: int,
    db: Session = Depends(get_db),
):
    landowner = ensure_landowner_user(db, user_id)

    row = (
        db.query(LeaseApplication, LeasePost, Land, User)
        .join(LeasePost, LeasePost.id == LeaseApplication.lease_post_id)
        .join(Land, Land.id == LeasePost.land_id)
        .join(User, User.id == LeaseApplication.farmer_user_id)
        .filter(
            LeasePost.user_id == user_id,
            LeaseApplication.id == application_id,
            LeaseApplication.status == "accepted",
        )
        .first()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Accepted current lease application not found.",
        )

    application, post, land, farmer = row
    agreement_lines = build_legal_agreement_lines(
        application=application,
        post=post,
        land=land,
        landowner=landowner,
        farmer=farmer,
    )
    document_pdf = build_legal_agreement_pdf(agreement_lines)

    filename = f"lease_agreement_application_{application.id}.pdf"
    headers = {"Content-Disposition": f'attachment; filename="{filename}"'}
    return Response(content=document_pdf, media_type="application/pdf", headers=headers)


@router.get("/farmer/{user_id}/leaseholds")
def get_farmer_leaseholds(user_id: int, db: Session = Depends(get_db)):
    ensure_farmer_user(db, user_id)

    rows = (
        db.query(LeaseApplication, LeasePost, Land, User)
        .join(LeasePost, LeasePost.id == LeaseApplication.lease_post_id)
        .join(Land, Land.id == LeasePost.land_id)
        .join(User, User.id == LeasePost.user_id)
        .filter(
            LeaseApplication.farmer_user_id == user_id,
            LeaseApplication.status.in_(["accepted", "pending_termination"]),
        )
        .order_by(LeaseApplication.reviewed_at.desc(), LeaseApplication.updated_at.desc())
        .all()
    )

    leaseholds: list[dict] = []
    for application, post, land, landowner in rows:
        leaseholds.append(
            {
                "application_id": application.id,
                "post_id": post.id,
                "land_id": land.id,
                "land_location_name": land.location_name,
                "land_acreage": land.acreage,
                "land_crop_type": land.crop_type,
                "land_other_crop": land.other_crop,
                "land_polygon_geojson": land.polygon_geojson,
                "assigned_acreage": application.assigned_acreage,
                "yield_details": post.yield_details,
                "crops_per_year": post.crops_per_year,
                "requirement_details": post.requirement_details,
                "price_per_year": post.price_per_year,
                "description": post.description,
                "post_status": post.status,
                "landowner_user_id": landowner.id,
                "landowner_name": f"{landowner.first_name} {landowner.last_name}".strip(),
                "landowner_phone": landowner.phone_number,
                "landowner_email": landowner.email,
                "accepted_at": application.reviewed_at.isoformat() if application.reviewed_at else None,
                "status": application.status,
                "land_historical_roi": get_land_historical_roi(land.id, db),
                "landowner_historical_roi": get_farmer_historical_roi(landowner.id, db), # Reuse farmer ROI helper for landowner hist ROI
            }
        )

    return {"leaseholds": leaseholds}


@router.get("/{post_id}/applications")
def get_post_applications(post_id: int, user_id: int, db: Session = Depends(get_db)):
    ensure_landowner_user(db, user_id)
    post = ensure_owned_lease_post(db, user_id, post_id)
    land = ensure_owned_land(db, user_id, post.land_id)

    rows = (
        db.query(LeaseApplication, User)
        .join(User, User.id == LeaseApplication.farmer_user_id)
        .filter(LeaseApplication.lease_post_id == post_id)
        .order_by(
            LeaseApplication.status.asc(),
            LeaseApplication.created_at.desc(),
        )
        .all()
    )

    return {
        "post": serialize_lease_post(post, land),
        "applications": [serialize_application(application, farmer) for application, farmer in rows],
    }


@router.get("/feed")
def get_lease_feed(
    farmer_user_id: int = Query(...),
    search_location: str | None = Query(None),
    sort_by: str = Query("recent"),
    reference_lat: float | None = Query(None),
    reference_lng: float | None = Query(None),
    db: Session = Depends(get_db),
):
    ensure_farmer_user(db, farmer_user_id)

    normalized_sort_by = sort_by.strip().lower()
    if normalized_sort_by not in ALLOWED_FEED_SORTS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid sort option.",
        )

    if normalized_sort_by == "distance" and (reference_lat is None or reference_lng is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Distance sort requires reference latitude and longitude.",
        )

    query = (
        db.query(LeasePost, Land, User)
        .join(Land, Land.id == LeasePost.land_id)
        .join(User, User.id == LeasePost.user_id)
        .filter(LeasePost.status.in_(["open", "partially_assigned"]))
    )

    cleaned_search_location = (search_location or "").strip()
    if cleaned_search_location:
        query = query.filter(Land.location_name.ilike(f"%{cleaned_search_location}%"))

    rows = query.all()
    applied_post_ids = {
        application.lease_post_id
        for application in db.query(LeaseApplication)
        .filter(LeaseApplication.farmer_user_id == farmer_user_id)
        .all()
    }

    posts: list[dict] = []
    for post, land, landowner in rows:
        remaining = remaining_acreage(post, land)
        if remaining <= 0:
            continue

        polygon_points = parse_polygon_points(land.polygon_geojson or "")
        center = compute_polygon_center(polygon_points)

        distance_km = None
        if center and reference_lat is not None and reference_lng is not None:
            distance_km = round(
                haversine_km(reference_lat, reference_lng, center[0], center[1]),
                2,
            )

        posts.append(
            {
                "id": post.id,
                "land_id": land.id,
                "land_location_name": land.location_name,
                "land_acreage": land.acreage,
                "land_crop_type": land.crop_type,
                "land_other_crop": land.other_crop,
                "land_polygon_geojson": land.polygon_geojson,
                "land_center_lat": center[0] if center else None,
                "land_center_lng": center[1] if center else None,
                "yield_details": post.yield_details,
                "crops_per_year": post.crops_per_year,
                "requirement_details": post.requirement_details,
                "price_per_year": post.price_per_year,
                "assigned_acreage": round(safe_assigned_acreage(post), 4),
                "remaining_acreage": remaining,
                "description": post.description,
                "landowner_id": landowner.id,
                "landowner_name": f"{landowner.first_name} {landowner.last_name}".strip(),
                "landowner_phone": landowner.phone_number,
                "landowner_email": landowner.email,
                "status": post.status,
                "distance_km": distance_km,
                "has_applied": post.id in applied_post_ids,
                "land_historical_roi": get_land_historical_roi(land.id, db),
                "landowner_historical_roi": get_farmer_historical_roi(landowner.id, db),
                "created_at": post.created_at.isoformat() if post.created_at else None,
                "updated_at": post.updated_at.isoformat() if post.updated_at else None,
                "_sort_updated_at": post.updated_at or post.created_at or datetime.min,
            }
        )

    if normalized_sort_by == "acres_asc":
        posts.sort(key=lambda item: item["land_acreage"])
    elif normalized_sort_by == "acres_desc":
        posts.sort(key=lambda item: item["land_acreage"], reverse=True)
    elif normalized_sort_by == "price_asc":
        posts.sort(
            key=lambda item: item["price_per_year"]
            if item["price_per_year"] is not None
            else float("inf")
        )
    elif normalized_sort_by == "price_desc":
        posts.sort(
            key=lambda item: item["price_per_year"]
            if item["price_per_year"] is not None
            else -1.0,
            reverse=True,
        )
    elif normalized_sort_by == "distance":
        posts.sort(
            key=lambda item: item["distance_km"] if item["distance_km"] is not None else float("inf")
        )
    else:
        posts.sort(key=lambda item: item["_sort_updated_at"], reverse=True)

    for item in posts:
        item.pop("_sort_updated_at", None)

    return {"posts": posts}


@router.post("/")
def create_lease_post(payload: LeasePostCreateRequest, db: Session = Depends(get_db)):
    ensure_landowner_user(db, payload.user_id)
    land = ensure_owned_land(db, payload.user_id, payload.land_id)

    cleaned_yield_details = normalize_text("Yield details", payload.yield_details, 3, 600)
    cleaned_requirement_details = normalize_text(
        "Requirement/price details", payload.requirement_details, 3, 600
    )
    cleaned_description = normalize_optional_text(payload.description, 2000)
    cleaned_crops_per_year = normalize_crops_per_year(payload.crops_per_year)
    cleaned_price_per_year = normalize_price_per_year(payload.price_per_year)

    post = LeasePost(
        user_id=payload.user_id,
        land_id=payload.land_id,
        yield_details=cleaned_yield_details,
        crops_per_year=cleaned_crops_per_year,
        requirement_details=cleaned_requirement_details,
        price_per_year=cleaned_price_per_year,
        assigned_acreage=0.0,
        description=cleaned_description,
        status="open",
        updated_at=datetime.utcnow(),
    )
    db.add(post)
    db.commit()
    db.refresh(post)

    return {
        "message": "Land lease post created successfully.",
        "post": serialize_lease_post(post, land),
    }


@router.put("/{post_id}")
def update_lease_post(post_id: int, payload: LeasePostUpdateRequest, db: Session = Depends(get_db)):
    ensure_landowner_user(db, payload.user_id)
    post = ensure_owned_lease_post(db, payload.user_id, post_id)
    land = ensure_owned_land(db, payload.user_id, payload.land_id)

    cleaned_yield_details = normalize_text("Yield details", payload.yield_details, 3, 600)
    cleaned_requirement_details = normalize_text(
        "Requirement/price details", payload.requirement_details, 3, 600
    )
    cleaned_description = normalize_optional_text(payload.description, 2000)
    cleaned_crops_per_year = normalize_crops_per_year(payload.crops_per_year)
    cleaned_price_per_year = normalize_price_per_year(payload.price_per_year)

    if safe_assigned_acreage(post) > float(land.acreage):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Assigned acreage exceeds selected land acreage. Choose a larger land.",
        )

    post.land_id = payload.land_id
    post.yield_details = cleaned_yield_details
    post.crops_per_year = cleaned_crops_per_year
    post.requirement_details = cleaned_requirement_details
    post.price_per_year = cleaned_price_per_year
    post.description = cleaned_description

    remaining = remaining_acreage(post, land)
    if safe_assigned_acreage(post) <= 0:
        post.status = "open"
    elif remaining <= 0:
        post.status = "fully_assigned"
    else:
        post.status = "partially_assigned"
    post.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(post)

    return {
        "message": "Lease post updated successfully.",
        "post": serialize_lease_post(post, land),
    }


@router.delete("/{post_id}")
def delete_lease_post(post_id: int, user_id: int, db: Session = Depends(get_db)):
    ensure_landowner_user(db, user_id)
    post = ensure_owned_lease_post(db, user_id, post_id)

    db.delete(post)
    db.commit()

    return {"message": "Lease post deleted successfully."}


@router.post("/{post_id}/applications/{application_id}/accept")
def accept_application(
    post_id: int,
    application_id: int,
    payload: LeaseApplicationAcceptRequest,
    db: Session = Depends(get_db),
):
    ensure_landowner_user(db, payload.user_id)
    post = ensure_owned_lease_post(db, payload.user_id, post_id)
    land = ensure_owned_land(db, payload.user_id, post.land_id)

    application = (
        db.query(LeaseApplication)
        .filter(
            LeaseApplication.id == application_id,
            LeaseApplication.lease_post_id == post_id,
        )
        .first()
    )
    if not application:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    if application.status == "accepted":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This application is already accepted.",
        )
    if application.status != "submitted":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Only submitted applications can be accepted.",
        )

    remaining = remaining_acreage(post, land)
    if remaining <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No acreage remaining to assign for this lease post.",
        )

    assigned = normalize_assigned_acreage(payload.assigned_acreage, remaining)

    application.status = "accepted"
    application.assigned_acreage = assigned
    application.reviewed_at = datetime.utcnow()
    application.updated_at = datetime.utcnow()

    updated_assigned = safe_assigned_acreage(post) + assigned
    post.assigned_acreage = min(float(land.acreage), updated_assigned)
    post.status = "fully_assigned" if remaining_acreage(post, land) <= 0 else "partially_assigned"
    post.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(application)
    db.refresh(post)

    farmer = db.query(User).filter(User.id == application.farmer_user_id).first()
    if not farmer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farmer user not found.")

    return {
        "message": "Application accepted successfully.",
        "post": serialize_lease_post(post, land),
        "application": serialize_application(application, farmer),
    }


@router.post("/applications/{application_id}/initiate-withdrawal")
def initiate_withdrawal(
    application_id: int,
    user_id: int,
    db: Session = Depends(get_db),
):
    ensure_landowner_user(db, user_id)
    
    application = db.query(LeaseApplication).filter(LeaseApplication.id == application_id).first()
    if not application:
        raise HTTPException(status_code=404, detail="Lease application not found.")
    
    post = db.query(LeasePost).filter(LeasePost.id == application.lease_post_id).first()
    if post.user_id != user_id:
        raise HTTPException(status_code=403, detail="You do not own this land.")

    if application.status != "accepted":
        raise HTTPException(status_code=400, detail="Only accepted leases can be withdrawn.")
    
    application.status = "pending_termination"
    application.updated_at = datetime.utcnow()
    db.commit()
    
    return {"message": "Withdrawal initiated. Waiting for farmer to accept."}


@router.post("/applications/{application_id}/accept-withdrawal")
def accept_withdrawal(
    application_id: int,
    user_id: int,
    db: Session = Depends(get_db),
):
    ensure_farmer_user(db, user_id)
    
    application = db.query(LeaseApplication).filter(LeaseApplication.id == application_id).first()
    if not application:
        raise HTTPException(status_code=404, detail="Lease application not found.")
    
    if application.farmer_user_id != user_id:
        raise HTTPException(status_code=403, detail="This is not your lease.")

    if application.status != "pending_termination":
        raise HTTPException(status_code=400, detail="No pending withdrawal for this lease.")
    
    # Update status to terminated
    application.status = "terminated"
    application.updated_at = datetime.utcnow()
    
    # Update lease post assigned acreage
    post = db.query(LeasePost).filter(LeasePost.id == application.lease_post_id).first()
    if post:
        assigned = float(application.assigned_acreage or 0.0)
        post.assigned_acreage = max(0.0, float(post.assigned_acreage or 0.0) - assigned)
        
        # Recalculate post status
        land = db.query(Land).filter(Land.id == post.land_id).first()
        if land:
            remaining = float(land.acreage) - float(post.assigned_acreage)
            if float(post.assigned_acreage) <= 0:
                post.status = "open"
            elif remaining <= 0:
                post.status = "fully_assigned"
            else:
                post.status = "partially_assigned"
                
    db.commit()
    
    return {"message": "Lease agreement terminated and farmer disconnected."}
