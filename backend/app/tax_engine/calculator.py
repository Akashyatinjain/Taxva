"""
Tax Calculator Engine for Indian Income Tax (Decimal-backed statutory calculations).
Provides unified calculation for Old Regime and New Regime with Assessment Year,
age bracket, residential status, deductions, surcharge, marginal relief, cess,
and Section 288A/288B rounding metadata.
"""

from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, Any, Literal
from .slabs import (
    get_tax_rules,
    calculate_tax_from_slabs_decimal,
    DEFAULT_ASSESSMENT_YEAR,
)

AgeGroup = Literal["below60", "senior", "super"]
ResidentialStatus = Literal["resident", "rnor", "nri"]

NEW_SURCHARGE_BANDS = (
    (Decimal("5000000"), Decimal("0.10")),
    (Decimal("10000000"), Decimal("0.15")),
    (Decimal("20000000"), Decimal("0.25")),
)
OLD_SURCHARGE_BANDS = (*NEW_SURCHARGE_BANDS, (Decimal("50000000"), Decimal("0.37")))

TWO_DEC = Decimal("0.01")
TEN = Decimal("10")
ZERO = Decimal("0")


def _dec(val: float | int | Decimal | None, *, clamp_non_negative: bool = True) -> Decimal:
    if val is None:
        return ZERO
    d = Decimal(str(val))
    return max(ZERO, d) if clamp_non_negative else d


def _round2(val: Decimal) -> Decimal:
    return val.quantize(TWO_DEC, rounding=ROUND_HALF_UP)


def _round_ten(val: Decimal) -> float:
    """Indian Income-tax Act Sec 288A/288B rounding to nearest multiple of ₹10."""
    if val <= ZERO:
        return 0.0
    rounded = (val / TEN).quantize(Decimal("1"), rounding=ROUND_HALF_UP) * TEN
    return float(rounded)


def surcharge_on_ordinary_income(
    taxable_income: Decimal | float,
    tax: Decimal | float,
    slabs: list[dict[str, Any]],
    bands: tuple[tuple[Decimal, Decimal], ...],
) -> tuple[Decimal, Decimal]:
    """Apply the current surcharge band and compute marginal relief at threshold."""
    inc = _dec(taxable_income)
    base_tax = _dec(tax)
    previous_rate = ZERO
    surcharge = ZERO
    relief = ZERO

    for threshold, rate in bands:
        if inc <= threshold:
            break
        boundary_tax = calculate_tax_from_slabs_decimal(threshold, slabs) * (Decimal("1") + previous_rate)
        previous_rate = rate
        nominal_surcharge = _round2(base_tax * rate)
        excess_over_boundary = max(ZERO, base_tax + nominal_surcharge - boundary_tax - (inc - threshold))
        relief = _round2(min(nominal_surcharge, excess_over_boundary))
        surcharge = _round2(nominal_surcharge - relief)

    return surcharge, relief


def calculate_old_regime(
    gross_salary: float,
    d80c: float = 0.0,
    home_loan_interest: float = 0.0,
    other_income: float = 0.0,
    assessment_year: str = DEFAULT_ASSESSMENT_YEAR,
    *,
    age_group: AgeGroup = "below60",
    salary_exemptions: float = 0.0,
    additional_deductions: float = 0.0,
    professional_tax: float = 0.0,
    d80d: float = 0.0,
    nps_80ccd1b: float = 0.0,
    employer_nps_80ccd2: float = 0.0,
    d80g: float = 0.0,
    interest_80tta: float = 0.0,
    interest_income: float = 0.0,
    residential_status: ResidentialStatus = "resident",
    tds_deducted: float = 0.0,
) -> Dict[str, Any]:
    """Computes tax under the Old Tax Regime for a given Assessment Year."""
    ay_rules = get_tax_rules(assessment_year)
    rules = ay_rules["old_regime"]
    cess_rate = _dec(ay_rules["cess_rate"])

    g_salary = _dec(gross_salary)
    o_income = _dec(other_income)
    sal_exempt = min(g_salary, _dec(salary_exemptions))
    prof_tax = min(max(ZERO, g_salary - sal_exempt), _dec(professional_tax), Decimal("5000"))

    std_ded_cap = _dec(rules["standard_deduction"])
    standard_deduction = min(max(ZERO, g_salary - sal_exempt - prof_tax), std_ded_cap)

    capped_80c = min(_dec(d80c), _dec(rules.get("max_80c", 150000.0)))
    capped_home_loan = min(_dec(home_loan_interest), _dec(rules.get("max_home_loan", 200000.0)))

    # Extended itemized Chapter VI-A deductions
    max_80d = Decimal("100000") if age_group in ("senior", "super") else Decimal("50000")
    capped_80d = min(_dec(d80d), max_80d)
    capped_nps_1b = min(_dec(nps_80ccd1b), _dec(rules.get("max_80ccd1b", 50000.0)))
    capped_nps_2 = min(_dec(employer_nps_80ccd2), _round2(g_salary * Decimal("0.10")))
    capped_80g = _dec(d80g)
    max_interest_ded = _dec(rules.get("max_80ttb", 50000.0) if age_group != "below60" else rules.get("max_80tta", 10000.0))
    interest_pool = _dec(interest_income) if interest_income > 0 else o_income
    capped_80tta = min(_dec(interest_80tta), interest_pool, max_interest_ded) if _dec(interest_80tta) > ZERO else ZERO

    extra_ded = _dec(additional_deductions)
    total_chapter_via = (
        capped_80c
        + capped_80d
        + capped_nps_1b
        + capped_nps_2
        + capped_80g
        + capped_80tta
        + extra_ded
    )
    total_deductions = standard_deduction + sal_exempt + prof_tax + capped_home_loan + total_chapter_via

    gross_total_income = g_salary + o_income
    taxable_income = max(ZERO, gross_total_income - total_deductions)

    slabs = list(rules["slabs"])
    if age_group != "below60":
        limit = 300_000 if age_group == "senior" else 500_000
        remaining = [s for s in slabs if s["limit"] > limit]
        slabs = [{"limit": limit, "rate": Decimal("0.00")}, *remaining]

    slab_tax = calculate_tax_from_slabs_decimal(taxable_income, slabs)

    # Section 87A Rebate (resident individuals only)
    rebate_limit = _dec(rules.get("rebate_limit", 500000.0))
    max_rebate = _dec(rules.get("max_rebate", 12500.0))
    rebate_87a = ZERO
    if residential_status == "resident" and taxable_income <= rebate_limit:
        rebate_87a = min(slab_tax, max_rebate)

    tax_after_rebate = max(ZERO, slab_tax - rebate_87a)
    marginal_relief = ZERO
    tax_liability = tax_after_rebate

    surcharge, surcharge_relief = surcharge_on_ordinary_income(
        taxable_income, tax_liability, slabs, OLD_SURCHARGE_BANDS
    )
    cess = _round2((tax_liability + surcharge) * cess_rate)
    total_tax = _round2(tax_liability + surcharge + cess)

    itr1_eligible = gross_total_income <= Decimal("5000000") and residential_status == "resident"
    surcharge_applicable = taxable_income > Decimal("5000000")
    warnings = []
    if gross_total_income > Decimal("5000000"):
        warnings.append(
            f"Gross income (₹{float(gross_total_income):,.0f}) exceeds ₹50 Lakh statutory limit for ITR-1 (Sahaj). File ITR-2 or ITR-3."
        )
    if residential_status != "resident":
        warnings.append("Section 87A rebate is restricted to resident individuals; non-residents must verify ITR-2 eligibility.")
    if surcharge_applicable:
        warnings.append("Surcharge is estimated for income taxed at ordinary slab rates.")

    t_paid = _dec(tds_deducted)
    return {
        "gross_income": float(gross_total_income),
        "salary_exemptions": float(sal_exempt),
        "professional_tax": float(prof_tax),
        "standard_deduction": float(standard_deduction),
        "deductions_80c": float(capped_80c),
        "deductions_80d": float(capped_80d),
        "nps_80ccd1b": float(capped_nps_1b),
        "employer_nps_80ccd2": float(capped_nps_2),
        "donations_80g": float(capped_80g),
        "interest_80tta": float(capped_80tta),
        "home_loan_interest": float(capped_home_loan),
        "total_deductions": float(total_deductions),
        "taxable_income": float(taxable_income),
        "rounded_taxable_income": _round_ten(taxable_income),
        "slab_tax": float(slab_tax),
        "rebate_87a": float(rebate_87a),
        "marginal_relief": float(marginal_relief),
        "tax_liability": float(tax_liability),
        "surcharge": float(surcharge),
        "surcharge_marginal_relief": float(surcharge_relief),
        "cess": float(cess),
        "total_tax": float(total_tax),
        "rounded_total_tax": _round_ten(total_tax),
        "taxes_paid": float(t_paid),
        "refund_or_payable": float(_round2(t_paid - total_tax)),
        "assessment_year": assessment_year,
        "financial_year": ay_rules["financial_year"],
        "rule_source": ay_rules["rule_source"],
        "effective_date": ay_rules["effective_date"],
        "regime": "old",
        "itr1_eligible": itr1_eligible,
        "surcharge_applicable": surcharge_applicable,
        "warnings": warnings,
    }


def calculate_new_regime(
    gross_salary: float,
    other_income: float = 0.0,
    assessment_year: str = DEFAULT_ASSESSMENT_YEAR,
    *,
    employer_nps_80ccd2: float = 0.0,
    residential_status: ResidentialStatus = "resident",
    tds_deducted: float = 0.0,
) -> Dict[str, Any]:
    """
    Computes tax under the New Tax Regime (Section 115BAC) for a given Assessment Year.
    Includes Section 16(ia) standard deduction, Section 80CCD(2) employer NPS,
    Section 87A rebate and Section 87A marginal relief (for residents).
    """
    ay_rules = get_tax_rules(assessment_year)
    rules = ay_rules["new_regime"]
    cess_rate = _dec(ay_rules["cess_rate"])

    g_salary = _dec(gross_salary)
    o_income = _dec(other_income)

    standard_deduction = min(g_salary, _dec(rules["standard_deduction"]))
    # Section 80CCD(2) employer NPS allowed in New Regime (up to 14% private/gov limit)
    capped_nps_2 = min(_dec(employer_nps_80ccd2), _round2(g_salary * Decimal("0.14")))
    total_deductions = standard_deduction + capped_nps_2

    gross_total_income = g_salary + o_income
    taxable_income = max(ZERO, gross_total_income - total_deductions)

    slab_tax = calculate_tax_from_slabs_decimal(taxable_income, rules["slabs"])

    rebate_limit = _dec(rules.get("rebate_limit", 1200000.0))
    max_rebate = _dec(rules.get("max_rebate", 60000.0))
    has_marginal_relief = rules.get("marginal_relief", True)

    rebate_87a = ZERO
    marginal_relief = ZERO

    if residential_status == "resident":
        if taxable_income <= rebate_limit:
            rebate_87a = min(slab_tax, max_rebate)
            tax_liability = max(ZERO, slab_tax - rebate_87a)
        else:
            tax_liability = slab_tax
            if has_marginal_relief:
                excess_income = taxable_income - rebate_limit
                if slab_tax > excess_income:
                    marginal_relief = _round2(slab_tax - excess_income)
                    tax_liability = excess_income
    else:
        tax_liability = slab_tax

    surcharge, surcharge_relief = surcharge_on_ordinary_income(
        taxable_income, tax_liability, rules["slabs"], NEW_SURCHARGE_BANDS
    )
    cess = _round2((tax_liability + surcharge) * cess_rate)
    total_tax = _round2(tax_liability + surcharge + cess)

    itr1_eligible = gross_total_income <= Decimal("5000000") and residential_status == "resident"
    surcharge_applicable = taxable_income > Decimal("5000000")
    warnings = []
    if gross_total_income > Decimal("5000000"):
        warnings.append(
            f"Gross income (₹{float(gross_total_income):,.0f}) exceeds ₹50 Lakh statutory limit for ITR-1 (Sahaj). File ITR-2 or ITR-3."
        )
    if residential_status != "resident":
        warnings.append("Section 87A rebate is not available to non-resident taxpayers; verify ITR-2 eligibility.")
    if surcharge_applicable:
        warnings.append("Surcharge is estimated for income taxed at ordinary slab rates.")

    t_paid = _dec(tds_deducted)
    return {
        "gross_income": float(gross_total_income),
        "salary_exemptions": 0.0,
        "professional_tax": 0.0,
        "standard_deduction": float(standard_deduction),
        "employer_nps_80ccd2": float(capped_nps_2),
        "total_deductions": float(total_deductions),
        "taxable_income": float(taxable_income),
        "rounded_taxable_income": _round_ten(taxable_income),
        "slab_tax": float(slab_tax),
        "rebate_87a": float(rebate_87a),
        "marginal_relief": float(marginal_relief),
        "tax_liability": float(tax_liability),
        "surcharge": float(surcharge),
        "surcharge_marginal_relief": float(surcharge_relief),
        "cess": float(cess),
        "total_tax": float(total_tax),
        "rounded_total_tax": _round_ten(total_tax),
        "taxes_paid": float(t_paid),
        "refund_or_payable": float(_round2(t_paid - total_tax)),
        "assessment_year": assessment_year,
        "financial_year": ay_rules["financial_year"],
        "rule_source": ay_rules["rule_source"],
        "effective_date": ay_rules["effective_date"],
        "regime": "new",
        "itr1_eligible": itr1_eligible,
        "surcharge_applicable": surcharge_applicable,
        "warnings": warnings,
    }


def _build_regime_explanation(
    old_res: Dict[str, Any],
    new_res: Dict[str, Any],
    recommended: str,
    savings: Decimal,
    tds_deducted: float,
) -> Dict[str, Any]:
    diff_str = f"₹{float(savings):,.0f}"
    unavailable_in_new = []
    if old_res["salary_exemptions"] > 0:
        unavailable_in_new.append("HRA & salary exemptions u/s 10")
    if old_res["deductions_80c"] > 0:
        unavailable_in_new.append("Section 80C")
    if old_res["deductions_80d"] > 0:
        unavailable_in_new.append("Section 80D")
    if old_res["home_loan_interest"] > 0:
        unavailable_in_new.append("Home loan interest u/s 24(b)")
    if old_res["nps_80ccd1b"] > 0:
        unavailable_in_new.append("NPS Sec 80CCD(1B)")

    if recommended == "new":
        if savings == ZERO:
            reason = f"Both regimes result in identical tax liability (₹{new_res['total_tax']:,.0f}); New Regime is the default statutory regime."
        else:
            reason = (
                f"New Tax Regime (Sec 115BAC) saves {diff_str} compared to Old Regime because "
                f"higher standard deduction (₹{new_res['standard_deduction']:,.0f}) and lower slab rates "
                "outweigh eligible Chapter VI-A deductions."
            )
    else:
        reason = (
            f"Old Tax Regime saves {diff_str} compared to New Regime because total eligible exemptions and deductions "
            f"(₹{old_res['total_deductions']:,.0f}) reduce your taxable income below the New Regime break-even point."
        )

    return {
        "recommended_regime": recommended,
        "savings": float(savings),
        "reason": reason,
        "unavailable_in_new": unavailable_in_new,
        "eligible_to_switch": True,
        "tds_applied": float(_dec(tds_deducted)),
    }


def compute_regimes(
    gross_salary: float,
    other_income: float = 0.0,
    deductions_80c: float = 0.0,
    home_loan_interest: float = 0.0,
    tds_deducted: float = 0.0,
    assessment_year: str = DEFAULT_ASSESSMENT_YEAR,
    *,
    age_group: AgeGroup = "below60",
    salary_exemptions: float = 0.0,
    additional_deductions: float = 0.0,
    professional_tax: float = 0.0,
    deductions_80d: float = 0.0,
    nps_80ccd1b: float = 0.0,
    employer_nps_80ccd2: float = 0.0,
    donations_80g: float = 0.0,
    interest_80tta: float = 0.0,
    interest_income: float = 0.0,
    residential_status: ResidentialStatus = "resident",
) -> Dict[str, Any]:
    """Computes tax under both Old and New regimes and provides regime comparison and explanation."""
    old_res = calculate_old_regime(
        gross_salary=gross_salary,
        d80c=deductions_80c,
        home_loan_interest=home_loan_interest,
        other_income=other_income,
        assessment_year=assessment_year,
        age_group=age_group,
        salary_exemptions=salary_exemptions,
        additional_deductions=additional_deductions,
        professional_tax=professional_tax,
        d80d=deductions_80d,
        nps_80ccd1b=nps_80ccd1b,
        employer_nps_80ccd2=employer_nps_80ccd2,
        d80g=donations_80g,
        interest_80tta=interest_80tta,
        interest_income=interest_income,
        residential_status=residential_status,
        tds_deducted=tds_deducted,
    )

    new_res = calculate_new_regime(
        gross_salary=gross_salary,
        other_income=other_income,
        assessment_year=assessment_year,
        employer_nps_80ccd2=employer_nps_80ccd2,
        residential_status=residential_status,
        tds_deducted=tds_deducted,
    )

    old_total = _dec(old_res["total_tax"])
    new_total = _dec(new_res["total_tax"])
    recommended = "new" if new_total <= old_total else "old"
    tax_savings = abs(old_total - new_total)
    best_tax = min(old_total, new_total)
    t_paid = _dec(tds_deducted)
    refund = t_paid - best_tax

    combined_warnings = list(dict.fromkeys([*old_res["warnings"], *new_res["warnings"]]))
    explanation = _build_regime_explanation(old_res, new_res, recommended, tax_savings, tds_deducted)

    return {
        "old_regime": old_res,
        "new_regime": new_res,
        "recommendation": {
            "regime": recommended,
            "savings": float(_round2(tax_savings)),
            "refund": float(_round2(refund)),
            "best_tax": float(_round2(best_tax)),
        },
        "explanation": explanation,
        "assessment_year": assessment_year,
        "financial_year": old_res["financial_year"],
        "rule_source": old_res["rule_source"],
        "effective_date": old_res["effective_date"],
        "itr1_eligible": old_res["itr1_eligible"] and new_res["itr1_eligible"],
        "warnings": combined_warnings,
    }


def compute_taxes(
    gross_salary: float,
    standard_deduction: float = 75000.0,
    chapter_vi_a_deductions: float = 0.0,
    tds: float = 0.0,
    assessment_year: str = DEFAULT_ASSESSMENT_YEAR,
) -> Dict[str, Any]:
    """Legacy helper function mapped to unified compute_regimes."""
    return compute_regimes(
        gross_salary=gross_salary,
        deductions_80c=chapter_vi_a_deductions,
        tds_deducted=tds,
        assessment_year=assessment_year,
    )
