from collections import deque
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.audit import record_audit
from app.core.security import create_access_token, get_password_hash
from app.database import Base, get_db
from app.main import app
from app.main_limiter import _dep_buckets, _prune_dep_buckets, limiter
from app.models.ais_record import AisRecord
from app.models.chat import ChatMessage, ChatSession
from app.models.user import User

hardening_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
HardeningSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=hardening_engine)


@pytest.fixture(autouse=True)
def setup_hardening_db():
    Base.metadata.create_all(bind=hardening_engine)
    limiter.enabled = False
    yield
    Base.metadata.drop_all(bind=hardening_engine)
    limiter.enabled = True


@pytest.fixture
def db_session():
    db = HardeningSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app)
    yield test_client
    app.dependency_overrides.clear()


def _create_user(db_session, *, email: str, role: str = "user") -> User:
    user = User(
        email=email,
        full_name="Security Test User",
        role=role,
        hashed_password=get_password_hash("StrongPass@123"),
        is_active=True,
        token_version=1,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def _auth_header(user: User) -> dict[str, str]:
    token = create_access_token(data={"sub": user.email, "tv": user.token_version})
    return {"Authorization": f"Bearer {token}"}


def test_rbac_admin_routes_enforce_roles(client, db_session):
    taxpayer = _create_user(db_session, email="normal@taxva.in", role="user")
    admin = _create_user(db_session, email="admin@taxva.in", role="admin")

    # Anonymous rejected
    assert client.get("/api/admin/audit-logs").status_code == 401
    assert client.get("/api/admin/system-status").status_code == 401

    # Non-admin rejected with 403 Forbidden
    assert client.get("/api/admin/audit-logs", headers=_auth_header(taxpayer)).status_code == 403
    assert client.get("/api/admin/system-status", headers=_auth_header(taxpayer)).status_code == 403

    # Admin authorized
    res_status = client.get("/api/admin/system-status", headers=_auth_header(admin))
    assert res_status.status_code == 200
    body = res_status.json()
    assert body["database_connected"] is True
    assert "users" in body["counts"]
    assert "payu_configured" in body["integrations"]
    # Secrets must never be exposed in integration status payloads
    assert "mock-payu-salt" not in str(body)


def test_audit_log_masks_sensitive_pan_and_paginates(client, db_session):
    taxpayer = _create_user(db_session, email="audituser@taxva.in", role="user")
    admin = _create_user(db_session, email="auditadmin@taxva.in", role="admin")

    for i in range(4):
        record_audit(
            db_session,
            user_id=taxpayer.id,
            action="pan.verify",
            resource="tax_profile",
            detail=f"Attempt {i} for PAN ABCDE1234F",
            ip_address="127.0.0.1",
            commit=True,
        )

    res = client.get(
        "/api/admin/audit-logs?action=pan.verify&limit=2&offset=1",
        headers=_auth_header(admin),
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["total"] == 4
    assert payload["limit"] == 2
    assert payload["offset"] == 1
    assert len(payload["items"]) == 2
    assert "ABCDE1234F" not in payload["items"][0]["detail"]
    assert "AB****4F" in payload["items"][0]["detail"]


def test_request_context_headers_validation_and_readiness(client):
    res_ready = client.get("/health/ready", headers={"X-Request-ID": "trace-abc-999"})
    assert res_ready.status_code == 200
    assert res_ready.headers.get("x-request-id") == "trace-abc-999"
    assert res_ready.headers.get("x-response-time-ms") is not None
    assert res_ready.json()["status"] == "ready"
    assert res_ready.json()["checks"]["database"] is True

    # Invalid payload triggers global validation handler with request_id preserved
    bad_res = client.post(
        "/api/auth/login",
        json={},
        headers={"X-Request-ID": "trace-bad-422"},
    )
    assert bad_res.status_code in (400, 422)
    assert bad_res.headers.get("x-request-id") == "trace-bad-422"


def test_rate_limiter_prunes_stale_buckets():
    import app.main_limiter as ml

    _dep_buckets.clear()
    # Test both cold-boot monotonic uptime (< 300s) and expired prune interval
    now = 44.0
    _dep_buckets["10.0.0.1:/old"] = deque([now - 500.0])
    _dep_buckets["10.0.0.2:/fresh"] = deque([now - 1.0])

    ml._last_prune_at = None
    _prune_dep_buckets(now, now - 60.0)

    assert "10.0.0.1:/old" not in _dep_buckets
    assert "10.0.0.2:/fresh" in _dep_buckets

    # Subsequent elapsed-interval prune when uptime > prune interval
    later = now + ml._PRUNE_INTERVAL_SECONDS + 1.0
    _dep_buckets["10.0.0.3:/expired"] = deque([later - 120.0])
    _prune_dep_buckets(later, later - 60.0)
    assert "10.0.0.3:/expired" not in _dep_buckets
    assert "10.0.0.2:/fresh" not in _dep_buckets
    ml._last_prune_at = None
    _dep_buckets.clear()


def test_ais_and_chat_sessions_pagination(client, db_session):
    user = _create_user(db_session, email="pager@taxva.in")
    headers = _auth_header(user)

    for idx in range(5):
        db_session.add(
            AisRecord(
                user_id=user.id,
                assessment_year="2026-27",
                source_type="ais_json",
                category="interest",
                description=f"Bank Interest Item {idx}",
                reported_amount=1000.0 + idx,
                processed_amount=1000.0 + idx,
                tds_amount=0.0,
            )
        )
    for idx in range(4):
        sess = ChatSession(user_id=user.id, title=f"Session {idx}", assessment_year="2026-27")
        db_session.add(sess)
        db_session.flush()
        db_session.add(ChatMessage(session_id=sess.id, role="user", content=f"Question {idx}"))
    db_session.commit()

    ais_res = client.get("/api/ais?assessment_year=2026-27&limit=2&offset=1", headers=headers)
    assert ais_res.status_code == 200
    ais_data = ais_res.json()
    assert ais_data["total_count"] == 5
    assert len(ais_data["records"]) == 2

    chat_res = client.get("/api/chat/sessions?limit=2&offset=1", headers=headers)
    assert chat_res.status_code == 200
    chat_data = chat_res.json()
    assert chat_data["total_count"] == 4
    assert len(chat_data["sessions"]) == 2
    assert chat_data["sessions"][0]["message_count"] == 1


def test_logout_revokes_previous_jwt_tokens(client, db_session):
    user = _create_user(db_session, email="revoke@taxva.in")
    headers = _auth_header(user)

    assert client.get("/api/auth/me", headers=headers).status_code == 200
    assert client.post("/api/auth/logout", headers=headers).status_code == 200
    # Previously issued JWT token must now be rejected because token_version incremented
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_build_engine_supports_postgresql_url_object():
    from app.database import build_engine

    pg_engine = build_engine("postgresql://user:pass@localhost:5432/taxva_test?sslmode=require")
    try:
        assert pg_engine.dialect.name == "postgresql"
        assert pg_engine.url.drivername == "postgresql+psycopg"
    finally:
        pg_engine.dispose()
