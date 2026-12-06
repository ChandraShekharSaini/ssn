import os

os.environ.setdefault("SECRET_KEY", "x" * 32)
# Hierarchy tests need a real Postgres; point TEST_DATABASE_URL at a disposable, migrated database.
if os.environ.get("TEST_DATABASE_URL"):
    os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]
    # A local developer .env may be production-shaped (secure cookies never reach http://testserver).
    os.environ["COOKIE_SECURE"] = "false"
    os.environ["ENVIRONMENT"] = "test"
