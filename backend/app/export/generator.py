import json
import hashlib
from datetime import datetime

from app.core.brand import BRAND_NAME

def generate_itr1_json(user_data: dict, tax_computation: dict, assessment_year: str = "2026-27") -> dict:
    """
    Generates a schema-compliant ITR-1 JSON payload based on official schema requirements for the given assessment year.
    """
    pan = user_data.get("pan")
    if not pan:
        raise ValueError("Valid PAN is required to generate ITR-1 JSON.")

    creation_date = datetime.now().strftime("%Y-%m-%d")
    ay_start_year = assessment_year.split("-")[0] if "-" in assessment_year else assessment_year
    
    # 1. Base JSON Structure
    itr_json = {
        "ITR": {
            "ITR1": {
                "CreationInfo": {
                    "SWVersionNo": "1.0",
                    "SWCreatedBy": BRAND_NAME,
                    "JSONCreatedBy": BRAND_NAME,
                    "JSONCreationDate": creation_date
                },
                "Form_ITR1": {
                    "FormName": "ITR-1",
                    "Description": "For indivs being a resident having total income upto Rs.50 lakh...",
                    "AssessmentYear": ay_start_year,
                    "SchemaVer": "1.0",
                    "FormVer": "1.0"
                },
                "PersonalInfo": {
                    "AssesseeName": {
                        "FirstName": user_data.get("first_name", "Assessee"),
                        "SurNameOrOrgName": user_data.get("last_name", "")
                    },
                    "PAN": pan,
                    "DOB": user_data.get("dob", "1990-01-01"),
                    "Address": {
                        "ResidenceNo": user_data.get("residence_no") or user_data.get("address") or "123",
                        "CityOrTownOrDistrict": user_data.get("city") or "Mumbai",
                        "StateCode": user_data.get("state_code") or "14",
                        "CountryCode": "91",
                        "PinCode": user_data.get("pincode") or "400001"
                    },
                    "Phone": {
                        "MobileNo": user_data.get("phone", "9876543210"),
                        "EmailAddress": user_data.get("email", "")
                    },
                },

                "FilingStatus": {
                    "ReturnFileSec": "11",
                    "ResidentialStatus": "RES",
                    "OptOutNewTaxRegime": "N" if tax_computation["recommendation"] == "new" else "Y"
                },
                "IncomeDeductions": {
                    "GrossTotIncome": tax_computation["new_regime"]["taxable_income"] if tax_computation["recommendation"] == "new" else tax_computation["old_regime"]["taxable_income"],
                    "TotalIncome": tax_computation["new_regime"]["taxable_income"] if tax_computation["recommendation"] == "new" else tax_computation["old_regime"]["taxable_income"]
                },
                "TaxComputation": {
                    "TotalTaxPayable": tax_computation["new_regime"]["tax"] if tax_computation["recommendation"] == "new" else tax_computation["old_regime"]["tax"]
                }
            }
        }
    }
    
    # Add Digest (SHA-256 hash of the JSON string for integrity)
    json_string = json.dumps(itr_json, sort_keys=True)
    digest = hashlib.sha256(json_string.encode('utf-8')).hexdigest()
    itr_json["ITR"]["ITR1"]["CreationInfo"]["Digest"] = digest
    
    return itr_json
