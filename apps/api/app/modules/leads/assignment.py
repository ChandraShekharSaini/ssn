"""Who gets a new check-in.

The strategy is a single swappable object: replace `strategy` (or call `set_strategy`) with
your own `AssignmentStrategy` to change the algorithm without touching `leads.service`.

The default is round robin over the sub-brand's active managers, ordered by account creation,
using `SubBrand.last_assigned_user_id` as the cursor. Callers must hold a write lock on the
sub-brand row (SELECT ... FOR UPDATE) so two concurrent check-ins cannot pick the same manager.
"""
from typing import Protocol

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.sub_brands.models import SubBrand
from app.modules.users.models import Role, User


class AssignmentStrategy(Protocol):
    def pick(self, db: Session, sub_brand: SubBrand) -> User | None:
        """Return the user the new check-in is assigned to, or None if nobody can take it."""


class RoundRobin:
    def pick(self, db: Session, sub_brand: SubBrand) -> User | None:
        managers = list(db.scalars(
            select(User)
            .where(User.role == Role.manager, User.sub_brand_id == sub_brand.id, User.is_active.is_(True))
            .order_by(User.created_at, User.id)
        ))
        if not managers:
            # No manager on the desk yet: the sub-brand's owner takes it, so check-ins never fail.
            owner = db.get(User, sub_brand.assigned_user_id)
            return owner if owner is not None and owner.is_active else None

        ids = [m.id for m in managers]
        last = sub_brand.last_assigned_user_id
        nxt = managers[(ids.index(last) + 1) % len(managers)] if last in ids else managers[0]
        sub_brand.last_assigned_user_id = nxt.id
        return nxt


strategy: AssignmentStrategy = RoundRobin()


def set_strategy(new: AssignmentStrategy) -> None:
    global strategy
    strategy = new
