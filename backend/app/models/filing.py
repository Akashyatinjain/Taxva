import enum
import json
from sqlalchemy import Boolean, Column, Float, Index, Integer, String, Text, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from ..database import Base
from ..core.assessment_year import current_assessment_year


class FilingStatus(str, enum.Enum):
    DRAFT = "draft"
    VALIDATION_PENDING = "validation_pending"
    READY_TO_EXPORT = "ready_to_export"
    EXPORTED = "exported"
    PAID = "paid"
    SUBMITTING = "submitting"
    SUBMITTED = "submitted"
    EVERIFY_PENDING = "everify_pending"
    VERIFIED = "verified"
    PROCESSING = "processing"
    PROCESSED = "processed"
    REJECTED = "rejected"
    FAILED = "failed"


class Filing(Base):
    __tablename__ = "filings"
    __table_args__ = (
        UniqueConstraint("user_id", "assessment_year", name="uq_filing_user_ay"),
        Index("ix_filings_user_ay", "user_id", "assessment_year"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    tax_computation_id = Column(Integer, ForeignKey("tax_computations.id"), nullable=True)
    payment_id = Column(Integer, ForeignKey("payments.id"), nullable=True)
    assessment_year = Column(String, nullable=False, default=current_assessment_year)
    status = Column(String, default=FilingStatus.DRAFT.value, nullable=False)
    itr_type = Column(String(10), default="ITR-1", nullable=False)
    selected_regime = Column(String(10), nullable=True)
    filing_type = Column(String(20), default="original", nullable=False)
    simulated = Column(Boolean, default=False, nullable=False)
    ack_number = Column(String, nullable=True, index=True)
    user_reported_ack = Column(String(100), nullable=True)
    user_reported_date = Column(String(30), nullable=True)
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    everified_at = Column(DateTime(timezone=True), nullable=True)
    everify_mode = Column(String(40), nullable=True)
    bank_account_id = Column(Integer, nullable=True)
    refund_status = Column(String(50), nullable=True)
    refund_amount = Column(Float, nullable=True)
    refund_updated_at = Column(DateTime(timezone=True), nullable=True)
    failure_reason = Column(Text, nullable=True)

    # Store JSON payload as text
    itr_json_data = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", backref="filings")
    tax_computation = relationship("TaxComputation", backref="filing")

    def set_itr_data(self, data: dict):
        self.itr_json_data = json.dumps(data)

    def get_itr_data(self) -> dict:
        return json.loads(self.itr_json_data) if self.itr_json_data else {}
