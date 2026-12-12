from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import Annotated, Literal
from .calculator import AgeGroup, ResidentialStatus, compute_regimes
from app.core.assessment_year import validate_assessment_year
from app.main_limiter import rate_limit_dep

router = APIRouter(prefix="/api/tax", tags=["tax"])

Amount = Annotated[float, Field(ge=0, le=1_000_000_000_000, allow_inf_nan=False)]


class TaxComputationRequest(BaseModel):
    gross_salary: Amount
    standard_deduction: float = 75000.0
    chapter_vi_a_deductions: Amount = 0.0
    total_tax_deducted: Amount = 0.0
    other_income: Amount = 0.0
    interest_income: Amount = 0.0
    home_loan_interest: Amount = 0.0
    salary_exemptions: Amount = 0.0
    nps_deduction: Amount = 0.0
    employer_nps_80ccd2: Amount = 0.0
    medical_deduction: Amount = 0.0
    donations_80g: Amount = 0.0
    interest_deduction: Amount = 0.0
    age_group: AgeGroup = "below60"
    residential_status: ResidentialStatus = "resident"
    assessment_year: str = Field(..., description="Assessment year in YYYY-YY format, e.g. '2026-27'")


class HraCalculationRequest(BaseModel):
    basic_salary: Amount
    da: Amount = 0.0
    hra_received: Amount
    rent_paid: Amount
    city_tier: Literal["metro", "non_metro"] = "metro"


@router.post("/compute-direct", dependencies=[Depends(rate_limit_dep(45, 60))])
async def compute_tax_endpoint(request: TaxComputationRequest):
    try:
        ay = validate_assessment_year(request.assessment_year)
        result = compute_regimes(
            gross_salary=request.gross_salary,
            other_income=request.other_income + request.interest_income,
            deductions_80c=request.chapter_vi_a_deductions,
            home_loan_interest=request.home_loan_interest,
            tds_deducted=request.total_tax_deducted,
            assessment_year=ay,
            age_group=request.age_group,
            salary_exemptions=request.salary_exemptions,
            deductions_80d=request.medical_deduction,
            nps_80ccd1b=request.nps_deduction,
            employer_nps_80ccd2=request.employer_nps_80ccd2,
            donations_80g=request.donations_80g,
            interest_80tta=request.interest_deduction,
            interest_income=request.interest_income,
            residential_status=request.residential_status,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.post("/calculate-hra", dependencies=[Depends(rate_limit_dep(60, 60))])
async def calculate_hra_exemption(request: HraCalculationRequest):
    """Statutory HRA exemption u/s 10(13A) read with Rule 2A (Old Regime only)."""
    salary_base = request.basic_salary + request.da
    percent_limit = salary_base * (0.50 if request.city_tier == "metro" else 0.40)
    excess_rent = max(0.0, request.rent_paid - (0.10 * salary_base))
    exempt = min(request.hra_received, percent_limit, excess_rent)
    taxable_hra = max(0.0, request.hra_received - exempt)
    return {
        "actual_hra": round(request.hra_received, 2),
        "percent_salary_limit": round(percent_limit, 2),
        "rent_over_ten_percent": round(excess_rent, 2),
        "exempt_hra": round(exempt, 2),
        "taxable_hra": round(taxable_hra, 2),
        "regime_note": "HRA exemption under Section 10(13A) is available only under the Old Tax Regime.",
    }
