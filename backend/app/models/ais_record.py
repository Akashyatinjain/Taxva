from sqlalchemy import Column, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.sql import func
from ..database import Base


class AisRecord(Base):
    __tablename__ = "ais_records"
    __table_args__ = (
        Index("ix_ais_records_user_ay", "user_id", "assessment_year"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    assessment_year = Column(String(10), nullable=False, index=True)
    source_type = Column(String(30), nullable=False)  # ais_json, ais_pdf, ais_csv, tis, form_26as
    category = Column(String(40), nullable=False)  # salary, interest, dividend, securities, capital_gains, tds_tcs, high_value, refund_demand, other
    description = Column(String(255), nullable=False)
    source_name = Column(String(200), nullable=True)
    reported_amount = Column(Float, default=0.0, nullable=False)
    processed_amount = Column(Float, default=0.0, nullable=False)
    tds_amount = Column(Float, default=0.0, nullable=False)
    transaction_date = Column(String(30), nullable=True)
    reconciliation_status = Column(String(40), default="unreviewed", nullable=False)
    raw_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
