"""
ONE-OFF, DESTRUCTIVE: wipes every row from the database, then recreates the
requested user/brand/sub-brand structure from scratch.

Run once, by hand, after explicit confirmation. Not part of the normal
seed/cli workflow.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import select, text

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.modules.brands import service as brands
from app.modules.brands.schemas import BrandCreate
from app.modules.sub_brands import service as sub_brands
from app.modules.sub_brands.schemas import SubBrandCreate
from app.modules.users import service as users
from app.modules.users.models import Role, User
from app.modules.users.schemas import UserCreate

PASSWORD = os.environ.get("REBUILD_PASSWORD") or "Demo@12345"

SUPER_ADMIN = ("Mayank", "mayank@screetract.com")
BRAND = ("Amberstone", "Amberstone hospitality group")
BRAND_ADMIN = ("Amberstone Admin", "info@amberstoneproperties.com")

# (sub-brand name, description, admin email)
SUB_BRANDS = [
    ("Ventara", "Flagship residential check-ins", "ventara.admin@amberstoneproperties.com"),
    ("Illumina", "Boutique commercial suites", "illumina.admin@amberstoneproperties.com"),
    ("Elanza", "Premium retail podium", "elanza.admin@amberstoneproperties.com"),
    ("Corporate Office", "HQ visitor and guest check-ins", "corporateoffice.admin@amberstoneproperties.com"),
]

TABLES = [
    "lead_photos", "idempotency_keys", "leads", "audit_logs",
    "auth_sessions", "brand_admins", "users", "sub_brands", "brands",
]


def wipe(db) -> None:
    db.execute(text(f"TRUNCATE TABLE {', '.join(TABLES)} RESTART IDENTITY CASCADE"))
    db.commit()


def main() -> None:
    with SessionLocal() as db:
        print("Wiping all existing data...")
        wipe(db)

        name, email = SUPER_ADMIN
        super_admin = User(full_name=name, email=email, role=Role.super_admin,
                            password_hash=hash_password(PASSWORD))
        db.add(super_admin)
        db.commit()
        print(f"  super_admin   {email}")

        brand_name, brand_desc = BRAND
        brand = brands.create(db, super_admin, BrandCreate(name=brand_name, description=brand_desc))

        ba_name, ba_email = BRAND_ADMIN
        brand_admin = users.create(db, super_admin, UserCreate(
            full_name=ba_name, email=ba_email, password=PASSWORD, role=Role.admin, brand_ids=[brand.id]))
        print(f"  admin         {ba_email}")

        for sb_name, sb_desc, sb_admin_email in SUB_BRANDS:
            slug = sb_name.lower().replace(" ", "")
            manager = users.create(db, brand_admin, UserCreate(
                full_name=f"{sb_name} Admin", email=sb_admin_email,
                password=PASSWORD, role=Role.manager, brand_id=brand.id))
            print(f"  manager       {sb_admin_email}")

            sb = sub_brands.create(db, brand_admin, SubBrandCreate(
                brand_id=brand.id, name=sb_name, description=sb_desc, assigned_user_id=manager.id))

            for i in (1, 2):
                rc_email = f"{slug}.reception{i}@amberstoneproperties.com"
                users.create(db, manager, UserCreate(
                    full_name=f"{sb_name} Receptionist {i}", email=rc_email,
                    password=PASSWORD, role=Role.receptionist, sub_brand_id=sb.id))
                print(f"  receptionist  {rc_email}")

        print(f"\nDone. All accounts share the password: {PASSWORD}")


if __name__ == "__main__":
    main()
