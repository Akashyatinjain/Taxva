from sqlalchemy import Boolean, Column, Integer, String, Float, Text, ForeignKey, DateTime
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from ..database import Base
from ..core.assessment_year import current_assessment_year

class TaxProfile(Base):
    __tablename__ = "tax_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    assessment_year = Column(String(10), default=current_assessment_year, nullable=False)

    # Core income & tax figures
    gross_salary = Column(Float, default=0.0)
    deductions_80c = Column(Float, default=0.0)
    tds_deducted = Column(Float, default=0.0)
    home_loan_interest = Column(Float, default=0.0)
    capital_gains = Column(Float, default=0.0)
    other_income = Column(Float, default=0.0)

    # Extended income breakdown
    interest_income = Column(Float, default=0.0)
    dividend_income = Column(Float, default=0.0)
    house_property_income = Column(Float, default=0.0)
    business_income = Column(Float, default=0.0)
    short_term_capital_gains = Column(Float, default=0.0)
    long_term_capital_gains = Column(Float, default=0.0)

    # Extended exemptions & deductions
    salary_exemptions = Column(Float, default=0.0)
    professional_tax = Column(Float, default=0.0)
    deductions_80d = Column(Float, default=0.0)
    nps_80ccd1b = Column(Float, default=0.0)
    employer_nps_80ccd2 = Column(Float, default=0.0)
    donations_80g = Column(Float, default=0.0)
    interest_80tta = Column(Float, default=0.0)

    # Taxes already paid breakdown
    tcs_paid = Column(Float, default=0.0)
    advance_tax_paid = Column(Float, default=0.0)
    self_assessment_tax = Column(Float, default=0.0)

    # Identity, PAN KYC & Taxpayer Metadata
    employer_name = Column(String, nullable=True)
    pan = Column(String, nullable=True)
    pan_verified = Column(Boolean, default=False, nullable=False)
    pan_verification_status = Column(String(40), default="not_verified", nullable=False)
    pan_verified_at = Column(DateTime(timezone=True), nullable=True)
    pan_verification_source = Column(String(50), nullable=True)
    dob = Column(String(20), nullable=True)
    age_group = Column(String(20), default="below60", nullable=False)
    taxpayer_category = Column(String(30), default="individual", nullable=False)
    residential_status = Column(String(30), default="resident", nullable=False)
    phone = Column(String(20), nullable=True)
    address = Column(Text, nullable=True)
    city = Column(String(100), nullable=True)
    state_code = Column(String(10), nullable=True)
    pincode = Column(String(10), nullable=True)

    # Filing regime & draft confirmation state
    selected_regime = Column(String(10), nullable=True)
    itr_type = Column(String(10), default="ITR-1", nullable=False)
    review_confirmed = Column(Boolean, default=False, nullable=False)
    review_confirmed_at = Column(DateTime(timezone=True), nullable=True)
    data_version = Column(Integer, default=1, nullable=False)
    extra_income_json = Column(Text, nullable=True)
    extra_deductions_json = Column(Text, nullable=True)

    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user = relationship("User", backref="tax_profile")
