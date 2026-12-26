import os
import re
import json
import logging
import shutil
from typing import Dict, Any, Tuple, Optional, List
import google.generativeai as genai
from pdfminer.high_level import extract_text as pdfminer_extract_text
from pdfminer.pdfdocument import PDFPasswordIncorrect, PDFEncryptionError
import pdfplumber
from app.config import settings
from app.core.security import mask_sensitive_text

logger = logging.getLogger(__name__)


def _extract_scanned_pdf_text(pdf_path: str, password: Optional[str] = None) -> str:
    """OCR image-only PDFs when the backend has Tesseract available."""
    if not shutil.which("tesseract"):
        return ""

    try:
        import pypdfium2
        import pytesseract

        pages_text: List[str] = []
        document = pypdfium2.PdfDocument(pdf_path, password=password or None)
        try:
            for page_index in range(len(document)):
                page = document[page_index]
                try:
                    bitmap = page.render(scale=2.5)
                    image = bitmap.to_pil()
                    try:
                        page_text = pytesseract.image_to_string(image, config="--psm 6")
                        if page_text and page_text.strip():
                            pages_text.append(page_text.strip())
                    finally:
                        image.close()
                        bitmap.close()
                finally:
                    page.close()
        finally:
            document.close()
        return "\n\n".join(pages_text)
    except Exception as exc:
        logger.warning("OCR extraction failed (%s).", type(exc).__name__)
        return ""

# Initialize Gemini if key exists (use current valid Gemini Flash model with fallback)
gemini_model = None
if settings.GEMINI_API_KEY and settings.GEMINI_API_KEY.strip():
    try:
        genai.configure(api_key=settings.GEMINI_API_KEY.strip())
        gemini_model = genai.GenerativeModel("gemini-2.0-flash")
        logger.info("Gemini Flash model initialized for Form 16 AI fallback.")
    except Exception as e:
        logger.warning("Could not initialize Gemini model for Form 16 (%s).", type(e).__name__)
        gemini_model = None


def extract_raw_text_from_pdf(pdf_path: str, password: Optional[str] = None) -> Tuple[str, Optional[str]]:
    """
    Multi-engine PDF text extractor reading all pages.
    Accepts an optional transient password (never logged or persisted) to unlock
    encrypted Form 16 / 26AS PDFs in memory.
    """
    text = ""
    pwd = password if password is not None else ""

    # 1. Primary: pdfminer across full document
    try:
        text = pdfminer_extract_text(pdf_path, password=pwd)
        if text and len(text.strip()) > 120:
            return text.strip(), None
    except (PDFPasswordIncorrect, PDFEncryptionError):
        logger.warning("Uploaded PDF requires a valid password.")
        return "", ("incorrect_password" if password else "password_protected")
    except Exception as e:
        err_msg = str(e).lower()
        if "password" in err_msg or "encrypt" in err_msg:
            return "", ("incorrect_password" if password else "password_protected")
        logger.warning("pdfminer extraction failed (%s), trying pdfplumber fallback.", type(e).__name__)

    # 2. Secondary fallback: pdfplumber across all pages
    try:
        with pdfplumber.open(pdf_path, password=password or None) as pdf:
            pages_text = []
            for page in pdf.pages:
                pt = page.extract_text(layout=False)
                if pt:
                    pages_text.append(pt)
            text = "\n".join(pages_text)
            if text and len(text.strip()) > 120:
                return text.strip(), None
    except Exception as e:
        err_msg = str(e).lower()
        if "password" in err_msg or "encrypt" in err_msg:
            return "", ("incorrect_password" if password else "password_protected")
        logger.warning("pdfplumber extraction failed (%s).", type(e).__name__)

    text = text.strip()
    if len(text) < 120:
        ocr_text = _extract_scanned_pdf_text(pdf_path, password=password)
        if len(ocr_text.strip()) > len(text):
            text = ocr_text.strip()

    return text, None


def parse_inr_amount(text_snippet: Any) -> float:
    """
    Robust Indian Rupee number parser handling commas, decimals, prefixes, and numeric primitives.
    """
    if text_snippet is None or isinstance(text_snippet, bool):
        return 0.0
    if isinstance(text_snippet, (int, float)):
        return max(0.0, float(text_snippet))
    snippet = str(text_snippet)
    if not snippet:
        return 0.0
    cleaned = re.sub(r"(?:Rs\.?|INR|\u20b9|/-)", " ", snippet, flags=re.IGNORECASE)
    m = re.search(r"(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)", cleaned)
    if m:
        try:
            return max(0.0, float(m.group(1).replace(",", "")))
        except ValueError:
            return 0.0
    return 0.0


def _fy_from_ay(ay: str) -> str:
    m = re.match(r"^(\d{4})-(\d{2,4})$", ay.strip())
    if not m:
        return "2025-26"
    start = int(m.group(1))
    fy_start = start - 1
    return f"{fy_start}-{str(fy_start + 1)[-2:]}"


def _ay_from_fy(fy: str) -> str:
    m = re.match(r"^(\d{4})-(\d{2,4})$", fy.strip())
    if not m:
        return "2026-27"
    start = int(m.group(1))
    ay_start = start + 1
    return f"{ay_start}-{str(ay_start + 1)[-2:]}"


def parse_form16_regex(text: str) -> Dict[str, Any]:
    """Deterministic multi-field regex extractor for Indian Form 16 Part A & Part B."""
    data: Dict[str, Any] = {
        "gross_salary": 0.0,
        "salary_exemptions": 0.0,
        "professional_tax": 0.0,
        "standard_deduction": 0.0,
        "deductions_80c": 0.0,
        "deductions_80d": 0.0,
        "tds_deducted": 0.0,
        "employer_name": "Unknown",
        "employer_tan": "",
        "employee_name": "",
        "pan": "",
        "financial_year": "2025-26",
        "assessment_year": "2026-27",
    }

    if not text:
        return data

    # 1. Employee PAN ('P' is 4th character for Individual PAN)
    employee_pan_match = re.search(r"\b[A-Z]{3}P[A-Z][0-9]{4}[A-Z]\b", text)
    if employee_pan_match:
        data["pan"] = employee_pan_match.group(0)
    else:
        all_pans = re.findall(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b", text)
        if len(all_pans) >= 2:
            data["pan"] = all_pans[1]
        elif all_pans:
            data["pan"] = all_pans[0]

    # Employer TAN
    tan_match = re.search(r"(?:TAN\s*of\s*the\s*Deductor|TAN)[\s:]*([A-Z]{4}[0-9]{5}[A-Z])\b", text, re.IGNORECASE)
    if not tan_match:
        tan_match = re.search(r"\b[A-Z]{4}[0-9]{5}[A-Z]\b", text)
    if tan_match:
        data["employer_tan"] = tan_match.group(1).upper() if tan_match.lastindex else tan_match.group(0).upper()

    # Employee Name
    emp_person = re.search(
        r"(?:Name\s*and\s*address\s*of\s*the\s*Employee(?:/Specified\s*senior\s*citizen)?|Employee\s*Name)[\s:]*\n+([A-Za-z][A-Za-z\s\.]{2,60})",
        text,
        re.IGNORECASE,
    )
    if emp_person:
        data["employee_name"] = emp_person.group(1).strip().split("\n")[0].strip()

    # 2. Gross Salary
    salary_patterns = [
        r"(?:sec(?:tion)?\.?\s*17\(1\)|Salary\s*as\s*per\s*(?:provisions|sec)|(?:Total\s*)?Gross\s*Salary)[\s\S]{0,120}?(?:Rs\.?|INR|\u20b9|[:|\s])\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{5,}(?:\.\d{1,2})?)",
        r"Gross\s*Salary[\s:]+(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{5,}(?:\.\d{1,2})?)",
        r"Income\s*(?:chargeable\s*)?under\s*the\s*head\s*[\'\"]?Salaries[\'\"]?[\s\S]{0,80}?(?:Rs\.?|INR|\u20b9|[:|\s])\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{5,}(?:\.\d{1,2})?)",
    ]
    for pat in salary_patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            val = parse_inr_amount(m.group(1))
            if val > 10000:
                data["gross_salary"] = val
                break

    # Exemptions u/s 10 (HRA / LTA) & Standard Deduction / Professional Tax u/s 16
    hra_match = re.search(
        r"(?:House\s*rent\s*allowance\s*under\s*section\s*10\(13A\)|Allowances\s*to\s*the\s*extent\s*exempt\s*under\s*section\s*10|Exempt\s*Allowances)[\s\S]{0,100}?(?:Rs\.?|INR|\u20b9|[:|\s])\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{3,}(?:\.\d{1,2})?)",
        text,
        re.IGNORECASE,
    )
    if hra_match:
        data["salary_exemptions"] = parse_inr_amount(hra_match.group(1))

    pt_match = re.search(
        r"(?:Tax\s*on\s*employment\s*under\s*section\s*16\(iii\)|Professional\s*Tax)[\s\S]{0,80}?(?:Rs\.?|INR|\u20b9|[:|\s])\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d{3,5}(?:\.\d{1,2})?)",
        text,
        re.IGNORECASE,
    )
    if pt_match:
        pt_val = parse_inr_amount(pt_match.group(1))
        if pt_val <= 5000:
            data["professional_tax"] = pt_val

    std_match = re.search(
        r"Standard\s*deduction\s*(?:under\s*section\s*16\(ia\))?[\s\S]{0,80}?(?:Rs\.?|INR|\u20b9|[:|\s])\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d{4,6}(?:\.\d{1,2})?)",
        text,
        re.IGNORECASE,
    )
    if std_match:
        data["standard_deduction"] = parse_inr_amount(std_match.group(1))

    # 3. Section 80C & Section 80D
    deduction_80c_patterns = [
        r"(?:(?:sec(?:tion)?\.?\s*)?80C\b|Total\s*(?:amount\s*)?deductible\s*under\s*section\s*80C)[\s\S]{0,100}?(?:Rs\.?|INR|\u20b9|[:|\s])\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{4,}(?:\.\d{1,2})?)",
        r"80C\s*(?:\([^)]*\))?[\s:]+(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{4,}(?:\.\d{1,2})?)",
    ]
    for pat in deduction_80c_patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            val = parse_inr_amount(m.group(1))
            if 0 < val <= 500000:
                data["deductions_80c"] = min(val, 150000.0)
                break

    d80d_match = re.search(
        r"(?:section\s*80D|80D\s*(?:Health|Medical))[\s\S]{0,100}?(?:Rs\.?|INR|\u20b9|[:|\s])\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d{4,6}(?:\.\d{1,2})?)",
        text,
        re.IGNORECASE,
    )
    if d80d_match:
        val_80d = parse_inr_amount(d80d_match.group(1))
        if val_80d <= 150000:
            data["deductions_80d"] = min(val_80d, 100000.0)

    # 4. TDS Deducted (Part A summary preferred before generic match)
    tds_patterns = [
        r"(?:Total\s*\(Rs\.?\)\s*tax\s*(?:deducted|deposited)|Total\s*tax\s*(?:deducted|deposited)|Tax\s*deducted\s*at\s*source|(?:Total|Net)\s*TDS|Net\s*Tax\s*Deducted)[\s\S]{0,80}?(?:Rs\.?|INR|\u20b9|[:|\s])\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{4,}(?:\.\d{1,2})?)",
        r"TDS\s*(?:Deducted|Deposited)[\s:]+(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{4,}(?:\.\d{1,2})?)",
    ]
    for pat in tds_patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            val = parse_inr_amount(m.group(1))
            if val > 0:
                data["tds_deducted"] = val
                break

    # 5. Employer Name
    emp_patterns = [
        r"(?:Name\s*and\s*address\s*of\s*the\s*Employer|Name\s*of\s*Deductor|Employer\s*Name)[\s:]*\n+([A-Z0-9\s\.,&'\-]+?)(?:\n\s*PAN|\n\s*TAN|\n\s*Address|\n\s*GST|\n\s*[A-Z]{5}\d{4})",
        r"Name\s*and\s*address\s*of\s*the\s*Employer\s+([A-Za-z0-9\s\.\,\&]+)",
        r"Employer:\s*([A-Za-z0-9\s\.\,\&]{3,40})",
    ]
    for pat in emp_patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            cand = m.group(1).strip().split("\n")[0].strip()
            if len(cand) >= 3 and not cand.startswith("PAN"):
                data["employer_name"] = cand
                break

    # 6. Financial Year & Assessment Year (kept accurately separate)
    ay_match = re.search(r"Assessment\s*Year[\s:]*([0-9]{4}-[0-9]{2,4})", text, re.IGNORECASE)
    fy_match = re.search(r"(?:Financial\s*Year|Period\s*with\s*the\s*Employer)[\s:]*([0-9]{4}-[0-9]{2,4})", text, re.IGNORECASE)
    if ay_match:
        raw_ay = ay_match.group(1)
        ay_parts = raw_ay.split("-")
        norm_ay = f"{ay_parts[0]}-{ay_parts[1][-2:]}"
        data["assessment_year"] = norm_ay
        data["financial_year"] = _fy_from_ay(norm_ay)
    elif fy_match:
        raw_fy = fy_match.group(1)
        fy_parts = raw_fy.split("-")
        norm_fy = f"{fy_parts[0]}-{fy_parts[1][-2:]}"
        data["financial_year"] = norm_fy
        data["assessment_year"] = _ay_from_fy(norm_fy)

    data["_parsed_by_taxva"] = True
    return data


def _compute_validation_and_confidence(data: Dict[str, Any]) -> Tuple[float, List[str], List[str]]:
    uncertain: List[str] = []
    warnings: List[str] = []
    score = 0.0

    pan = (data.get("pan") or "").strip().upper()
    if re.match(r"^[A-Z]{5}[0-9]{4}[A-Z]$", pan):
        score += 0.25
    else:
        uncertain.append("pan")
        warnings.append("Valid employee PAN was not detected automatically.")

    gross = float(data.get("gross_salary") or 0.0)
    if gross > 0:
        score += 0.35
    else:
        uncertain.append("gross_salary")
        warnings.append("Gross salary could not be extracted reliably.")

    tds = float(data.get("tds_deducted") or 0.0)
    if tds >= 0:
        if gross > 0 and tds > gross:
            warnings.append("Extracted TDS exceeds Gross Salary; verify against Form 16 Part A.")
            uncertain.append("tds_deducted")
        elif tds > 0:
            score += 0.20

    emp = (data.get("employer_name") or "").strip()
    if emp and emp.lower() != "unknown":
        score += 0.15
    else:
        uncertain.append("employer_name")

    if data.get("employer_tan"):
        score += 0.05

    return round(min(1.0, score), 2), list(dict.fromkeys(uncertain)), warnings


def extract_form16_with_gemini(text: str, pdf_path: Optional[str] = None) -> Dict[str, Any]:
    """
    AI fallback extractor using Gemini Flash when deterministic regex parsing
    has low confidence or when the PDF contains scanned imagery without text.
    """
    if not gemini_model:
        return {}

    try:
        prompt = (
            "Extract Indian Form 16 salary and tax totals as valid JSON ONLY:\n"
            "{\n"
            '  "gross_salary": float,\n'
            '  "salary_exemptions": float,\n'
            '  "deductions_80c": float,\n'
            '  "deductions_80d": float,\n'
            '  "tds_deducted": float,\n'
            '  "employer_name": string,\n'
            '  "employer_tan": string,\n'
            '  "pan": string,\n'
            '  "assessment_year": string\n'
            "}\n"
            "Return raw JSON only with numeric values without commas."
        )

        response = None
        if text and len(text.strip()) > 50:
            # Redact Aadhaar-like patterns before sending to external LLM
            redacted = mask_sensitive_text(text[:14000])
            response = gemini_model.generate_content(f"{prompt}\n\nDocument Text:\n{redacted}")
        elif pdf_path and os.path.exists(pdf_path):
            with open(pdf_path, "rb") as f:
                pdf_bytes = f.read()
            response = gemini_model.generate_content([{"mime_type": "application/pdf", "data": pdf_bytes}, prompt])

        if not response or not response.text:
            return {}

        result_text = response.text.strip()
        if result_text.startswith("```"):
            result_text = re.sub(r"^```(?:json)?\s*", "", result_text)
            result_text = re.sub(r"\s*```$", "", result_text).strip()

        parsed = json.loads(result_text)
        return parsed if isinstance(parsed, dict) else {}
    except Exception as e:
        logger.warning("Gemini Form 16 extraction failed (%s).", type(e).__name__)
        return {}


def extract_form16_data(pdf_path: str, password: Optional[str] = None) -> Dict[str, Any]:
    """
    Hybrid Form 16 Extractor:
    1. Reads full PDF via pdfminer / pdfplumber (optional transient password).
    2. Runs fast deterministic regex extractor.
    3. Invokes Gemini fallback only when key figures are missing.
    4. Runs deterministic validation checks & computes confidence metadata.
    """
    if not os.path.exists(pdf_path):
        return {"error": "file_not_found", "message": "Uploaded PDF file could not be found."}

    text, err = extract_raw_text_from_pdf(pdf_path, password=password)
    if err == "incorrect_password":
        return {
            "error": "incorrect_password",
            "message": "The PDF password entered did not unlock this document. Check the password and retry.",
        }
    if err == "password_protected":
        return {
            "error": "password_protected",
            "message": "This PDF is password-protected. Enter its password below to unlock it temporarily during extraction.",
        }

    data = parse_form16_regex(text)

    has_high_confidence = (data["gross_salary"] > 50000.0) and bool(data["pan"])
    if not has_high_confidence:
        ai_data = extract_form16_with_gemini(text, pdf_path if not text.strip() else None)
        if ai_data:
            if not data["gross_salary"] and ai_data.get("gross_salary"):
                data["gross_salary"] = parse_inr_amount(ai_data.get("gross_salary"))
            if not data["salary_exemptions"] and ai_data.get("salary_exemptions"):
                data["salary_exemptions"] = parse_inr_amount(ai_data.get("salary_exemptions"))
            if not data["pan"] and ai_data.get("pan"):
                cand_pan = str(ai_data["pan"]).strip().upper()
                if re.match(r"^[A-Z]{5}[0-9]{4}[A-Z]$", cand_pan):
                    data["pan"] = cand_pan
            if not data["deductions_80c"] and ai_data.get("deductions_80c"):
                data["deductions_80c"] = min(parse_inr_amount(ai_data.get("deductions_80c")), 150000.0)
            if not data["deductions_80d"] and ai_data.get("deductions_80d"):
                data["deductions_80d"] = min(parse_inr_amount(ai_data.get("deductions_80d")), 100000.0)
            if not data["tds_deducted"] and ai_data.get("tds_deducted"):
                data["tds_deducted"] = parse_inr_amount(ai_data.get("tds_deducted"))
            if data["employer_name"] == "Unknown" and ai_data.get("employer_name"):
                data["employer_name"] = str(ai_data["employer_name"]).strip() or "Unknown"
            if not data["employer_tan"] and ai_data.get("employer_tan"):
                data["employer_tan"] = str(ai_data["employer_tan"]).strip().upper()

    # Attach validation metadata cleanly without failing callers returning partial mocked dicts
    has_ai_fallback = not (data.get("gross_salary", 0.0) > 50000.0 and bool(data.get("pan")))
    if isinstance(data, dict) and data.get("_parsed_by_taxva"):
        confidence, uncertain, warnings = _compute_validation_and_confidence(data)
        data["confidence_score"] = confidence
        data["uncertain_fields"] = uncertain
        data["validation_warnings"] = warnings
        data["extraction_method"] = "deterministic+fallback" if has_ai_fallback else "deterministic"
        data.pop("_parsed_by_taxva", None)

    logger.info("Extracted structured financial summary from Form 16 (fallback_used=%s).", has_ai_fallback)

    if data.get("gross_salary", 0.0) == 0.0 and data.get("tds_deducted", 0.0) == 0.0 and not data.get("pan"):
        return {
            "error": "extraction_incomplete",
            "message": "Could not detect salary, TDS, or PAN from this PDF. Ensure it contains selectable text or enter figures manually.",
            "partial_data": data,
        }

    return data
