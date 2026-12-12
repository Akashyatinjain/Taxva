"""
Tax slabs and statutory parameters for Indian Income Tax (Decimal arithmetic).
Supports Assessment Year 2026-27 (FY 2025-26) and Assessment Year 2025-26 (FY 2024-25).

Official Statutory Sources:
- Income Tax Department Tax Rates & Charts: https://incometaxindia.gov.in/Pages/charts-and-tables.aspx
- Finance Act, 2025 (effective 2025-04-01) & Finance (No. 2) Act, 2024 (effective 2024-04-01)
- Income-tax Act, 1961: First Schedule Part I, Section 115BAC, Section 87A, Section 16(ia), Section 80C/80D/80CCD/24(b)/288A/288B
"""

from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, Any, List

INF = Decimal("Infinity")

# --- AY 2026-27 (FY 2025-26) Slabs as per Finance Act 2025 / Budget 2025 ---
AY_2026_27_NEW_SLABS = [
    {"limit": 400000, "rate": Decimal("0.00")},
    {"limit": 800000, "rate": Decimal("0.05")},
    {"limit": 1200000, "rate": Decimal("0.10")},
    {"limit": 1600000, "rate": Decimal("0.15")},
    {"limit": 2000000, "rate": Decimal("0.20")},
    {"limit": 2400000, "rate": Decimal("0.25")},
    {"limit": float("inf"), "rate": Decimal("0.30")},
]

AY_2026_27_OLD_SLABS = [
    {"limit": 250000, "rate": Decimal("0.00")},
    {"limit": 500000, "rate": Decimal("0.05")},
    {"limit": 1000000, "rate": Decimal("0.20")},
    {"limit": float("inf"), "rate": Decimal("0.30")},
]

# --- AY 2025-26 (FY 2024-25) Slabs ---
AY_2025_26_NEW_SLABS = [
    {"limit": 300000, "rate": Decimal("0.00")},
    {"limit": 700000, "rate": Decimal("0.05")},
    {"limit": 1000000, "rate": Decimal("0.10")},
    {"limit": 1200000, "rate": Decimal("0.15")},
    {"limit": 1500000, "rate": Decimal("0.20")},
    {"limit": float("inf"), "rate": Decimal("0.30")},
]

AY_2025_26_OLD_SLABS = [
    {"limit": 250000, "rate": Decimal("0.00")},
    {"limit": 500000, "rate": Decimal("0.05")},
    {"limit": 1000000, "rate": Decimal("0.20")},
    {"limit": float("inf"), "rate": Decimal("0.30")},
]

RULES_BY_AY: Dict[str, Dict[str, Any]] = {
    "2026-27": {
        "financial_year": "2025-26",
        "rule_source": "Finance Act, 2025 (Sec 115BAC & First Schedule Part I, CBDT)",
        "effective_date": "2025-04-01",
        "new_regime": {
            "slabs": AY_2026_27_NEW_SLABS,
            "standard_deduction": 75000.0,
            "rebate_limit": 1200000.0,
            "max_rebate": 60000.0,
            "marginal_relief": True,
        },
        "old_regime": {
            "slabs": AY_2026_27_OLD_SLABS,
            "standard_deduction": 50000.0,
            "rebate_limit": 500000.0,
            "max_rebate": 12500.0,
            "marginal_relief": False,
            "max_80c": 150000.0,
            "max_home_loan": 200000.0,
            "max_80ccd1b": 50000.0,
            "max_80tta": 10000.0,
            "max_80ttb": 50000.0,
        },
        "cess_rate": 0.04,
    },
    "2025-26": {
        "financial_year": "2024-25",
        "rule_source": "Finance (No. 2) Act, 2024 (Sec 115BAC & First Schedule Part I, CBDT)",
        "effective_date": "2024-04-01",
        "new_regime": {
            "slabs": AY_2025_26_NEW_SLABS,
            "standard_deduction": 75000.0,
            "rebate_limit": 700000.0,
            "max_rebate": 25000.0,
            "marginal_relief": True,
        },
        "old_regime": {
            "slabs": AY_2025_26_OLD_SLABS,
            "standard_deduction": 50000.0,
            "rebate_limit": 500000.0,
            "max_rebate": 12500.0,
            "marginal_relief": False,
            "max_80c": 150000.0,
            "max_home_loan": 200000.0,
            "max_80ccd1b": 50000.0,
            "max_80tta": 10000.0,
            "max_80ttb": 50000.0,
        },
        "cess_rate": 0.04,
    },
}

DEFAULT_ASSESSMENT_YEAR = "2026-27"


class UnsupportedAssessmentYear(ValueError):
    """Raised when the requested assessment year is not supported by statutory rules."""
    pass


def get_supported_assessment_years() -> List[str]:
    """Returns sorted list of statutory assessment years supported by the tax engine."""
    return sorted(list(RULES_BY_AY.keys()))


def get_tax_rules(assessment_year: str = DEFAULT_ASSESSMENT_YEAR) -> Dict[str, Any]:
    """
    Returns the tax rules dictionary for the specified assessment year.
    Raises UnsupportedAssessmentYear if assessment_year is not supported.
    """
    if assessment_year not in RULES_BY_AY:
        supported = ", ".join(get_supported_assessment_years())
        raise UnsupportedAssessmentYear(
            f"Assessment year '{assessment_year}' is not supported. Supported: {supported}."
        )
    return RULES_BY_AY[assessment_year]


def calculate_tax_from_slabs_decimal(income: Decimal, slabs: List[Dict[str, Any]]) -> Decimal:
    """Computes slab tax progressively using Decimal arithmetic."""
    tax = Decimal("0")
    previous_limit = Decimal("0")

    for slab in slabs:
        raw_limit = slab["limit"]
        limit = INF if raw_limit == float("inf") else Decimal(str(raw_limit))
        rate = Decimal(str(slab["rate"]))
        if income > previous_limit:
            upper = income if limit == INF else min(income, limit)
            taxable_amount = max(Decimal("0"), upper - previous_limit)
            tax += taxable_amount * rate
            previous_limit = limit
        else:
            break

    return tax.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def calculate_tax_from_slabs(income: float, slabs: List[Dict[str, Any]]) -> float:
    """Computes slab tax progressively on taxable income (Decimal-backed float return)."""
    dec_income = max(Decimal("0"), Decimal(str(income or 0)))
    return float(calculate_tax_from_slabs_decimal(dec_income, slabs))
