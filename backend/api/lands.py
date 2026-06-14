from datetime import datetime
import json
from pathlib import Path
import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from api.auth import verify_password
from database.connection import SessionLocal
from models.land import Land
from models.user import User
from models.lease_post import LeasePost
from models.lease_application import LeaseApplication

router = APIRouter(prefix="/lands", tags=["lands"])

UPLOAD_DIR = Path(__file__).resolve().parents[1] / "uploads" / "land_documents"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

CROP_OPTIONS = [
    "Cereals",
    "Millets",
    "Pulses",
    "Oilseeds",
    "Sugar Crops",
    "Fibre Crops",
    "Plantation Crops",
    "Spices & Condiments",
    "Fruits",
    "Vegetables",
    "Medicinal Crops",
    "Aromatic Crops",
    "Fodder Crops",
    "Floriculture Crops",
    "Narcotic & Stimulant Crops",
    "Industrial Crops",
    "Agro-forestry Crops",
    "Aquatic Crops",
    "Other",
]

CROP_OPTIONS_MAP = {option.lower(): option for option in CROP_OPTIONS}


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def serialize_land(land: Land) -> dict:
    return {
        "id": land.id,
        "user_id": land.user_id,
        "location_name": land.location_name,
        "acreage": land.acreage,
        "crop_type": land.crop_type,
        "other_crop": land.other_crop,
        "polygon_geojson": land.polygon_geojson,
        "document_path": land.document_path,
        "verification_status": land.verification_status,
        "created_at": land.created_at.isoformat() if land.created_at else None,
        "updated_at": land.updated_at.isoformat() if land.updated_at else None,
    }


def ensure_landowner_user(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified users can manage lands.",
        )

    roles = [role.strip() for role in (user.roles or "").split(",") if role.strip()]
    if "landowner" not in roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only landowner users can access My Lands.",
        )
    return user


def normalize_crop(crop_type: str, other_crop: str | None) -> tuple[str, str | None]:
    normalized_crop = crop_type.strip().lower()
    canonical_crop = CROP_OPTIONS_MAP.get(normalized_crop)
    if not canonical_crop:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid crop type selected.",
        )

    if canonical_crop == "Other":
        if not other_crop or not other_crop.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Please enter crop name when crop type is Other.",
            )
        cleaned_other_crop = other_crop.strip()
        if len(cleaned_other_crop) > 255:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Other crop name must be at most 255 characters.",
            )
        return canonical_crop, cleaned_other_crop

    return canonical_crop, None


def normalize_location_name(location_name: str) -> str:
    cleaned = location_name.strip()
    if len(cleaned) < 3:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Location is required.",
        )
    if len(cleaned) > 500:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Location must be at most 500 characters.",
        )
    return cleaned


def normalize_acreage(acreage: float) -> float:
    if acreage <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Acreage must be greater than 0.",
        )
    return acreage


def normalize_polygon_geojson(polygon_geojson: str) -> str:
    try:
        payload = json.loads(polygon_geojson)
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Polygon data is not valid JSON.",
        )

    if not isinstance(payload, dict) or payload.get("type") != "Polygon":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Polygon must be a GeoJSON Polygon.",
        )

    coordinates = payload.get("coordinates")
    if not isinstance(coordinates, list) or len(coordinates) == 0 or not isinstance(coordinates[0], list):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Polygon coordinates are invalid.",
        )

    ring = coordinates[0]
    normalized_ring: list[list[float]] = []
    for point in ring:
        if (
            not isinstance(point, list)
            or len(point) != 2
            or not isinstance(point[0], (int, float))
            or not isinstance(point[1], (int, float))
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Each polygon point must have [longitude, latitude].",
            )
        normalized_ring.append([float(point[0]), float(point[1])])

    if len(normalized_ring) < 3:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Polygon must have at least 3 points.",
        )

    if normalized_ring[0] != normalized_ring[-1]:
        normalized_ring.append(normalized_ring[0])

    if len(normalized_ring) < 4:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Polygon must form a closed figure.",
        )

    payload["coordinates"][0] = normalized_ring
    return json.dumps(payload)


async def store_document(document: UploadFile) -> str:
    if not document.filename:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Verification document is required.",
        )

    suffix = Path(document.filename).suffix.lower()[:10]
    if not suffix:
        suffix = ".bin"
    file_name = f"{uuid.uuid4().hex}{suffix}"
    target_path = UPLOAD_DIR / file_name

    content = await document.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded document cannot be empty.",
        )

    with target_path.open("wb") as output_file:
        output_file.write(content)

    return str(target_path)


def delete_document_if_exists(path_value: str | None):
    if not path_value:
        return
    path = Path(path_value)
    if path.exists() and path.is_file():
        path.unlink()


def ensure_valid_password(user: User, password: str):
    if not password or not password.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password is required.",
        )

    is_valid, _ = verify_password(password, user.password)
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid password.",
        )


@router.get("/crop-options")
def get_crop_options():
    return {"crop_options": CROP_OPTIONS}


@router.get("/user/{user_id}/with-leases")
def get_my_lands_with_leases(user_id: int, db: Session = Depends(get_db)):
    ensure_landowner_user(db, user_id)
    lands = (
        db.query(Land)
        .filter(Land.user_id == user_id)
        .order_by(Land.updated_at.desc(), Land.created_at.desc())
        .all()
    )
    
    results = []
    for land in lands:
        # Check if there is ANY lease post for this land
        lease_post = db.query(LeasePost).filter(LeasePost.land_id == land.id).first()
        
        # Check for accepted applications for any post related to this land
        post_ids = [p.id for p in db.query(LeasePost).filter(LeasePost.land_id == land.id).all()]
        has_active_lease = False
        if post_ids:
            accepted_app = db.query(LeaseApplication).filter(
                LeaseApplication.lease_post_id.in_(post_ids),
                LeaseApplication.status == "accepted"
            ).first()
            if accepted_app:
                has_active_lease = True
        
        serialized = serialize_land(land)
        serialized["has_active_lease"] = has_active_lease
        serialized["has_lease_post"] = lease_post is not None
        results.append(serialized)
        
    return {"lands": results}

@router.get("/user/{user_id}")
def get_my_lands(user_id: int, db: Session = Depends(get_db)):
    ensure_landowner_user(db, user_id)
    lands = (
        db.query(Land)
        .filter(Land.user_id == user_id)
        .order_by(Land.updated_at.desc(), Land.created_at.desc())
        .all()
    )
    return {"lands": [serialize_land(land) for land in lands]}


@router.post("/{land_id}/authorize")
def authorize_land_action(
    land_id: int,
    user_id: int = Form(...),
    password: str = Form(...),
    db: Session = Depends(get_db),
):
    user = ensure_landowner_user(db, user_id)
    land = db.query(Land).filter(Land.id == land_id).first()
    if not land:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Land not found.")
    if land.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only access your own land.",
        )

    ensure_valid_password(user, password)
    return {"message": "Password verified."}


@router.post("/")
async def create_land(
    user_id: int = Form(...),
    location_name: str = Form(...),
    acreage: float = Form(...),
    crop_type: str = Form(...),
    other_crop: str | None = Form(None),
    polygon_geojson: str = Form(...),
    verification_document: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    ensure_landowner_user(db, user_id)

    cleaned_location_name = normalize_location_name(location_name)
    cleaned_acreage = normalize_acreage(acreage)
    cleaned_crop_type, cleaned_other_crop = normalize_crop(crop_type, other_crop)
    cleaned_polygon_geojson = normalize_polygon_geojson(polygon_geojson)
    document_path = await store_document(verification_document)

    land = Land(
        user_id=user_id,
        location_name=cleaned_location_name,
        acreage=cleaned_acreage,
        crop_type=cleaned_crop_type,
        other_crop=cleaned_other_crop,
        polygon_geojson=cleaned_polygon_geojson,
        document_path=document_path,
        verification_status="dummy_verified",
    )
    db.add(land)
    db.commit()
    db.refresh(land)

    return {"message": "Land added successfully.", "land": serialize_land(land)}


@router.put("/{land_id}")
async def update_land(
    land_id: int,
    user_id: int = Form(...),
    password: str = Form(...),
    location_name: str = Form(...),
    acreage: float = Form(...),
    crop_type: str = Form(...),
    other_crop: str | None = Form(None),
    polygon_geojson: str = Form(...),
    verification_document: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    user = ensure_landowner_user(db, user_id)
    land = db.query(Land).filter(Land.id == land_id).first()
    if not land:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Land not found.")
    if land.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update your own land.",
        )

    ensure_valid_password(user, password)

    land.location_name = normalize_location_name(location_name)
    land.acreage = normalize_acreage(acreage)
    land.crop_type, land.other_crop = normalize_crop(crop_type, other_crop)
    land.polygon_geojson = normalize_polygon_geojson(polygon_geojson)
    land.verification_status = "dummy_verified"
    land.updated_at = datetime.utcnow()

    if verification_document is not None and verification_document.filename:
        new_document_path = await store_document(verification_document)
        delete_document_if_exists(land.document_path)
        land.document_path = new_document_path

    db.commit()
    db.refresh(land)

    return {"message": "Land updated successfully.", "land": serialize_land(land)}


@router.post("/{land_id}/delete")
def delete_land(
    land_id: int,
    user_id: int = Form(...),
    password: str = Form(...),
    db: Session = Depends(get_db),
):
    user = ensure_landowner_user(db, user_id)
    land = db.query(Land).filter(Land.id == land_id).first()
    if not land:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Land not found.")
    if land.user_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own land.",
        )

    ensure_valid_password(user, password)

    delete_document_if_exists(land.document_path)
    db.delete(land)
    db.commit()

    return {"message": "Land deleted successfully."}
