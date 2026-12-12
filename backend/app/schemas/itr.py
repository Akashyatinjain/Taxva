from pydantic import BaseModel, Field, field_validator
from typing import Optional, Dict, Any, Literal
from app.core.assessment_year import validate_assessment_year


class OTPRequest(BaseModel):
    pan_number: str = Field(..., description="PAN number of the taxpayer")
    name: Optional[str] = Field(None, description="Name as per PAN card (required for PAN verification)")
    dob: Optional[str] = Field(None, description="Date of birth in DD/MM/YYYY format")
    assessment_year: Optional[str] = Field(None, description="Assessment year in YYYY-YY format")
    taxpayer_category: Optional[Literal["individual", "senior", "super_senior", "huf"]] = "individual"
    residential_status: Optional[Literal["resident", "rnor", "nri"]] = "resident"
    allow_manual_fallback: bool = Field(True, description="Persist format-validated draft if external provider is unavailable")
    otp: Optional[str] = Field(None, description="OTP if applicable")


class OTPVerify(BaseModel):
    pan_number: str
    otp: str


class FilingRequest(BaseModel):
    assessment_year: str = Field(..., description="Assessment year in YYYY-YY format (e.g. '2026-27')")
    bank_account_id: Optional[str] = None
    tax_computation_id: Optional[int] = None

    @field_validator("assessment_year")
    @classmethod
    def check_assessment_year(cls, v: str) -> str:
        return validate_assessment_year(v)


class ManualAckRequest(BaseModel):
    assessment_year: str
    acknowledgement_number: str = Field(..., min_length=6, max_length=60)
    filed_date: Optional[str] = Field(None, max_length=30)

    @field_validator("assessment_year")
    @classmethod
    def check_assessment_year(cls, v: str) -> str:
        return validate_assessment_year(v)


class ManualRefundUpdateRequest(BaseModel):
    assessment_year: str
    status: str = Field(..., min_length=2, max_length=60)
    determined_amount: Optional[float] = Field(None, ge=0)
    ack_number: Optional[str] = Field(None, max_length=100)
    notes: Optional[str] = Field(None, max_length=500)

    @field_validator("assessment_year")
    @classmethod
    def check_assessment_year(cls, v: str) -> str:
        return validate_assessment_year(v)


class ITRStatusResponse(BaseModel):
    pan_number: Optional[str] = None
    assessment_year: str = Field(..., description="Assessment year in YYYY-YY format (e.g. '2026-27')")
    status: str
    acknowledgement_number: Optional[str] = None
    user_reported_ack: Optional[str] = None
    date_of_filing: Optional[str] = None
    submitted_at: Optional[str] = None
    verification_deadline: Optional[str] = None
    failure_reason: Optional[str] = None
    simulated: bool = False


class EVerifyRequest(BaseModel):
    otp: str = Field(..., description="6-digit Aadhaar OTP")
    pan_number: Optional[str] = None
    acknowledgement_number: Optional[str] = None
    assessment_year: str = Field(..., description="Assessment year in YYYY-YY format (e.g. '2026-27')")

    @field_validator("assessment_year")
    @classmethod
    def check_assessment_year(cls, v: str) -> str:
        return validate_assessment_year(v)


class PrefillDataResponse(BaseModel):
    pan: str
    gross_salary: float = 0
    deductions_80c: float = 0
    tds_deducted: float = 0
    interest_income: float = 0
    dividend_income: float = 0
    capital_gains: float = 0
    business_income: float = 0
    section_80d: float = 0
    employer_name: str = ""
    itr1_eligible: bool = True
    unsupported_reason: Optional[str] = None
    simulated: bool = False
    raw_sandbox_data: Optional[Dict[str, Any]] = None


class UsageStatsResponse(BaseModel):
    total_calls: int
    live_calls: int
    simulated_calls: int
    total_estimated_cost_inr: float
    unit_cost_estimate_inr: float = 0.90
    calls_by_endpoint: Dict[str, int]
    user_calls: int
    user_estimated_cost_inr: float
