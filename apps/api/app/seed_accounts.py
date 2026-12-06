"""Single source of truth for the demo brand structure and its logins.

Shared by `python -m app.cli seed` and `scripts/wipe_and_rebuild.py` so both
produce the same accounts. Passwords are fixed here on purpose: Demo@1234 is
shorter than the API's 10-character minimum, so accounts are created with a
throwaway valid password and the real hash is written directly.
"""
import os

from app.core.security import hash_password
from app.modules.users.models import User

PASSWORD = os.environ.get("SEED_PASSWORD") or "Demo@1234"
SUPER_ADMIN_PASSWORD = os.environ.get("SUPER_ADMIN_PASSWORD") or "Admin@1234"
# Only used to satisfy UserCreate validation; immediately replaced by set_password().
PLACEHOLDER_PASSWORD = "placeholder-not-used-0"

SUPER_ADMIN = ("Mayank", "mayank@screetract.com")
BRAND = ("SSA India", "SSA India: premium aluminium windows, doors and security solutions")
BRAND_ADMIN = ("SSA India Admin", "admin@ssaind.com")

# A sub-brand must have an assigned manager (the schema requires one), so each keeps a single
# manager account as its owner. Everyone else on the team is a receptionist: user1..userN.
RECEPTIONISTS_PER_SUB_BRAND = 4

_SUB_BRANDS = [
    ("Moon & Baker", "Engineered Elegance: premium aluminium windows and doors",
     "manager@moonandbaker.com", "moonandbaker.com"),
    ("Tentuff", "Stay Protected: Australian-designed security doors and windows",
     "manager@tentuff.com", "tentuff.com"),
]

# (sub-brand name, description, manager email, [(full name, email), ...])
SUB_BRANDS = [
    (name, desc, mgr, [(f"{name} Receptionist {i}", f"user{i}@{domain}")
                       for i in range(1, RECEPTIONISTS_PER_SUB_BRAND + 1)])
    for name, desc, mgr, domain in _SUB_BRANDS
]


def set_password(db, user: User, password: str) -> None:
    user.password_hash = hash_password(password)
    db.commit()
