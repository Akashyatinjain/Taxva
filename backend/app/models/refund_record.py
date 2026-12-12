from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.sql import func
from ..database import Base


class RefundRecord(Base):
    __tablename__ = "refund_records"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    assessment_year = Column(String(10), nullable=False, index=True)
    ack_number = Column(String(100), nullable=True)
    status = Column(String(60), nullable=False)
    determined_amount = Column(Float, nullable=True)
    source = Column(String(40), nullable=False)  # itd_eri, manual_user_entry, estimated_computation
    notes = Column(Text, nullable=True)
    checked_at = Column(DateTime(timezone=True), server_default=func.now())
    created_at = Column(DateTime(timezone=True), server_default=func.now())
