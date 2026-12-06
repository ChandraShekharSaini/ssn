"""Duplicate and repeat check-ins. Needs a disposable migrated Postgres: set TEST_DATABASE_URL (never a real one)."""
import os
import uuid

import pytest

pytestmark = pytest.mark.skipif(not os.environ.get("TEST_DATABASE_URL"), reason="needs TEST_DATABASE_URL")


def test_same_visit_twice_returns_the_first_checkin():
    from fastapi.testclient import TestClient

    from app.main import app

    c = TestClient(app)
    subs = c.get("/api/v1/public/sub-brands").json()["data"]
    if not subs:
        pytest.skip("test database has no sub-brands")
    body = {"full_name": "Dup Tester", "email": f"dup-{uuid.uuid4().hex[:8]}@example.com", "phone": f"+9198{uuid.uuid4().int % 100_000_000:08d}",
            "reason": "Dup test", "sub_brand_id": subs[0]["id"]}
    first = c.post("/api/v1/leads", json=body, headers={"Idempotency-Key": str(uuid.uuid4())})
    second = c.post("/api/v1/leads", json=body, headers={"Idempotency-Key": str(uuid.uuid4())})
    assert first.status_code == 201 and first.json()["data"]["already_checked_in"] is False
    assert second.status_code == 200 and second.json()["data"]["already_checked_in"] is True
    assert second.json()["data"]["id"] == first.json()["data"]["id"]
