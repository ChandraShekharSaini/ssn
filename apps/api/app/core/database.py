from collections.abc import Iterator
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

# Load database configuration from application settings.
_settings = get_settings()


# Create a database engine with appropriate settings for SQLite or other databases.
def create_database_engine(database_url: str) -> Engine:
    # Configure SQLite-specific connection settings and database features.
    if database_url.startswith("sqlite"):
        sqlite_engine = create_engine(
            database_url,
            connect_args={"check_same_thread": False, "timeout": 30},
            pool_pre_ping=True,
        )

        # Run these configurations whenever SQLite opens a new connection.
        @event.listens_for(sqlite_engine, "connect")
        def _enable_sqlite_foreign_keys(connection, _record) -> None:
            # Enable foreign key constraints to maintain relational data integrity.
            cursor = connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

            # Register a custom SQL function for timezone conversion.
            connection.create_function(
                "timezone", 2, _sqlite_timezone, deterministic=True
            )

        return sqlite_engine

    # Configure connection pooling and health checks for server-based databases.
    return create_engine(
        database_url,
        pool_size=_settings.db_pool_size,
        max_overflow=_settings.db_max_overflow,
        pool_pre_ping=True,
        connect_args={"prepare_threshold": None},
    )


# Convert an ISO timestamp from UTC into the requested timezone for SQLite queries.
def _sqlite_timezone(timezone_name: str, value: str | None) -> str | None:
    # Return None when no timestamp is provided.
    if value is None:
        return None

    # Parse the stored ISO timestamp.
    timestamp = datetime.fromisoformat(value)

    # Treat timestamps without timezone information as UTC.
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=UTC)

    # Convert to the requested timezone and return the result without timezone metadata.
    return timestamp.astimezone(ZoneInfo(timezone_name)).replace(tzinfo=None).isoformat()


# Create the database engine using the configured database URL.
engine = create_database_engine(_settings.database_url)

# Create reusable database sessions without expiring objects after commit.
SessionLocal = sessionmaker(engine, expire_on_commit=False)


# Base class for defining SQLAlchemy database models.
class Base(DeclarativeBase):
    pass


# Provide one database session per request and automatically close it afterward.
def get_db() -> Iterator[Session]:
    """Yield a database session; application services handle commits and rollbacks."""
    with SessionLocal() as session:
        yield session
