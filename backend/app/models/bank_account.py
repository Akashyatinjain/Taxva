from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.sql import func
from ..database import Base


class BankAccount(Base):
    __tablename__ = "bank_accounts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    bank_name = Column(String(120), nullable=False)
    ifsc_code = Column(String(15), nullable=False)
    account_last4 = Column(String(8), nullable=False)
    account_type = Column(String(20), default="savings", nullable=False)
    account_holder_name = Column(String(150), nullable=True)
    is_primary = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
