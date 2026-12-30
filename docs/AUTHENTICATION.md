# Authentication and authorization guide

This guide explains how sign-in works in this application, how the browser stays signed in, how the API protects requests, and how roles limit access.

## 1. The short version

The app uses **server-side sessions carried in an HTTP-only cookie**. It does not use JWTs.

```text
Email + password
      │
      ▼
API verifies password and creates a session
      │
      ├── Browser gets an HTTP-only `session` cookie
      ├── Browser app gets a separate CSRF token
      └── Database stores the session-token hash and session details
                    │
                    ▼
Each protected API request validates the session
      │
      ├── POST/PATCH/DELETE also validate the CSRF token
      └── Endpoint/service checks role and record scope
```

The cookie contains a random session secret, not a password or user profile. The database stores a SHA-256 hash of that secret rather than the raw value.

## 2. Important terms

| Term           | Meaning in this project                                                                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication | Verifying which user is making a request.                                                                                                                                    |
| Authorization  | Deciding what that authenticated user may do or see.                                                                                                                         |
| Password hash  | One-way Argon2id representation of the password in `users.password_hash`. It is verified, not decrypted.                                                                     |
| Session token  | Random secret generated at login and sent in the browser's `session` cookie.                                                                                                 |
| `token_hash`   | SHA-256 hash of the session token, stored in the `auth_sessions` table and used to find the session.                                                                         |
| CSRF token     | A second random value returned to the frontend and sent in `X-CSRF-Token` on requests that can change data. It is not the session token and does not authenticate by itself. |
| JWT            | Not used by this application. The session is looked up in the database on each protected request.                                                                            |

## 3. End-to-end login

1. The user submits an email and password to `POST /api/v1/auth/login`.
2. FastAPI validates the request with `LoginRequest`: valid email syntax and a non-empty password up to 256 characters.
3. The auth service trims and lowercases the email and checks the login rate limit for the client-IP/email pair.
4. It loads the account and verifies the password with Argon2id. If the account does not exist, it verifies against a dummy Argon2 hash to reduce timing differences.
5. Invalid credentials or an inactive account are rejected with the same authentication message.
6. On success, the server generates two independent random values:
   - A session token for the cookie.
   - A CSRF token for mutating requests.
7. The API stores an `AuthSession` row with the SHA-256 session-token hash, CSRF token, user ID, creation time, and expiration time. It also records a successful login audit event and removes expired session rows.
8. The API responds with the raw session token as an HTTP-only cookie and returns the user summary plus CSRF token in JSON.

The password is never returned, and the raw session token is not stored in the database.

### Login request

```http
POST /api/v1/auth/login
Content-Type: application/json
```

```json
{
  "email": "person@example.com",
  "password": "your-password"
}
```

### Successful response shape

```json
{
  "success": true,
  "message": null,
  "data": {
    "user": {
      "id": "user-uuid",
      "full_name": "Example User",
      "email": "person@example.com",
      "role": "manager",
      "is_active": true,
      "brand_ids": [],
      "brand_id": "brand-uuid",
      "sub_brand_id": "sub-brand-uuid",
      "store": "Bangalore"
    },
    "csrf_token": "random-csrf-value"
  }
}
```

Actual placement fields vary by role. For example, admins use `brand_ids`; sub-brand admins have a `brand_id`; managers have a `sub_brand_id` and may have a `store`.

## 4. What the browser stores

The response sets a cookie named `session`. The cookie contains only the random session token:

- `HttpOnly`: frontend JavaScript cannot read it.
- `Path=/`: it is sent to API paths on that host.
- `Max-Age`: matches `SESSION_TTL_MINUTES` (12 hours by default).
- `Secure`: controlled by `COOKIE_SECURE`.
- `SameSite`: `Lax` when `COOKIE_SECURE=false`; `None` when `COOKIE_SECURE=true`.

The frontend does **not** put the cookie or password in local storage. It keeps the CSRF token in JavaScript memory and stores a small `has_session` local-storage hint to decide whether it is worth calling `/auth/me` after a page reload. That hint is not proof of login; only the API-validated cookie session is authoritative.

The login page may optionally remember the email address, but it does not remember the password.

## 5. Authenticated API request flow

The frontend's Axios client uses `withCredentials: true`, so the browser includes the cookie in API requests. On the server, `get_current_user` in `app/core/permissions.py`:

1. Reads the `session` cookie. Missing cookie means `401 Not authenticated`.
2. Hashes the cookie token with SHA-256.
3. Looks up the matching `AuthSession` and joins its `User`.
4. Rejects a missing session, expired session, or inactive user with `401`.
5. For a method other than `GET`, `HEAD`, or `OPTIONS`, compares the request's `X-CSRF-Token` header with the session's CSRF value using a constant-time comparison. A mismatch returns `403 Invalid CSRF token`.
6. Returns the authenticated `User` to the route.

The frontend interceptor in `apps/web/src/lib/api.ts` adds `X-CSRF-Token` to non-GET Axios requests when a token is available. The API is authoritative: a client-side route guard or hidden button is not a security boundary.

## 6. Session restoration after a page reload

The session token is HTTP-only, so the app cannot read it to rebuild the React user state. Instead:

1. After a successful login, `AuthContext` saves the `has_session` hint.
2. On application startup, `AuthProvider` checks that hint.
3. If present, it calls `GET /api/v1/auth/me`; the browser automatically attaches the cookie.
4. The API validates the session through `CurrentUser` and returns the user plus the session's CSRF token.
5. The frontend repopulates its in-memory user and CSRF state.
6. If restoration fails, the frontend clears the hint and treats the user as signed out.

If there is no hint (for example, a visitor opening the public check-in page), the app skips the restoration request. The hint is only an optimization; it cannot grant access.

## 7. CSRF protection

Browsers attach cookies automatically. A malicious site could try to make a browser send a state-changing request to the API. CSRF protection requires a second value that the other site cannot normally read:

```http
Cookie: session=<browser-managed-session-token>
X-CSRF-Token: <token returned by login or /auth/me>
```

The API checks the CSRF header for unsafe methods. `GET`, `HEAD`, and `OPTIONS` are treated as safe and do not require it. A CSRF token alone is not enough to authenticate; the matching session cookie is still required.

The frontend obtains the CSRF token from the login response or `/auth/me`. When testing manually in Postman, first log in, retain the cookie, then copy `data.csrf_token` into the `X-CSRF-Token` header for `POST`, `PATCH`, and `DELETE` requests. A `GET` request such as `/auth/me` does not need the CSRF header.

## 8. Authentication versus role and data scope

Passing authentication means only that the API identified an active user with a valid session. The API then applies authorization separately.

The role hierarchy is:

```text
super_admin > admin > sub_brand_admin > manager
```

- `CurrentUser` requires a valid session, but no minimum role.
- `AdminUser` means admin or higher.
- `SubBrandAdminUser` means sub-brand admin or higher.
- `SuperAdminUser` means super admin only.

Role dependencies check the minimum tier. Row-level tenant scope is enforced in services and repositories using `app/core/access.py`. For example, being an admin does not grant access to every brand—only assigned brands. The backend must enforce both the required role and the relevant row scope.

Accounts are **not self-signup**. Authorized users create accounts through `POST /api/v1/users`. A super admin can create any role; other creators can create only lower roles. New accounts must be active to log in.

## 9. Auth endpoints

All paths are under `/api/v1`.

| Method and path              | Purpose                                                                                                             | Session / CSRF                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `POST /auth/login`           | Verify credentials, create session, set cookie, return user and CSRF token.                                         | No existing session required.                                               |
| `POST /auth/logout`          | Delete the session matching the supplied cookie and clear the cookie. Calling logout without a session is harmless. | No `CurrentUser` dependency; the frontend may still attach its CSRF header. |
| `GET /auth/me`               | Validate the session and return current user plus CSRF token.                                                       | Session cookie required; no CSRF header.                                    |
| `PATCH /auth/me`             | Change the current user's display name. Email and role are managed elsewhere.                                       | Session cookie and CSRF header required.                                    |
| `POST /auth/change-password` | Verify current password, change password, and remove other sessions.                                                | Session cookie and CSRF header required.                                    |

Other admin endpoints may create accounts or reset another user's password under their role and scope rules.

### Profile and password rules

- Profile name is whitespace-normalized and must contain at least two characters.
- New password must be 10–256 characters; current password must be provided.
- A user cannot change their password to the same value as the current password.
- A successful self-service password change keeps the current session but signs out the user's other sessions.
- An administrator may set a user's password through user management; this is a different operation from self-service password change.

## 10. Expiration, deactivation, logout, and rate limits

- Session lifetime defaults to 720 minutes (`SESSION_TTL_MINUTES`). The cookie and database expiration use that setting.
- Every protected request checks expiration and `User.is_active`, so deactivating an account prevents its sessions from authenticating.
- Logout deletes only the session matching the caller's cookie token hash, then instructs the browser to clear the cookie.
- Login permits 5 failed attempts per IP/email pair within 300 seconds by default. A successful login clears that pair's counter.
- Wrong current-password attempts use a per-user password-change limit with the same configured attempt count/window.
- The current rate-limit counters live in process memory, not in the database; restarting a worker resets them, and separate API workers do not share counters.
- Expired session rows are cleaned during a successful login. Even before cleanup, an expired row cannot authenticate.

The login rate limit is an availability safeguard, not a substitute for strong passwords or deployment-level protections.

## 11. Cookie, CORS, and deployment settings

Relevant API settings are defined in `apps/api/app/core/config.py`:

| Setting                           | Purpose                                                          |
| --------------------------------- | ---------------------------------------------------------------- |
| `SESSION_TTL_MINUTES`             | Cookie and server-session lifetime; default 720 minutes.         |
| `COOKIE_SECURE`                   | Set `Secure` on the cookie and select `SameSite=None` when true. |
| `CORS_ORIGINS`                    | Explicit browser origins allowed by the API.                     |
| `LOGIN_RATE_LIMIT_ATTEMPTS`       | Failed login attempts allowed per IP/email key; default 5.       |
| `LOGIN_RATE_LIMIT_WINDOW_SECONDS` | Login rate-limit window; default 300 seconds.                    |

The frontend uses `withCredentials: true`; the API CORS middleware also enables credentials. For a separate HTTPS frontend/API deployment, configure the exact frontend origin in `CORS_ORIGINS` and set `COOKIE_SECURE=true`. Cross-site cookies require HTTPS when using `SameSite=None`. For local Vite development, the default is `COOKIE_SECURE=false`, `SameSite=Lax`, and the default allowed origin is `http://localhost:5173`.

`SECRET_KEY` is a required application setting, but the current session token is generated with Python's secure random generator and is not a JWT signed with that key.

## 12. Test the flow with Postman

1. Set the API base URL, normally `http://localhost:8000`.
2. Send `POST {{baseUrl}}/api/v1/auth/login` with valid credentials.
3. Confirm the response is successful and copy `data.csrf_token`.
4. Confirm Postman retained the `session` cookie for the same host.
5. Send `GET {{baseUrl}}/api/v1/auth/me`. No body or CSRF header is needed. A successful response proves the cookie-backed session works.
6. To test a protected state-changing request, send the session cookie automatically and add `X-CSRF-Token: <csrf_token>`.
7. Send `POST {{baseUrl}}/api/v1/auth/logout`; the response clears the cookie and deletes that session.

Common results:

| Status                   | Typical cause                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `401`                    | Missing cookie, invalid/expired session, inactive user, or invalid credentials at login. |
| `403 Invalid CSRF token` | Missing or stale CSRF header, or a token copied from a different login session.          |
| `403` permission denied  | User authenticated, but role or authorization rules reject the operation.                |
| `422`                    | Request body or query parameters do not satisfy the endpoint schema.                     |
| `429`                    | Login or current-password attempts exceeded the configured limit.                        |

If you log in again, use the new CSRF token with the new session cookie. Do not copy real cookies, CSRF tokens, or passwords into tickets, screenshots, source code, or shared Postman collections.

## 13. Where the implementation lives

| File                                         | Responsibility                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `apps/web/src/pages/Login.tsx`               | Login form and error display.                                                              |
| `apps/web/src/features/auth/AuthContext.tsx` | Frontend user state, login/logout actions, and session restoration.                        |
| `apps/web/src/lib/api.ts`                    | Axios base URL, cookies, CSRF request header, and API error conversion.                    |
| `apps/web/src/app/router.tsx`                | Frontend route guards; convenience only, not the security boundary.                        |
| `apps/api/app/modules/auth/router.py`        | Login, logout, current-user, profile, and password endpoints.                              |
| `apps/api/app/modules/auth/service.py`       | Credential verification, session creation, logout, password changes, and login throttling. |
| `apps/api/app/core/security.py`              | Argon2id password hash/verification, secure token generation, and SHA-256 token hashing.   |
| `apps/api/app/core/permissions.py`           | Cookie-session validation, CSRF check, and role dependencies.                              |
| `apps/api/app/modules/auth/models.py`        | `AuthSession` ORM model and `auth_sessions` database table.                                |
| `apps/api/app/modules/auth/schemas.py`       | Validated auth request and response shapes.                                                |
| `apps/api/app/core/config.py`                | Session, cookie, CORS, and rate-limit settings.                                            |
| `apps/api/app/core/access.py`                | Row-level brand/sub-brand/user scoping helpers.                                            |
| `apps/api/app/core/exceptions.py`            | Consistent JSON errors, including 401 and 403 errors.                                      |
| `apps/api/app/modules/users/service.py`      | Authorized account creation and administrative user management.                            |
