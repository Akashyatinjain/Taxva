from sqlalchemy import Boolean, Column, Integer, String, Float, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from datetime import datetime, timezone
from ..database import Base

class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    txnid = Column(String(100), unique=True, index=True, nullable=False)
    amount = Column(Float, nullable=False)
    productinfo = Column(String(255), nullable=False)
    status = Column(String(50), default="pending", index=True) # pending, success, failed
    
    # PayU response details
    payu_mihpayid = Column(String(100), nullable=True)
    payu_mode = Column(String(50), nullable=True)
    payu_bank_ref_num = Column(String(100), nullable=True)
    payu_error_message = Column(Text, nullable=True)
    
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), server_default=func.now())

    user = relationship("User")
    order = relationship("PaymentOrder", uselist=False)


class PaymentOrder(Base):
    """Server-priced checkout metadata for payments created after the catalog rollout."""

    __tablename__ = "payment_orders"

    payment_id = Column(Integer, ForeignKey("payments.id"), primary_key=True)
    plan_id = Column(String(40), nullable=False)
    assessment_year = Column(String(7), nullable=False)
    live = Column(Boolean, nullable=False)
