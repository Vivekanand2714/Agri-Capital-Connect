import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from main import app
from database.connection import SessionLocal
from models.user import User
from models.land import Land
from models.lease_post import LeasePost
from models.lease_application import LeaseApplication


client = TestClient(app)


@pytest.fixture
def db_session():
    """Database session fixture for tests"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def test_landowner(db_session):
    """Create a test landowner user"""
    landowner = User(
        username="test_landowner",
        email="landowner@test.com",
        first_name="Test",
        last_name="Landowner",
        phone_number="+1234567890",
        roles="landowner",
        is_verified=True
    )
    db_session.add(landowner)
    db_session.commit()
    db_session.refresh(landowner)
    return landowner


@pytest.fixture
def test_farmer(db_session):
    """Create a test farmer user"""
    farmer = User(
        username="test_farmer",
        email="farmer@test.com",
        first_name="Test",
        last_name="Farmer",
        phone_number="+1234567891",
        roles="farmer",
        is_verified=True
    )
    db_session.add(farmer)
    db_session.commit()
    db_session.refresh(farmer)
    return farmer


@pytest.fixture
def test_land(db_session, test_landowner):
    """Create a test land parcel"""
    land = Land(
        user_id=test_landowner.id,
        name="Test Farm Land",
        location="Test Location",
        area_acres=10.5,
        soil_type="Clay Loam",
        water_source="Well",
        authorized=True
    )
    db_session.add(land)
    db_session.commit()
    db_session.refresh(land)
    return land


@pytest.fixture
def test_lease_post(db_session, test_landowner, test_land):
    """Create a test lease post"""
    lease_post = LeasePost(
        user_id=test_landowner.id,
        land_id=test_land.id,
        yield_details="Expected yield: 50 tons/acre",
        crops_per_year=2,
        requirement_details="Organic farming required",
        price_per_year=5000.00,
        assigned_acreage=0.0,
        description="Prime agricultural land for lease"
    )
    db_session.add(lease_post)
    db_session.commit()
    db_session.refresh(lease_post)
    return lease_post


class TestLeaseApplicationFeature:
    """Test cases for Lease Application and Management feature"""

    def test_create_lease_application_success(self, db_session, test_farmer, test_lease_post):
        """Test successful lease application creation"""
        application_data = {
            "farmer_user_id": test_farmer.id,
            "lease_post_id": test_lease_post.id,
            "applicant_name": "Test Farmer",
            "applicant_phone": "+1234567891",
            "applicant_email": "farmer@test.com",
            "message": "Interested in leasing this land for organic farming",
            "offered_price_per_year": 5500.00
        }

        response = client.post("/lease-applications/", json=application_data)

        assert response.status_code == 201
        data = response.json()
        assert data["farmer_user_id"] == test_farmer.id
        assert data["lease_post_id"] == test_lease_post.id
        assert data["status"] == "submitted"
        assert data["offered_price_per_year"] == 5500.00

        # Verify database entry
        db_application = db_session.query(LeaseApplication).filter_by(id=data["id"]).first()
        assert db_application is not None
        assert db_application.status == "submitted"

    def test_create_lease_application_validation_errors(self):
        """Test lease application creation with validation errors"""
        # Test missing required fields
        incomplete_data = {
            "farmer_user_id": 1,
            "lease_post_id": 1
            # Missing required fields
        }

        response = client.post("/lease-applications/", json=incomplete_data)
        assert response.status_code == 422

        # Test invalid email
        invalid_email_data = {
            "farmer_user_id": 1,
            "lease_post_id": 1,
            "applicant_name": "Test",
            "applicant_phone": "+1234567890",
            "applicant_email": "invalid-email",
            "message": "Test message"
        }

        response = client.post("/lease-applications/", json=invalid_email_data)
        assert response.status_code == 422

    def test_create_lease_application_duplicate_prevention(self, db_session, test_farmer, test_lease_post):
        """Test that a farmer cannot apply twice to the same lease post"""
        # Create first application
        application_data = {
            "farmer_user_id": test_farmer.id,
            "lease_post_id": test_lease_post.id,
            "applicant_name": "Test Farmer",
            "applicant_phone": "+1234567891",
            "applicant_email": "farmer@test.com",
            "message": "First application",
            "offered_price_per_year": 5500.00
        }

        response1 = client.post("/lease-applications/", json=application_data)
        assert response1.status_code == 201

        # Attempt duplicate application
        duplicate_data = application_data.copy()
        duplicate_data["message"] = "Duplicate application"

        response2 = client.post("/lease-applications/", json=duplicate_data)
        assert response2.status_code == 400
        assert "already applied" in response2.json()["detail"].lower()

    def test_get_landowner_applications(self, db_session, test_landowner, test_farmer, test_lease_post):
        """Test retrieving applications for a landowner"""
        # Create multiple applications
        applications_data = [
            {
                "farmer_user_id": test_farmer.id,
                "lease_post_id": test_lease_post.id,
                "applicant_name": "Farmer One",
                "applicant_phone": "+1234567891",
                "applicant_email": "farmer1@test.com",
                "message": "Application 1",
                "offered_price_per_year": 5000.00
            },
            {
                "farmer_user_id": test_farmer.id,
                "lease_post_id": test_lease_post.id,
                "applicant_name": "Farmer Two",
                "applicant_phone": "+1234567892",
                "applicant_email": "farmer2@test.com",
                "message": "Application 2",
                "offered_price_per_year": 5200.00
            }
        ]

        for app_data in applications_data:
            response = client.post("/lease-applications/", json=app_data)
            assert response.status_code == 201

        # Retrieve applications for landowner
        response = client.get(f"/lease-applications/landowner/{test_landowner.id}")

        assert response.status_code == 200
        data = response.json()
        assert len(data) == 2
        # Verify applications are ordered by creation date (newest first)
        assert data[0]["offered_price_per_year"] == 5200.00
        assert data[1]["offered_price_per_year"] == 5000.00

    def test_get_applications_by_post(self, db_session, test_lease_post, test_farmer):
        """Test retrieving applications for a specific lease post"""
        # Create applications for the post
        app_data = {
            "farmer_user_id": test_farmer.id,
            "lease_post_id": test_lease_post.id,
            "applicant_name": "Test Farmer",
            "applicant_phone": "+1234567891",
            "applicant_email": "farmer@test.com",
            "message": "Application for post",
            "offered_price_per_year": 5100.00
        }

        client.post("/lease-applications/", json=app_data)

        response = client.get(f"/lease-applications/post/{test_lease_post.id}")

        assert response.status_code == 200
        data = response.json()
        assert len(data) == 1
        assert data[0]["lease_post_id"] == test_lease_post.id
        assert data[0]["applicant_name"] == "Test Farmer"

    def test_accept_lease_application(self, db_session, test_lease_post, test_farmer):
        """Test accepting a lease application"""
        # Create application first
        app_data = {
            "farmer_user_id": test_farmer.id,
            "lease_post_id": test_lease_post.id,
            "applicant_name": "Test Farmer",
            "applicant_phone": "+1234567891",
            "applicant_email": "farmer@test.com",
            "message": "Application to accept",
            "offered_price_per_year": 5500.00
        }

        app_response = client.post("/lease-applications/", json=app_data)
        application_id = app_response.json()["id"]

        # Accept the application
        accept_data = {
            "assigned_acreage": 5.0
        }

        response = client.post(
            f"/lease-posts/{test_lease_post.id}/applications/{application_id}/accept",
            json=accept_data
        )

        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "accepted"
        assert data["assigned_acreage"] == 5.0
        assert data["reviewed_at"] is not None

        # Verify lease post acreage updated
        db_session.refresh(test_lease_post)
        assert test_lease_post.assigned_acreage == 5.0

    def test_accept_application_validation(self, test_lease_post):
        """Test validation when accepting lease applications"""
        # Try to accept non-existent application
        response = client.post(
            f"/lease-posts/{test_lease_post.id}/applications/99999/accept",
            json={"assigned_acreage": 5.0}
        )
        assert response.status_code == 404

        # Try to accept with invalid acreage
        response = client.post(
            f"/lease-posts/{test_lease_post.id}/applications/1/accept",
            json={"assigned_acreage": -1.0}  # Invalid negative acreage
        )
        assert response.status_code == 422