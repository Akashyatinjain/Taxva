from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.sql import func
from ..database import Base


class PanVerification(Base):
    __tablename__ = "pan_verifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    pan = Column(String(10), nullable=False, index=True)
    full_name = Column(String(150), nullable=True)
    dob = Column(String(20), nullable=True)
    assessment_year = Column(String(10), nullable=False)
    status = Column(String(40), nullable=False, default="format_validated")
    provider_used = Column(String(60), nullable=True)
    response_summary = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
