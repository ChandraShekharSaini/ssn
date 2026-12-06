import os

os.environ.setdefault("SECRET_KEY", "x" * 32)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

client = TestClient(app)


def test_live() -> None:
    assert client.get("/health/live").json() == {"status": "ok"}


def test_unknown_route_uses_standard_error() -> None:
    body = client.get("/api/v1/nope").json()
    assert body["success"] is False and body["error"]["code"] == "http_error"


def test_photo_upload_rejects_non_images() -> None:
    r = client.post("/api/v1/public/photos", content=b"not an image", headers={"Content-Type": "image/png"})
    assert r.status_code in (400, 422) and r.json()["success"] is False
