# Common Directory

The `common` directory contains reusable code shared across the API application. It keeps standard database fields, pagination shapes, and response formats consistent between modules.

## Files

- `models.py`: Defines shared SQLAlchemy types and column helpers, including UTC datetime handling, UUID primary keys, and created/updated timestamps.
- `pagination.py`: Defines the `Page[T]` response model used to return paginated items, total count, page number, and page size.
- `responses.py`: Defines the `ApiResponse[T]` model used for consistent API success responses.
- `__init__.py`: Marks `common` as a Python package.

## Why It Is Important

This directory provides shared building blocks that reduce duplicated code and keep API behavior consistent across modules. Changes here can affect many endpoints, so shared models and response formats should remain backward-compatible.
