# API Python packages

This document describes the Python packages in [`requirements.txt`](./requirements.txt). The requirements file pins package versions for the API deployment. Some entries are transitive dependencies: they are installed because another package needs them, even if the API does not import them directly.

## Application and web server

| Package | Pinned version | Functionality |
|---|---:|---|
| `fastapi` | 0.165.0 | Defines API endpoints, handles requests, validates input through Pydantic, and generates OpenAPI documentation. |
| `starlette` | 1.10.0 | ASGI web framework used by FastAPI for request/response handling, middleware, and related web features. |
| `uvicorn` | 0.54.0 | Runs the API as an ASGI server. |
| `anyio` | 4.16.0 | Provides asynchronous concurrency utilities used by FastAPI, Starlette, and Watchfiles. |
| `h11` | 0.16.0 | Implements HTTP/1.1 protocol handling for Uvicorn. |
| `httptools` | 0.9.0 | Provides an optional high-performance HTTP parser for Uvicorn. |
| `uvloop` | 0.23.0 (conditional) | Optional alternative event loop for Uvicorn; not installed on Windows, Cygwin, or PyPy. |
| `watchfiles` | 1.3.0 | Detects file changes, commonly used for automatic reload during development. |
| `websockets` | 17.4 | Provides WebSocket protocol support for Uvicorn. |
| `click` | 8.5.1 | Provides command-line interface utilities used by Uvicorn. |
| `pyyaml` | 6.0.4 | Reads YAML configuration when Uvicorn is configured with a YAML file. |

## Data validation and configuration

| Package | Pinned version | Functionality |
|---|---:|---|
| `pydantic` | 2.14.4 | Parses and validates structured data, including API request and response models. |
| `pydantic-core` | 2.50.5 | Low-level validation and serialization engine used by Pydantic. |
| `pydantic-settings` | 2.16.3 | Loads and validates application settings from environment variables and other configuration sources. |
| `python-dotenv` | 1.2.4 | Loads environment variables from `.env` files. |
| `annotated-types` | 0.8.0 | Supplies type-annotation metadata used for constrained and validated fields. |
| `annotated-doc` | 0.0.7 | Supports documentation metadata for annotated types used by FastAPI. |
| `typing-extensions` | 4.16.0 | Backports and supplies typing features used by the framework and its dependencies. |
| `typing-inspection` | 0.4.5 | Inspects Python type annotations for Pydantic and related packages. |

## Database

| Package | Pinned version | Functionality |
|---|---:|---|
| `sqlalchemy` | 2.0.58 | SQL toolkit and ORM for defining database models and querying databases. |
| `alembic` | 1.20.1 | Manages database schema migrations. |
| `greenlet` | 3.5.6 (conditional) | Supports SQLAlchemy's synchronous-to-asynchronous bridging on supported processor architectures. |
| `mako` | 1.4.3 | Template engine used by Alembic to generate migration files. |
| `markupsafe` | 3.0.4 | Provides string escaping used by Mako. |

## Authentication, cryptography, and push notifications

| Package | Pinned version | Functionality |
|---|---:|---|
| `argon2-cffi` | 25.1.0 | Hashes and verifies passwords using the Argon2 password-hashing algorithm. |
| `argon2-cffi-bindings` | 26.2.0 | Native bindings used by `argon2-cffi` to perform Argon2 operations. |
| `cryptography` | 51.0.1 | Provides cryptographic algorithms and primitives used by push-notification dependencies. |
| `pywebpush` | 2.5.0 | Sends encrypted Web Push notifications to subscribed clients. |
| `py-vapid` | 1.9.6 | Handles VAPID keys and signing used to identify a Web Push sender. |
| `http-ece` | 1.2.1 | Implements encryption and decryption for Web Push message content. |

## HTTP, networking, and email validation

| Package | Pinned version | Functionality |
|---|---:|---|
| `aiohttp` | 3.14.5 | Asynchronous HTTP client/server library used by the Web Push dependency. |
| `aiohappyeyeballs` | 2.7.1 | Helps `aiohttp` establish connections across IPv4 and IPv6 addresses. |
| `aiosignal` | 1.4.0 | Provides asynchronous signals used by `aiohttp`. |
| `frozenlist` | 1.8.0 | Provides immutable list-like data structures used by `aiohttp`. |
| `multidict` | 7.2.1 | Provides mappings that can store multiple values for a key, such as repeated HTTP headers. |
| `propcache` | 0.5.4 | Caches computed properties used by networking dependencies. |
| `yarl` | 1.25.1 | Parses and constructs URLs for `aiohttp`. |
| `requests` | 2.34.2 | Synchronous HTTP client used by `pywebpush`. |
| `urllib3` | 2.8.0 | Provides lower-level HTTP connections and connection pooling used by `requests`. |
| `certifi` | 2026.11.20 | Supplies a CA certificate bundle for verifying HTTPS connections. |
| `charset-normalizer` | 3.5.3 | Detects or normalizes text encodings in HTTP responses for `requests`. |
| `idna` | 3.20 | Supports internationalized domain names in URLs and email addresses. |
| `dnspython` | 2.9.2 | Provides DNS lookups used during email-address validation. |
| `email-validator` | 2.4.0 | Checks email address syntax and, when configured, domain information. |

## Other application utilities

| Package | Pinned version | Functionality |
|---|---:|---|
| `phonenumbers` | 9.0.44 | Parses, formats, and validates international phone numbers. |
| `opentelemetry-api` | 1.45.2 | Provides interfaces for application tracing and observability instrumentation. |
| `tzdata` | 2026.6 | Provides the IANA time-zone database for time-zone-aware date and time operations. |
| `attrs` | 26.1.0 | Utilities for defining classes with generated methods; used by networking dependencies. |
| `cffi` | 2.1.1 | Allows Python packages to call native C libraries. |
| `pycparser` | 3.12 (conditional) | Parses C declarations for `cffi`; excluded when running on PyPy. |

## Version and platform notes

- Versions shown here match the pinned entries in `requirements.txt`; update this document when that list changes.
- The `# via` comments in `requirements.txt` identify which package requires a dependency. Most entries are transitive rather than direct API dependencies.
- Conditional entries are installed only when their environment markers match. In particular, `uvloop` is excluded on Windows and Cygwin, while `greenlet` and `pycparser` have architecture or interpreter conditions.
