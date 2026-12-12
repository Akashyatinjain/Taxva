"""
Parsers for additional supporting Indian income tax documents:
- Form 26AS (Annual Tax Statement)
- Salary Slips
- Capital Gains Statements (CSV / PDF summary)
- AIS / TIS JSON, CSV, and PDF statements
"""

import csv
import io
import json
import re
from typing import Any
from .form16 import extract_raw_text_from_pdf, parse_inr_amount


def parse_supporting_pdf(pdf_path: str, doc_type: str, password: str | None = None) -> dict[str, Any]:
    text, err = extract_raw_text_from_pdf(pdf_path, password=password)
    if err:
        return {"error": err, "message": "Password required or incorrect for this supporting PDF."}

    pan_match = re.search(r"\b[A-Z]{3}P[A-Z][0-9]{4}[A-Z]\b", text)
    pan = pan_match.group(0) if pan_match else ""
    warnings: list[str] = []

    if doc_type == "Form26AS":
        total_tds_match = re.search(
            r"(?:Total\s*Tax\s*Deducted|Total\s*TDS\s*Deposited|Amount\s*Deposited)[\s\S]{0,80}?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{4,}(?:\.\d{1,2})?)",
            text,
            re.IGNORECASE,
        )
        tds_val = parse_inr_amount(total_tds_match.group(1)) if total_tds_match else 0.0
        gross_match = re.search(
            r"(?:Total\s*Amount\s*Paid\s*/\s*Credited|Gross\s*Amount\s*Paid)[\s\S]{0,80}?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{5,}(?:\.\d{1,2})?)",
            text,
            re.IGNORECASE,
        )
        gross_val = parse_inr_amount(gross_match.group(1)) if gross_match else 0.0
        if tds_val == 0 and gross_val == 0:
            warnings.append("Could not auto-detect Part A TDS totals in Form 26AS; verify figures in Review.")
        return {
            "document_type": "Form26AS",
            "pan": pan,
            "gross_salary": gross_val,
            "tds_deducted": tds_val,
            "deductions_80c": 0.0,
            "employer_name": "Form 26AS Summary",
            "confidence_score": 0.7 if tds_val > 0 else 0.2,
            "validation_warnings": warnings,
        }

    if doc_type == "CapitalGains":
        stcg_match = re.search(
            r"(?:Short\s*Term\s*Capital\s*Gain|STCG)[\s\S]{0,60}?(-?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?)",
            text,
            re.IGNORECASE,
        )
        ltcg_match = re.search(
            r"(?:Long\s*Term\s*Capital\s*Gain|LTCG)[\s\S]{0,60}?(-?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?)",
            text,
            re.IGNORECASE,
        )
        stcg = parse_inr_amount(stcg_match.group(1)) if stcg_match else 0.0
        ltcg = parse_inr_amount(ltcg_match.group(1)) if ltcg_match else 0.0
        if stcg == 0 and ltcg == 0:
            warnings.append("STCG/LTCG totals were not detected automatically; review broker report totals.")
        return {
            "document_type": "CapitalGains",
            "pan": pan,
            "capital_gains": stcg + ltcg,
            "short_term_capital_gains": stcg,
            "long_term_capital_gains": ltcg,
            "gross_salary": 0.0,
            "tds_deducted": 0.0,
            "deductions_80c": 0.0,
            "employer_name": "Broker Capital Gains Statement",
            "confidence_score": 0.65 if (stcg or ltcg) else 0.2,
            "validation_warnings": warnings,
        }

    # SalarySlip or generic supporting doc
    gross_m = re.search(
        r"(?:Gross\s*Earnings|Total\s*Earnings|Gross\s*Salary)[\s\S]{0,50}?(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?)",
        text,
        re.IGNORECASE,
    )
    tds_m = re.search(
        r"(?:Income\s*Tax|TDS\s*Deducted)[\s\S]{0,40}?(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?)",
        text,
        re.IGNORECASE,
    )
    return {
        "document_type": doc_type,
        "pan": pan,
        "gross_salary": parse_inr_amount(gross_m.group(1)) if gross_m else 0.0,
        "tds_deducted": parse_inr_amount(tds_m.group(1)) if tds_m else 0.0,
        "deductions_80c": 0.0,
        "employer_name": f"{doc_type} Document",
        "confidence_score": 0.6 if (gross_m or tds_m) else 0.25,
        "validation_warnings": warnings,
    }


def _categorize_ais_label(raw: str) -> str:
    low = raw.lower()
    if any(k in low for k in ("salary", "192")):
        return "salary"
    if any(k in low for k in ("dividend", "194 ", "194k")):
        return "dividend"
    if any(k in low for k in ("interest", "194a", "savings", "deposit", "fd")):
        return "interest"
    if any(k in low for k in ("sale of securities", "mutual fund", "share", "equity", "capital gain", "sft-017", "sft-018")):
        return "capital_gains"
    if any(k in low for k in ("tds", "tcs", "tax deducted", "tax collected")):
        return "tds_tcs"
    if any(k in low for k in ("refund", "demand")):
        return "refund_demand"
    if any(k in low for k in ("high value", "sft", "credit card", "property", "cash")):
        return "high_value"
    return "other"


def parse_ais_payload(raw_bytes: bytes, filename: str, password: str | None = None) -> list[dict[str, Any]]:
    """
    Parses user-uploaded official AIS/TIS/26AS files (JSON, CSV, or text PDF) into structured records.
    Never generates artificial records.
    """
    ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    items: list[dict[str, Any]] = []

    if ext == "json":
        parsed = json.loads(raw_bytes.decode("utf-8"))
        # Official ITD AIS JSON variants often carry sections or lists under keys like
        # tdsTcsDetails / sftDetails / salaryDetails / taxPayments / aisData / items
        def walk(node: Any, hint: str = ""):
            if isinstance(node, list):
                for entry in node:
                    walk(entry, hint)
            elif isinstance(node, dict):
                # Detect leaf transaction objects cleanly
                amt = (
                    node.get("reportedAmount")
                    or node.get("amount")
                    or node.get("reported_value")
                    or node.get("grossAmount")
                    or node.get("transactionAmount")
                )
                tds = node.get("tdsAmount") or node.get("taxDeducted") or node.get("tds") or 0
                desc = (
                    node.get("informationDescription")
                    or node.get("description")
                    or node.get("category")
                    or node.get("section")
                    or hint
                )
                if amt is not None or tds:
                    desc_str = str(desc or "AIS Line Item")[:250]
                    items.append({
                        "category": _categorize_ais_label(f"{hint} {desc_str}"),
                        "description": desc_str,
                        "source_name": str(node.get("informationSource") or node.get("deductorName") or node.get("source") or ""),
                        "reported_amount": parse_inr_amount(amt),
                        "processed_amount": parse_inr_amount(node.get("processedAmount") or node.get("modifiedAmount") or amt),
                        "tds_amount": parse_inr_amount(tds),
                        "transaction_date": str(node.get("transactionDate") or node.get("date") or "")[:30] or None,
                        "raw_json": json.dumps(node)[:2000],
                    })
                    return
                for k, v in node.items():
                    walk(v, str(k))

        walk(parsed)
        return items

    if ext == "csv":
        text = raw_bytes.decode("utf-8-sig", errors="replace")
        reader = csv.DictReader(io.StringIO(text))
        for row in reader:
            lowered = {str(k).strip().lower(): v for k, v in row.items() if k}
            desc = (
                lowered.get("description")
                or lowered.get("information description")
                or lowered.get("category")
                or lowered.get("particulars")
                or "CSV Entry"
            )
            amt = (
                lowered.get("reported amount")
                or lowered.get("reported_amount")
                or lowered.get("amount")
                or lowered.get("gross amount")
                or 0
            )
            proc = lowered.get("processed amount") or lowered.get("modified amount") or amt
            tds = lowered.get("tds") or lowered.get("tds amount") or lowered.get("tax deducted") or 0
            src = lowered.get("source") or lowered.get("information source") or lowered.get("deductor") or ""
            dt = lowered.get("date") or lowered.get("transaction date") or None
            items.append({
                "category": _categorize_ais_label(str(desc)),
                "description": str(desc)[:250],
                "source_name": str(src)[:195] or None,
                "reported_amount": parse_inr_amount(amt),
                "processed_amount": parse_inr_amount(proc),
                "tds_amount": parse_inr_amount(tds),
                "transaction_date": str(dt)[:30] if dt else None,
                "raw_json": json.dumps(row)[:2000],
            })
        return items

    if ext == "pdf":
        import os
        import tempfile
        with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as tmp:
            tmp.write(raw_bytes)
            tmp_path = tmp.name
        try:
            text, err = extract_raw_text_from_pdf(tmp_path, password=password)
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        if err:
            raise ValueError("Password required or incorrect to read this AIS/26AS PDF.")
        for raw_line in text.splitlines():
            line = " ".join(raw_line.split())
            if len(line) < 12:
                continue
            if any(k in line.lower() for k in ("salary", "interest", "dividend", "tds", "tcs", "sft-", "securities", "mutual fund", "refund")):
                nums = re.findall(r"\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{4,}(?:\.\d{1,2})?", line)
                if nums:
                    reported = parse_inr_amount(nums[0])
                    tds = parse_inr_amount(nums[1]) if len(nums) > 1 else 0.0
                    items.append({
                        "category": _categorize_ais_label(line),
                        "description": line[:250],
                        "source_name": "PDF Line Extract",
                        "reported_amount": reported,
                        "processed_amount": reported,
                        "tds_amount": tds,
                        "transaction_date": None,
                        "raw_json": None,
                    })
        return items

    raise ValueError("Unsupported file format. Upload AIS JSON, CSV, or PDF.")
