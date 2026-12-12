"""
Lightweight pure-Python PDF 1.4 document generator (no native OS dependencies).
Generates readable financial reports (Tax Computation Summary, Income & Deduction
Summary, Preparation Report) and PayU GST Payment Receipts.
"""

from datetime import datetime, timezone
from typing import Iterable, Tuple


def _pdf_escape(text: str) -> str:
    safe = (
        text.replace("\u20b9", "Rs. ")
        .replace("—", "-")
        .replace("–", "-")
        .encode("latin-1", "replace")
        .decode("latin-1")
    )
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _build_pdf_document(pages_lines: list[list[Tuple[str, bool, int]]]) -> bytes:
    """
    Renders pages from lists of (line_text, is_bold, font_size) tuples using standard Helvetica Type1 fonts.
    """
    objects: list[bytes] = []

    def add_obj(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    font_regular_id = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    font_bold_id = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

    pages_placeholder_id = add_obj(b"")  # filled once page IDs exist
    page_ids: list[int] = []

    for lines in pages_lines:
        stream_cmds = ["BT"]
        y = 772
        for text, bold, size in lines:
            if y < 56:
                break
            font_tag = "/F2" if bold else "/F1"
            escaped = _pdf_escape(text)
            stream_cmds.append(f"{font_tag} {size} Tf")
            stream_cmds.append(f"1 0 0 1 48 {y} Tm ({escaped}) Tj")
            y -= max(14, size + 6)
        stream_cmds.append("ET")
        stream_bytes = "\n".join(stream_cmds).encode("latin-1", "replace")
        content_id = add_obj(
            f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream"
        )
        page_id = add_obj(
            f"<< /Type /Page /Parent {pages_placeholder_id} 0 R "
            f"/MediaBox [0 0 595 842] "
            f"/Resources << /Font << /F1 {font_regular_id} 0 R /F2 {font_bold_id} 0 R >> >> "
            f"/Contents {content_id} 0 R >>".encode("ascii")
        )
        page_ids.append(page_id)

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[pages_placeholder_id - 1] = (
        f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode("ascii")
    )
    catalog_id = add_obj(f"<< /Type /Catalog /Pages {pages_placeholder_id} 0 R >>".encode("ascii"))

    buf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets: list[int] = [0]
    for idx, body in enumerate(objects, start=1):
        offsets.append(len(buf))
        buf.extend(f"{idx} 0 obj\n".encode("ascii"))
        buf.extend(body)
        buf.extend(b"\nendobj\n")

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    buf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    buf.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(buf)


def _fmt_inr(val: float | int | None) -> str:
    n = float(val or 0.0)
    sign = "-" if n < 0 else ""
    return f"{sign}Rs. {abs(n):,.2f}"


def generate_tax_summary_pdf(
    *,
    report_title: str,
    taxpayer_name: str,
    pan: str,
    assessment_year: str,
    itr_type: str,
    selected_regime: str,
    profile_data: dict,
    old_regime: dict,
    new_regime: dict,
    filing_status: str,
    ack_number: str | None = None,
    is_simulated: bool = False,
) -> bytes:
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    active = new_regime if selected_regime == "new" else old_regime
    taxes_paid = (
        float(profile_data.get("tds_deducted") or 0.0)
        + float(profile_data.get("tcs_paid") or 0.0)
        + float(profile_data.get("advance_tax_paid") or 0.0)
        + float(profile_data.get("self_assessment_tax") or 0.0)
    )
    net_refund = taxes_paid - float(active.get("total_tax") or 0.0)

    lines: list[Tuple[str, bool, int]] = [
        ("TAXVA BUSINESS SOLUTION PRIVATE LIMITED", True, 14),
        (report_title, True, 12),
        (f"Generated: {now_str} | Assessment Year: {assessment_year}", False, 9),
        ("-" * 82, False, 9),
        ("TAXPAYER DETAILS", True, 11),
        (f"Name: {taxpayer_name or 'Taxpayer'}", False, 10),
        (f"PAN: {pan or 'Not provided'}   |   Return Form: {itr_type}   |   Regime: {selected_regime.upper()}", False, 10),
        (f"Filing Status: {filing_status}" + (f"   |   Ack: {ack_number}" if ack_number else ""), False, 10),
        ("-" * 82, False, 9),
        ("INCOME & DEDUCTIONS SUMMARY", True, 11),
        (f"Gross Salary: {_fmt_inr(profile_data.get('gross_salary'))}", False, 10),
        (f"Salary Exemptions u/s 10 (HRA etc.): {_fmt_inr(profile_data.get('salary_exemptions'))}", False, 10),
        (f"Interest & Dividend & Other Income: {_fmt_inr(float(profile_data.get('interest_income') or 0) + float(profile_data.get('dividend_income') or 0) + float(profile_data.get('other_income') or 0) + float(profile_data.get('house_property_income') or 0))}", False, 10),
        (f"Section 80C Deductions: {_fmt_inr(profile_data.get('deductions_80c'))}   |   Section 80D: {_fmt_inr(profile_data.get('deductions_80d'))}", False, 10),
        (f"Home Loan Interest u/s 24(b): {_fmt_inr(profile_data.get('home_loan_interest'))}", False, 10),
        (f"NPS 80CCD(1B): {_fmt_inr(profile_data.get('nps_80ccd1b'))}   |   Employer NPS 80CCD(2): {_fmt_inr(profile_data.get('employer_nps_80ccd2'))}", False, 10),
        ("-" * 82, False, 9),
        ("REGIME COMPARISON (STATUTORY DECIMAL ENGINE)", True, 11),
        (f"New Regime (Sec 115BAC) — Taxable: {_fmt_inr(new_regime.get('taxable_income'))}  |  Total Tax: {_fmt_inr(new_regime.get('total_tax'))}", False, 10),
        (f"  Standard Deduction: {_fmt_inr(new_regime.get('standard_deduction'))} | Rebate 87A: {_fmt_inr(new_regime.get('rebate_87a'))} | Cess 4%: {_fmt_inr(new_regime.get('cess'))}", False, 9),
        (f"Old Regime — Taxable: {_fmt_inr(old_regime.get('taxable_income'))}  |  Total Tax: {_fmt_inr(old_regime.get('total_tax'))}", False, 10),
        (f"  Total Deductions: {_fmt_inr(old_regime.get('total_deductions'))} | Rebate 87A: {_fmt_inr(old_regime.get('rebate_87a'))} | Cess 4%: {_fmt_inr(old_regime.get('cess'))}", False, 9),
        ("-" * 82, False, 9),
        ("TAXES PAID & NET POSITION", True, 11),
        (f"TDS: {_fmt_inr(profile_data.get('tds_deducted'))} | TCS: {_fmt_inr(profile_data.get('tcs_paid'))} | Adv/Self-Assmt: {_fmt_inr(float(profile_data.get('advance_tax_paid') or 0) + float(profile_data.get('self_assessment_tax') or 0))}", False, 10),
        (
            f"Estimated {'Refund Due' if net_refund >= 0 else 'Net Tax Payable'}: {_fmt_inr(abs(net_refund))}",
            True,
            11,
        ),
        (f"Rule Reference: {active.get('rule_source', 'Income-tax Act, 1961')}", False, 8),
        ("-" * 82, False, 9),
        (
            "NOTICE: Preparation summary generated by TAXVA. "
            + ("Contains simulated/demo verification state; verify before portal submission." if is_simulated else "Review figures on incometax.gov.in prior to e-filing."),
            False,
            8,
        ),
    ]
    return _build_pdf_document([lines])


def generate_payment_receipt_pdf(
    *,
    receipt_number: str,
    txnid: str,
    customer_name: str,
    customer_email: str,
    assessment_year: str,
    productinfo: str,
    amount: float,
    base_amount: float | None,
    discount_amount: float | None,
    gst_amount: float | None,
    status: str,
    mihpayid: str | None,
    payment_mode: str | None,
    created_at: str,
    is_live: bool,
) -> bytes:
    lines: list[Tuple[str, bool, int]] = [
        ("TAXVA BUSINESS SOLUTION PRIVATE LIMITED", True, 14),
        ("SERVICE PAYMENT RECEIPT", True, 12),
        ("-" * 82, False, 9),
        (f"Receipt Number: {receipt_number}", True, 10),
        (f"Transaction ID: {txnid}   |   Status: {status.upper()}", False, 10),
        (f"Gateway Reference: {mihpayid or 'Pending / Test'}   |   Mode: {payment_mode or 'PayU'}", False, 10),
        (f"Environment: {'Live Production' if is_live else 'PayU Sandbox / Test Mode'}", False, 10),
        (f"Timestamp: {created_at}", False, 10),
        ("-" * 82, False, 9),
        ("BILLED TO", True, 11),
        (f"Name: {customer_name or 'Taxpayer'}", False, 10),
        (f"Email: {customer_email}", False, 10),
        (f"Service: {productinfo} (AY {assessment_year})", False, 10),
        ("-" * 82, False, 9),
        ("FEE BREAKDOWN (SERVICE FEE ONLY - NOT GOVERNMENT TAX CHALLAN)", True, 10),
        (f"Base Plan Fee: {_fmt_inr(base_amount)}" if base_amount is not None else "Base Plan Fee: Included", False, 10),
        (f"Platform Discount: -{_fmt_inr(discount_amount)}" if discount_amount else "Platform Discount: Rs. 0.00", False, 10),
        (f"GST (18%): {_fmt_inr(gst_amount)}" if gst_amount is not None else "GST: Included in total", False, 10),
        (f"Total Paid (INR): {_fmt_inr(amount)}", True, 12),
        ("-" * 82, False, 9),
        ("This receipt covers TAXVA platform preparation & assistance fees only. Statutory tax liabilities must be paid on incometax.gov.in.", False, 8),
    ]
    return _build_pdf_document([lines])
