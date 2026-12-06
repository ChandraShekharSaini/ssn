"""indexes for duplicate check-in detection

Revision ID: 0011
Revises: 0010

Speeds up "same person at the same sub-brand" lookups used by the duplicate guard and repeat-visit flags.
Index-only: no data or column changes.
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0011"
down_revision: Union[str, Sequence[str], None] = "0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index("ix_leads_sub_brand_phone", "leads", ["sub_brand_id", "phone"])
    op.create_index("ix_leads_sub_brand_email", "leads", ["sub_brand_id", "email"])


def downgrade() -> None:
    op.drop_index("ix_leads_sub_brand_email", table_name="leads")
    op.drop_index("ix_leads_sub_brand_phone", table_name="leads")
