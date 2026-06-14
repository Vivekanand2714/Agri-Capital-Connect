from datetime import datetime
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from database.base import Base

class LandInquiry(Base):
    __tablename__ = "land_inquiries"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True) # Inquirer
    land_post_id = Column(Integer, ForeignKey("land_posts.id", ondelete="CASCADE"), nullable=False, index=True)
    applicant_name = Column(String(200), nullable=False)
    applicant_phone = Column(String(50), nullable=False)
    applicant_email = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    offered_price = Column(Float, nullable=True)
    status = Column(String(30), nullable=False, default="submitted") # submitted, reviewed, closed
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
