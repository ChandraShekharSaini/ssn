"""Management commands: `python -m app.cli create-super-admin | seed`."""
import argparse
import getpass
import os
import random
import sys
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import delete, func, select, update

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.modules.brands.models import Brand
from app.modules.brands.schemas import BrandCreate
from app.modules.brands import service as brands
from app.modules.leads import service as leads
from app.modules.leads.models import IdempotencyKey, Lead
from app.modules.leads.schemas import LeadCreate
from app.modules.sub_brands import service as sub_brands
from app.modules.sub_brands.models import SubBrand
from app.modules.sub_brands.schemas import SubBrandCreate
from app.modules.users import service as users
from app.modules.users.models import Role, User
from app.modules.users.schemas import UserCreate


def create_super_admin(email: str, name: str, password: str) -> None:
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.email == email.lower())):
            sys.exit(f"User {email} already exists")
        db.add(User(full_name=name, email=email.lower(), role=Role.super_admin,
                    password_hash=hash_password(password)))
        db.commit()
        print(f"Created super admin {email}")


# Seeding is refused in production. Set SEED_PASSWORD to choose the shared password;
# otherwise the demo default below is used.
SEED_PASSWORD = os.environ.get("SEED_PASSWORD") or "Demo@12345"
SUPER_ADMIN = ("Mayank", "mayank@screetract.com")
# One brand admin, one manager per sub-brand, and a receptionist on the Ventara desk.
SEED_ADMIN = ("Brand Admin", "brandadmin@amberstoneproperties.com")
SEED_MANAGERS = [
    ("Ventara Manager", "ventara.manager@amberstoneproperties.com"),
    ("Illumina Manager", "illumina.manager@amberstoneproperties.com"),
    ("Elanza Manager", "elanza.manager@amberstoneproperties.com"),
    ("Corporate Office Manager", "corporateoffice.manager@amberstoneproperties.com"),
]
# (name, email, sub-brand the receptionist works on)
SEED_RECEPTIONISTS = [("Ventara Receptionist", "ventara.receptionist@amberstoneproperties.com", "Ventara")]
SEED_BRAND = ("Amberstone", "Amberstone hospitality group")

# Explicit volume per sub-brand so each assignee/dashboard slice has real shape.
# (name, owner email, description, demo lead count)
SEED_SUB_BRANDS = [
    ("Ventara", "ventara.manager@amberstoneproperties.com", "Flagship residential check-ins", 28),
    ("Illumina", "illumina.manager@amberstoneproperties.com", "Boutique commercial suites", 18),
    ("Elanza", "elanza.manager@amberstoneproperties.com", "Premium retail podium", 12),
    ("Corporate Office", "corporateoffice.manager@amberstoneproperties.com", "HQ visitor and guest check-ins", 10),
]

# One named showcase lead per sub-brand (plus a second for the flagship).
# (full_name, email, phone, sub_brand, reason)
SEED_LEADS = [
    ("Neha Verma", "neha.verma@example.com", "+919820012345", "Ventara", "Site visit for 2BHK"),
    ("Vikram Rao", "vikram.rao@example.com", "+919844455667", "Ventara", "Handover walkthrough"),
    ("Karan Mehta", "karan.mehta@example.com", "+919811122334", "Illumina", "Office space tour"),
    ("Sanya Kapoor", "sanya.kapoor@example.com", "+919833344556", "Elanza", "Retail lease enquiry"),
    ("Rohan Desai", "rohan.desai@example.com", "+919855566778", "Corporate Office", "Meeting with leadership"),
]

FIRST = [
    "Aarav", "Diya", "Vivaan", "Anaya", "Aditya", "Ishita", "Arjun", "Meera", "Rohan", "Kavya",
    "Siddharth", "Tanvi", "Nikhil", "Pooja", "Manish", "Riya", "Varun", "Sneha", "Harsh", "Divya",
]
LAST = ["Iyer", "Nair", "Gupta", "Joshi", "Desai", "Bhatt", "Kulkarni", "Reddy", "Singh", "Malhotra"]

# Visit reasons keyed by sub-brand; fall back to the generic list.
REASONS = {
    "Ventara": [
        "Apartment viewing", "Site visit for 2BHK", "Handover walkthrough",
        "Interior consultation", "Meeting sales manager",
    ],
    "Illumina": [
        "Office space tour", "Lease discussion", "Fit-out review",
        "Client meeting", "Workspace trial day",
    ],
    "Elanza": [
        "Retail lease enquiry", "Brand partnership meeting", "Store walkthrough",
        "Vendor onboarding", "Pop-up space enquiry",
    ],
    "Corporate Office": [
        "Meeting with leadership", "Vendor pitch", "Interview",
        "Board presentation", "Guest visitor pass",
    ],
}
GENERIC_REASONS = ["General enquiry", "Scheduled appointment", "Walk-in visit", "Follow-up meeting"]


def _purge_seed_leads(db, sub_ids: dict[str, object]) -> int:
    """Remove previously seeded check-ins so re-runs can reshape per-sub-brand volumes."""
    keys = db.scalars(select(IdempotencyKey).where(IdempotencyKey.key.like("seed-%"))).all()
    lead_ids = {k.lead_id for k in keys}
    # Also clear orphaned @example.com rows from older seed shapes (no matching key).
    if sub_ids:
        lead_ids.update(db.scalars(
            select(Lead.id).where(
                Lead.sub_brand_id.in_(list(sub_ids.values())),
                Lead.email.like("%@example.com"),
            )
        ).all())
    if not lead_ids:
        return 0
    # Idempotency keys cascade from leads; mop up any leftover seed-* keys too.
    n = db.execute(delete(Lead).where(Lead.id.in_(lead_ids))).rowcount
    db.execute(delete(IdempotencyKey).where(IdempotencyKey.key.like("seed-%")))
    db.commit()
    return n


def _business_moment(rng: random.Random, now_local: datetime, day_offset: int) -> datetime:
    """Weekday-biased stamp during lobby hours in the app timezone, stored as UTC."""
    when = now_local - timedelta(days=day_offset)
    # Nudge weekends onto the previous Friday so charts look like real footfall.
    if when.weekday() >= 5:
        when -= timedelta(days=when.weekday() - 4)
    hour = rng.choice([9, 10, 11, 12, 14, 15, 16, 17, 18])
    minute = rng.randint(0, 59)
    return when.replace(hour=hour, minute=minute, second=rng.randint(0, 59), microsecond=0).astimezone(UTC)


def _valid_phone(rng: random.Random) -> str:
    """Generate an E.164 IN mobile that passes phonenumbers validation."""
    # 98xxxxxx / 99xxxxxx / 97xxxxxx are reliably valid under the IN numbering plan.
    prefix = rng.choice([97, 98, 99])
    return f"+91{prefix}{rng.randint(10000000, 99999999)}"


def seed_demo_leads(db, sub_ids: dict[str, object], receptionist: User | None) -> None:
    """Guaranteed quota per sub-brand over ~30 days (independent RNG streams, idempotent keys)."""
    tz = ZoneInfo(get_settings().app_timezone)
    now_local = datetime.now(tz)
    # Recent days weigh more so "this week / this month" tiles light up.
    day_weights = list(range(30, 0, -1))

    for name, _owner, _desc, count in SEED_SUB_BRANDS:
        sub_id = sub_ids.get(name)
        if sub_id is None:
            continue
        slug = name.lower().replace(" ", "-")
        # Separate stream per sub-brand → stable payloads even if the set of brands changes.
        rng = random.Random(f"seed:{name}")
        for i in range(count):
            person = f"{rng.choice(FIRST)} {rng.choice(LAST)}"
            email = f"{person.lower().replace(' ', '.')}.{slug}.{i:03d}@example.com"
            phone = _valid_phone(rng)
            reason = rng.choice(REASONS.get(name, GENERIC_REASONS))
            day = rng.choices(range(30), weights=day_weights)[0]
            when = _business_moment(rng, now_local, day)
            # ~1 in 3 attributed to the reception desk; the rest are public walk-ins.
            actor = receptionist if receptionist and rng.random() < 0.33 else None
            lead, created = leads.create(
                db, actor,
                LeadCreate(full_name=person, email=email, phone=phone, reason=reason, sub_brand_id=sub_id),
                f"seed-demo-{slug}-{i:04d}",
            )
            if created:
                db.execute(update(Lead).where(Lead.id == lead.id).values(created_at=when))
                db.commit()


def seed() -> None:
    if get_settings().is_production:
        sys.exit("Refusing to seed dummy data in production")
    if len(SEED_PASSWORD) < 10:
        sys.exit("SEED_PASSWORD must be at least 10 characters")
    with SessionLocal() as db:
        by_email: dict[str, User] = {}

        def ensure(name: str, email: str, role: Role, actor: User, **placement) -> User:
            user = db.scalar(select(User).where(User.email == email))
            if user is None:
                user = users.create(db, actor, UserCreate(
                    full_name=name, email=email, password=SEED_PASSWORD, role=role, **placement))
            by_email[email] = user
            return user

        _, sa_email = SUPER_ADMIN
        super_admin = db.scalar(select(User).where(User.email == sa_email)) or _bootstrap_super_admin(db)
        by_email[sa_email] = super_admin

        brand_name, brand_desc = SEED_BRAND
        brand = db.scalar(select(Brand).where(Brand.name.ilike(brand_name)))
        if brand is None:
            brand = brands.create(db, super_admin, BrandCreate(name=brand_name, description=brand_desc))
        elif not brand.description:
            brand.description = brand_desc
            db.commit()

        brand_admin = ensure(*SEED_ADMIN, Role.admin, super_admin, brand_ids=[brand.id])
        for name, email in SEED_MANAGERS:
            ensure(name, email, Role.manager, brand_admin, brand_id=brand.id)

        for name, owner, description, _count in SEED_SUB_BRANDS:
            existing = db.scalar(
                select(SubBrand).where(SubBrand.brand_id == brand.id, SubBrand.name == name))
            if existing is None:
                sub_brands.create(db, brand_admin, SubBrandCreate(
                    brand_id=brand.id, name=name, description=description,
                    assigned_user_id=by_email[owner].id))
            elif not existing.description:
                existing.description = description
                db.commit()

        for name, email, sb_name in SEED_RECEPTIONISTS:
            sb = db.scalar(select(SubBrand).where(SubBrand.brand_id == brand.id, SubBrand.name == sb_name))
            ensure(name, email, Role.receptionist, brand_admin, sub_brand_id=sb.id)

        ids = {sb.name: sb.id for sb in db.scalars(select(SubBrand).where(SubBrand.brand_id == brand.id)).unique()}
        purged = _purge_seed_leads(db, ids)

        for i, (name, email, phone, sb_name, reason) in enumerate(SEED_LEADS):
            leads.create(db, None, LeadCreate(
                full_name=name, email=email, phone=phone, reason=reason, sub_brand_id=ids[sb_name]),
                f"seed-lead-{i:04d}")

        seed_demo_leads(db, ids, by_email.get(SEED_RECEPTIONISTS[0][1]))

        named = {name: 0 for name, *_ in SEED_SUB_BRANDS}
        for *_rest, sb_name, _reason in SEED_LEADS:
            named[sb_name] = named.get(sb_name, 0) + 1
        print(f"Seeded. All seeded users share the password: {SEED_PASSWORD}")
        if purged:
            print(f"  purged {purged} previously seeded check-ins")
        for email, user in by_email.items():
            print(f"  {user.role.value:<13} {email}")
        for name, _owner, _desc, demo in SEED_SUB_BRANDS:
            total = db.scalar(select(func.count()).select_from(Lead).where(Lead.sub_brand_id == ids[name])) or 0
            seeded = demo + named.get(name, 0)
            extra = total - seeded
            note = f"; +{extra} existing" if extra else ""
            print(f"  {name:<13} {seeded} seeded ({demo} demo + {named.get(name, 0)} named){note}")


def _bootstrap_super_admin(db) -> User:
    name, email = SUPER_ADMIN
    admin = User(full_name=name, email=email, role=Role.super_admin,
                 password_hash=hash_password(SEED_PASSWORD))
    db.add(admin)
    db.commit()
    return admin


def main() -> None:
    p = argparse.ArgumentParser(prog="app.cli")
    sub = p.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("create-super-admin", aliases=["create-admin"])
    a.add_argument("--email", required=True)
    a.add_argument("--name", required=True)
    sub.add_parser("seed")
    args = p.parse_args()
    if args.cmd in ("create-super-admin", "create-admin"):
        create_super_admin(args.email, args.name, getpass.getpass("Password (min 10 chars): "))
    else:
        seed()


if __name__ == "__main__":
    main()
