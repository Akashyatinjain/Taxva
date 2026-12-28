from sqlalchemy import Boolean, Column, Integer, String, Float, Text, ForeignKey, DateTime, Index
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from ..database import Base

class Document(Base):
    __tablename__ = "documents"
    __table_args__ = (
        Index("ix_documents_user_ay", "user_id", "assessment_year"),
        Index("ix_documents_user_hash", "user_id", "file_hash"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    filename = Column(String)
    document_type = Column(String) # Form16, Form26AS, AIS, TIS, SalarySlip, CapitalGains
    assessment_year = Column(String(10), nullable=True)
    status = Column(String(30), default="extracted", nullable=False) # uploaded, extracted, partial, failed, needs_review
    file_hash = Column(String(64), nullable=True)
    storage_path = Column(String(500), nullable=True)
    file_size = Column(Integer, default=0)

    # Extracted fields
    gross_salary = Column(Float, default=0.0)
    deductions_80c = Column(Float, default=0.0)
    tds_deducted = Column(Float, default=0.0)
    salary_exemptions = Column(Float, default=0.0)
    professional_tax = Column(Float, default=0.0)
    deductions_80d = Column(Float, default=0.0)
    employer_name = Column(String, nullable=True)
    employer_tan = Column(String(20), nullable=True)
    financial_year = Column(String(12), nullable=True)
    pan = Column(String, nullable=True)
    confidence_score = Column(Float, default=0.0)
    extracted_json = Column(Text, nullable=True)
    validation_warnings = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    is_encrypted = Column(Boolean, default=False, nullable=False)

    uploaded_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", backref="documents")
