"""Role hierarchy: super_admin > admin (brands) > manager (sub-brands) > receptionist (one sub-brand).

Runs against a migrated Postgres given by TEST_DATABASE_URL; skipped otherwise. Every run
creates its own uniquely named brands/users, so it is safe to re-run on the same database.
"""
import os
import uuid

import pytest
from fastapi.testclient import TestClient

pytestmark = pytest.mark.skipif(not os.environ.get("TEST_DATABASE_URL"), reason="needs TEST_DATABASE_URL")

PASSWORD = "correct-horse-battery"


class Api:
    def __init__(self, app, email: str):
        self.c = TestClient(app)
        body = self.c.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD}).json()
        self.csrf = body["data"]["csrf_token"]

    def call(self, method: str, url: str, **kw):
        return self.c.request(method, f"/api/v1{url}", headers={"X-CSRF-Token": self.csrf}, **kw)

    def get(self, url, **kw): return self.call("GET", url, **kw)
    def post(self, url, **kw): return self.call("POST", url, **kw)
    def patch(self, url, **kw): return self.call("PATCH", url, **kw)

    def data(self, url, **kw):
        r = self.get(url, **kw)
        assert r.status_code == 200, (url, r.text)
        return r.json()["data"]


@pytest.fixture(scope="module")
def world():
    from app.core.database import SessionLocal
    from app.core.security import hash_password
    from app.main import app
    from app.modules.brands.models import Brand
    from app.modules.sub_brands.models import SubBrand
    from app.modules.users.models import Role, User

    tag = uuid.uuid4().hex[:8]
    ids: dict[str, object] = {}
    with SessionLocal() as db:
        def user(key, role, **kw):
            u = User(full_name=f"{key} {tag}", email=f"{key}.{tag}@t.io".lower(), role=role,
                     password_hash=hash_password(PASSWORD), **kw)
            db.add(u); db.flush(); ids[key] = u.id
            return u

        user("sa", Role.super_admin)
        brands = {k: Brand(name=f"Brand{k} {tag}") for k in "AB"}
        db.add_all(brands.values()); db.flush()
        admin_a, admin_b = user("adminA", Role.admin), user("adminB", Role.admin)
        admin_a.admin_brands = [brands["A"]]; admin_b.admin_brands = [brands["B"]]
        mgr = {k: user(f"m{k}", Role.manager, brand_id=brands[k[0]].id) for k in ("A1", "A2", "B1")}
        for k, m in mgr.items():
            sb = SubBrand(brand_id=brands[k[0]].id, name=f"Sub{k} {tag}", assigned_user_id=m.id)
            db.add(sb); db.flush(); ids[f"sb{k}"] = sb.id
        user("rA1", Role.receptionist, brand_id=brands["A"].id, sub_brand_id=ids["sbA1"])
        db.commit()
        ids.update(brandA=brands["A"].id, brandB=brands["B"].id)

    tc = TestClient(app)
    for k in ("A1", "A2", "B1"):
        r = tc.post("/api/v1/leads", headers={"Idempotency-Key": f"hier-{tag}-{k}"}, json={
            "full_name": f"Visitor {k}", "email": f"v{k}.{tag}@x.io", "phone": "+919820012345",
            "sub_brand_id": str(ids[f"sb{k}"]), "reason": "Hierarchy test"})
        assert r.status_code == 201, r.text
    return {"app": app, "tag": tag, "ids": ids,
            "as_": lambda key: Api(app, f"{key}.{tag}@t.io".lower())}


def names(rows, key="name"):
    return {r[key] for r in rows}


def test_brand_visibility_and_management(world):
    t, ids = world["tag"], world["ids"]
    sa, admin_a, mgr = world["as_"]("sa"), world["as_"]("adminA"), world["as_"]("mA1")
    assert names(admin_a.data("/brands")) == {f"BrandA {t}"}
    assert admin_a.get(f"/brands/{ids['brandB']}").status_code == 404
    assert admin_a.post("/brands", json={"name": f"Nope {t}"}).status_code == 403  # only super admin
    assert admin_a.patch(f"/brands/{ids['brandA']}", json={"description": "mine"}).status_code == 200
    assert admin_a.patch(f"/brands/{ids['brandB']}", json={"description": "x"}).status_code == 404
    assert admin_a.patch(f"/brands/{ids['brandA']}/status", json={"is_active": True}).status_code == 403
    assert names(mgr.data("/brands")) == {f"BrandA {t}"}
    assert mgr.patch(f"/brands/{ids['brandA']}", json={"description": "x"}).status_code == 403
    assert {f"BrandA {t}", f"BrandB {t}"} <= names(sa.data("/brands"))
    assert sa.post("/brands", json={"name": f"Created {t}"}).status_code == 201


def test_sub_brand_scope(world):
    t, ids = world["tag"], world["ids"]
    admin_a, mgr, rec = world["as_"]("adminA"), world["as_"]("mA1"), world["as_"]("rA1")
    assert names(admin_a.data("/sub-brands")) == {f"SubA1 {t}", f"SubA2 {t}"}
    assert names(mgr.data("/sub-brands")) == {f"SubA1 {t}"}
    assert names(rec.data("/sub-brands")) == {f"SubA1 {t}"}
    assert admin_a.get(f"/sub-brands/{ids['sbB1']}").status_code == 404
    assert mgr.get(f"/sub-brands/{ids['sbA2']}").status_code == 404
    # manager may edit their own sub-brand's details, but not status or assignment
    assert mgr.patch(f"/sub-brands/{ids['sbA1']}", json={"description": "d"}).status_code == 200
    assert mgr.patch(f"/sub-brands/{ids['sbA1']}/status", json={"is_active": True}).status_code == 403
    assert rec.patch(f"/sub-brands/{ids['sbA1']}", json={"description": "d"}).status_code == 403
    # cannot hand a sub-brand to a manager from another brand
    r = admin_a.patch(f"/sub-brands/{ids['sbA1']}/assignment", json={"assigned_user_id": str(ids["mB1"])})
    assert r.status_code == 422
    assert admin_a.patch(f"/sub-brands/{ids['sbA1']}/assignment",
                         json={"assigned_user_id": str(ids["mA2"])}).status_code == 200
    # the old manager loses access immediately; restore so other tests keep their fixture
    assert mgr.get(f"/sub-brands/{ids['sbA1']}").status_code == 404
    assert admin_a.patch(f"/sub-brands/{ids['sbA1']}/assignment",
                         json={"assigned_user_id": str(ids["mA1"])}).status_code == 200
    # ... and a brand-B admin can't create under brand A
    r = world["as_"]("adminB").post("/sub-brands", json={
        "brand_id": str(ids["brandA"]), "name": "x", "assigned_user_id": str(ids["mB1"])})
    assert r.status_code == 422


def test_lead_scope_follows_the_hierarchy(world):
    t = world["tag"]
    def seen(key):
        rows = world["as_"](key).data("/leads", params={"q": t, "page_size": 100})["items"]
        return {r["sub_brand"]["name"] for r in rows}
    assert seen("sa") == {f"SubA1 {t}", f"SubA2 {t}", f"SubB1 {t}"}
    assert seen("adminA") == {f"SubA1 {t}", f"SubA2 {t}"}
    assert seen("adminB") == {f"SubB1 {t}"}
    assert seen("mA2") <= {f"SubA1 {t}", f"SubA2 {t}"} and f"SubB1 {t}" not in seen("mA2")
    assert seen("mB1") == {f"SubB1 {t}"}
    assert seen("rA1") == {f"SubA1 {t}"}
    rows = world["as_"]("sa").data("/leads", params={"q": t})["items"]
    b1 = next(r for r in rows if r["sub_brand"]["name"] == f"SubB1 {t}")
    assert world["as_"]("adminA").get(f"/leads/{b1['id']}").status_code == 404
    assert world["as_"]("rA1").get(f"/leads/{b1['id']}").status_code == 404
    assert world["as_"]("adminB").get(f"/leads/{b1['id']}").status_code == 200
    exp = world["as_"]("adminA").get("/reports/leads/export", params={"q": t})
    assert exp.status_code == 200 and "SubB1" not in exp.text and "SubA2" in exp.text


def test_dashboard_is_scoped(world):
    d = world["as_"]("mB1").data("/dashboard/summary")
    assert (d["total_brands"], d["total_sub_brands"], d["total_managers"]) == (1, 1, 1)
    assert {b["name"] for b in d["by_brand"]} == {f"BrandB {world['tag']}"}
    assert world["as_"]("adminA").data("/dashboard/summary")["total_sub_brands"] == 2


def test_user_management_follows_rank_and_tenancy(world):
    t, ids = world["tag"], world["ids"]
    sa, admin_a, mgr, rec = (world["as_"](k) for k in ("sa", "adminA", "mA1", "rA1"))
    def new(role, email, **kw):
        return dict(full_name="New Person", email=f"{email}.{t}@t.io", password=PASSWORD, role=role, **kw)

    assert rec.get("/users").status_code == 403
    # you can only create tiers strictly below you
    assert admin_a.post("/users", json=new("admin", "x1", brand_ids=[str(ids["brandA"])])).status_code == 403
    assert admin_a.post("/users", json=new("super_admin", "x2")).status_code == 403
    assert mgr.post("/users", json=new("manager", "x3", brand_id=str(ids["brandA"]))).status_code == 403
    # ... inside your own brand / sub-brand
    assert admin_a.post("/users", json=new("manager", "x4", brand_id=str(ids["brandB"]))).status_code == 422
    assert admin_a.post("/users", json=new("manager", "x5", brand_id=str(ids["brandA"]))).status_code == 201
    assert admin_a.post("/users", json=new("receptionist", "x6", sub_brand_id=str(ids["sbB1"]))).status_code == 422
    assert mgr.post("/users", json=new("receptionist", "x7", sub_brand_id=str(ids["sbA2"]))).status_code == 422
    r = mgr.post("/users", json=new("receptionist", "x8", sub_brand_id=str(ids["sbA1"])))
    assert r.status_code == 201 and r.json()["data"]["brand_id"] == str(ids["brandA"])
    # placement is required for the role
    assert sa.post("/users", json=new("admin", "x9")).status_code == 422
    assert sa.post("/users", json=new("manager", "y1")).status_code == 422
    r = sa.post("/users", json=new("admin", "y2", brand_ids=[str(ids["brandA"]), str(ids["brandB"])]))
    assert r.status_code == 201 and len(r.json()["data"]["brand_ids"]) == 2

    # visibility: strictly lower tiers inside your tenancy only
    emails = lambda api: {u["email"] for u in api.data("/users")}
    mine = emails(admin_a)
    assert f"ma1.{t}@t.io" in mine and f"ra1.{t}@t.io" in mine
    assert f"mb1.{t}@t.io" not in mine and f"adminb.{t}@t.io" not in mine and f"admina.{t}@t.io" not in mine
    assert {u["role"] for u in admin_a.data("/users")} <= {"manager", "receptionist"}
    assert {u["role"] for u in mgr.data("/users")} == {"receptionist"}
    assert f"mb1.{t}@t.io" in emails(sa)
    assert admin_a.get(f"/users/{ids['mB1']}").status_code == 404
    assert admin_a.patch(f"/users/{ids['adminB']}", json={"full_name": "Hacked"}).status_code == 404
    assert mgr.patch(f"/users/{ids['mA2']}/status", json={"is_active": False}).status_code == 404
    assert admin_a.patch(f"/users/{ids['rA1']}", json={"sub_brand_id": str(ids["sbB1"])}).status_code == 422


def test_audit_log_is_limited_to_the_admins_own_brands(world):
    t = world["tag"]
    assert world["as_"]("mA1").get("/audit-logs").status_code == 403
    assert world["as_"]("rA1").get("/audit-logs").status_code == 403
    sa_actions = world["as_"]("sa").data("/audit-logs", params={"page_size": 100})["items"]
    assert any(a["user_name"] == f"sa {t}" or a["user_name"] for a in sa_actions)
    admin_logs = world["as_"]("adminA").data("/audit-logs", params={"page_size": 100})["items"]
    assert admin_logs and all(a["user_name"] and (t in a["user_name"]) for a in admin_logs)
    assert not any(a["user_name"] == f"adminB {t}" or a["user_name"] == f"mB1 {t}" for a in admin_logs)
