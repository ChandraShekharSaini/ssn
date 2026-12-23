# Users API Workflow

This document explains how a users API request reaches the users router, which service function handles it, and how the response is returned.

## Request flow

```mermaid
flowchart TD
    A["HTTP request"] --> B["FastAPI app<br/>app/main.py"]
    B --> C["API router<br/>/api/v1"]
    C --> D["Users router<br/>/users"]
    D --> E{"Match method and path"}
    E --> F["Validate path, query, and body"]
    F --> G["Resolve Db and SubBrandAdminUser"]
    G --> H{"Valid session and sufficient role?"}
    H -->|No| X["Return authentication or permission error"]
    H -->|Yes| I{"Endpoint"}

    I -->|GET /users| L["service.list_users"]
    I -->|POST /users| N["service.create"]
    I -->|GET /users/{user_id}| Q["service.get"]
    I -->|PATCH /users/{user_id}| U["service.update"]
    I -->|PATCH /users/{user_id}/status| S["service.set_status"]

    L --> READ["Apply row-level scope and read from database"]
    Q --> READ
    N --> WRITE["Validate role and placement<br/>Hash password; enforce manager plan limit"]
    U --> WRITE2["Check scope and changes<br/>Hash password if changed; enforce manager plan limit"]
    S --> WRITE3["Check scope and status safeguards<br/>Enforce manager plan limit"]

    WRITE --> SAVE["Write changes, record audit event, and commit"]
    WRITE2 --> SAVE
    WRITE3 --> SAVE
    SAVE --> RESPONSE["Wrap result in ApiResponse<br/>Serialize as UserOut"]
    READ --> RESPONSE
    RESPONSE --> Z["HTTP response"]
```

The users router prefix is `/users` and the API router prefix is `/api/v1`, so all users endpoints start with `/api/v1/users`.

## Authentication and authorization

Every endpoint requires `SubBrandAdminUser`, meaning the caller must be signed in and have the `sub_brand_admin` role or a higher role (`admin` or `super_admin`). The `CurrentUser` dependency validates the session cookie, session expiry, and active account. For `POST` and `PATCH` requests, it also validates the `X-CSRF-Token` header.

The `Db` dependency provides a SQLAlchemy session. The service layer applies row-level access rules using the caller's role and brand/sub-brand scope; passing the router's role check does not by itself grant access to every user record.

## Endpoint-to-service mapping

| HTTP request | Router function | Input | Service call |
|---|---|---|---|
| `GET /api/v1/users` | `list_users` | Optional `role`, `is_active`, `brand_id`, and `sub_brand_id` query filters | `service.list_users(db, actor, role, is_active, brand_id, sub_brand_id)` |
| `POST /api/v1/users` | `create_user` | `UserCreate` JSON body | `service.create(db, actor, body)` |
| `GET /api/v1/users/{user_id}` | `get_user` | UUID path parameter | `service.get(db, actor, user_id)` |
| `PATCH /api/v1/users/{user_id}` | `update_user` | UUID path parameter and `UserUpdate` JSON body | `service.update(db, actor, user_id, body)` |
| `PATCH /api/v1/users/{user_id}/status` | `set_user_status` | UUID path parameter and `StatusUpdate` JSON body | `service.set_status(db, actor, user_id, body.is_active)` |

The request schemas validate types and basic constraints before the service is called. For example, `UserCreate` validates the name, email, password length, and role; placement requirements depend on the selected role and are checked by the service.

## What each service does

- `list_users` applies the actor's user scope, optional filters, and ordering, then returns matching users.
- `get` loads one user and checks that the actor may access that record (users can also retrieve their own record).
- `create` checks that the actor may create the requested role, validates the new user's brand/sub-brand/store placement, hashes the password, checks manager plan limits, writes the user, records an audit event, and commits.
- `update` loads an in-scope user, applies editable fields, hashes a new password if supplied, validates placement/store changes, records an audit event, and commits.
- `set_status` loads an in-scope user, prevents self-deactivation and deactivation that would leave active sub-brands unassigned, updates the status, records an audit event, and commits.

The users service performs its SQLAlchemy queries directly; this module does not have a separate users repository.

## Response and errors

Successful results are returned in the shared `ApiResponse` format:

```json
{
  "success": true,
  "message": "User created",
  "data": {}
}
```

The `data` value is serialized according to `UserOut`. List requests return a list of users. Create requests use HTTP `201`; other successful requests use HTTP `200`. Authentication, permission, validation, not-found, conflict, and business-rule errors are handled by the application's shared exception handlers.
