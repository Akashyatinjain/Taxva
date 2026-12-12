import hashlib
import hmac
import re
import uuid
from typing import Dict, Any, Optional
import logging
from ..config import settings

logger = logging.getLogger(__name__)


def _sanitize_pipe_field(value: str, fallback: str = "") -> str:
    cleaned = re.sub(r"[\|\r\n]+", " ", str(value or "")).strip()
    return cleaned or fallback


class PayUService:
    @staticmethod
    def get_action_url() -> str:
        if settings.PAYU_ENV.lower() == "prod":
            return settings.PAYU_PROD_URL
        return settings.PAYU_TEST_URL

    @staticmethod
    def generate_txnid(prefix: str = "TXN") -> str:
        return f"{prefix}_{uuid.uuid4().hex[:12].upper()}"

    @staticmethod
    def generate_hash(
        key: str,
        txnid: str,
        amount: str,
        productinfo: str,
        firstname: str,
        email: str,
        udf1: str = "",
        udf2: str = "",
        udf3: str = "",
        udf4: str = "",
        udf5: str = "",
        salt: str = "",
    ) -> str:
        """
        PayU forward hash sequence:
        sha512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||SALT)
        """
        salt = salt or settings.PAYU_SALT
        key = key or settings.PAYU_KEY

        clean_first = _sanitize_pipe_field(firstname, "Taxpayer")
        clean_prod = _sanitize_pipe_field(productinfo, "TAXVA")
        clean_email = _sanitize_pipe_field(email)

        hash_string = f"{key}|{txnid}|{amount}|{clean_prod}|{clean_first}|{clean_email}|{udf1}|{udf2}|{udf3}|{udf4}|{udf5}||||||{salt}"
        return hashlib.sha512(hash_string.encode("utf-8")).hexdigest().lower()

    @staticmethod
    def verify_response_hash(payload: Dict[str, Any]) -> bool:
        """
        Verifies reverse hash from PayU response using constant-time hmac.compare_digest.
        """
        salt = settings.PAYU_SALT
        key = settings.PAYU_KEY
        if not salt.strip() or not key.strip() or payload.get("key") != key:
            return False
        status = payload.get("status", "")
        firstname = payload.get("firstname", "")
        amount = payload.get("amount", "")
        txnid = payload.get("txnid", "")
        productinfo = payload.get("productinfo", "")
        email = payload.get("email", "")
        received_hash = payload.get("hash")
        if not isinstance(received_hash, str) or not received_hash.isascii():
            return False
        additional_charges = payload.get("additionalCharges")

        udf1 = payload.get("udf1", "")
        udf2 = payload.get("udf2", "")
        udf3 = payload.get("udf3", "")
        udf4 = payload.get("udf4", "")
        udf5 = payload.get("udf5", "")

        has_addl = additional_charges is not None and str(additional_charges).strip() not in {"", "0", "0.0", "0.00"}
        if has_addl:
            hash_string = f"{additional_charges}|{salt}|{status}||||||{udf5}|{udf4}|{udf3}|{udf2}|{udf1}|{email}|{firstname}|{productinfo}|{amount}|{txnid}|{key}"
        else:
            hash_string = f"{salt}|{status}||||||{udf5}|{udf4}|{udf3}|{udf2}|{udf1}|{email}|{firstname}|{productinfo}|{amount}|{txnid}|{key}"

        calculated_hash = hashlib.sha512(hash_string.encode("utf-8")).hexdigest().lower()
        return hmac.compare_digest(calculated_hash, received_hash.lower())

    @classmethod
    def prepare_payment_data(
        cls,
        txnid: str,
        amount: float,
        productinfo: str,
        firstname: str,
        email: str,
        phone: str = "9999999999",
        user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        formatted_amount = f"{amount:.2f}"
        backend_url = settings.BACKEND_URL.rstrip("/")
        surl = f"{backend_url}/api/payment/callback/success"
        furl = f"{backend_url}/api/payment/callback/failure"

        clean_first = _sanitize_pipe_field(firstname, "Taxpayer")
        clean_prod = _sanitize_pipe_field(productinfo, "TAXVA")
        clean_email = _sanitize_pipe_field(email)
        clean_phone = _sanitize_pipe_field(phone, "9999999999")
        udf1 = str(user_id) if user_id else ""

        payu_hash = cls.generate_hash(
            key=settings.PAYU_KEY,
            txnid=txnid,
            amount=formatted_amount,
            productinfo=clean_prod,
            firstname=clean_first,
            email=clean_email,
            udf1=udf1,
            salt=settings.PAYU_SALT,
        )

        return {
            "action_url": cls.get_action_url(),
            "params": {
                "key": settings.PAYU_KEY,
                "txnid": txnid,
                "amount": formatted_amount,
                "productinfo": clean_prod,
                "firstname": clean_first,
                "email": clean_email,
                "phone": clean_phone,
                "surl": surl,
                "furl": furl,
                "hash": payu_hash,
                "udf1": udf1,
                "service_provider": "payu_paisa",
            },
        }
