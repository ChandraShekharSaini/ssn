# How Idempotency Keys Work in Check-In

This guide describes the behavior implemented in this repository. There are two separate protections:

- **Idempotency** recognizes a retry of the same API request.
- **Duplicate-visitor detection** recognizes a recent check-in by the same visitor.

![Frontend, API, and database flow for idempotency and duplicate detection](../../database-architecture/idempotency-duplicate-flow.png)

See the [SVG source](../../database-architecture/idempotency-duplicate-flow.svg) for the editable diagram.

## 1. The visitor submits the form

The shared React form in [`NewLead.tsx`](../apps/web/src/features/leads/NewLead.tsx) creates a random UUID for the current form attempt:

```ts
const idemKey = useRef(crypto.randomUUID());
```

It sends this key in an `Idempotency-Key` HTTP header with the form data. The public form posts to `/api/v1/leads`; the signed-in staff form posts to `/api/v1/leads/staff`.

The actual request uses Check-In field names. For example:

```json
{
  "full_name": "Asha Sharma",
  "email": "asha@example.com",
  "phone": "+919876543210",
  "extra_phones": [],
  "sub_brand_id": "00000000-0000-4000-8000-000000000001",
  "reason": "Interested in new windows",
  "store": "Hyderabad"
}
```

`full_name`, `phone`, `sub_brand_id`, and `reason` are required for the public form. `email` and `store` are optional. The header is required and must contain 8–128 characters.

The form keeps the same key for the same attempt, including if that request needs to be sent again. When the user chooses to start another check-in after success, the form generates a fresh key. This mechanism makes retries safe; it does not mean the browser automatically retries every failed request.

## 2. The API fingerprints the request

The endpoint in [`leads/router.py`](../apps/api/app/modules/leads/router.py) passes the body and key to `create_checkin` in [`leads/service.py`](../apps/api/app/modules/leads/service.py).

Before creating anything, the service calculates a SHA-256 fingerprint of the validated request data:

```python
request_hash = hashlib.sha256(data.model_dump_json().encode()).hexdigest()
```

The hash lets the API tell whether a previously used key is being replayed with the same data or incorrectly reused for changed data.

## 3. The API checks `idempotency_keys` first

The `idempotency_keys` table stores:

| Column | Purpose |
|---|---|
| `key` | Client-generated request key; unique across the table |
| `request_hash` | Fingerprint of the validated request |
| `lead_id` | Foreign key to the lead created for this request |
| `created_at` | When the key was stored |

It also has its own primary-key `id`. The SQLAlchemy definition is in [`leads/models.py`](../apps/api/app/modules/leads/models.py).

The API looks up the key before running the visitor duplicate check:

### Same key and same request data

The service finds the matching key and hash, loads its `lead_id`, and returns that original lead. It does not create another lead or send another notification.

### Same key and different request data

The key exists, but its stored hash differs from the new request hash. The API rejects the request rather than letting one key represent two different submissions.

### Key not found

The request may be new, so the API proceeds to the separate duplicate-visitor check.

## 4. The API checks for a recent duplicate visitor

This check uses the `leads` table; it is not the idempotency-key lookup. The service looks for a recent lead matching all of these conditions:

- Same `sub_brand_id`
- Same `channel`
- Created within the configured duplicate window (15 minutes by default)
- Same phone **or**, if an email was provided, the same email

If a match is found, the API returns that existing lead with `already_checked_in: true` and HTTP `200`. No new lead, idempotency-key row, audit entry, or second notification is created.

If no match is found, the service creates a new lead.

## 5. A new lead and its key are saved together

For a genuinely new check-in, the service adds the lead, its `idempotency_keys` row, and its audit record to the same database transaction, then commits. This keeps the lead and its retry record consistent: the transaction commits together or rolls back together.

After the commit, the service attempts to create notifications. Notification delivery is best-effort and does not undo the saved check-in.

### Typical results

| Situation | Result |
|---|---|
| New request, no recent visitor match | New lead; normally HTTP `201` |
| Same key and same body retried | Original lead returned; HTTP `200` |
| New key, but recent visitor match | Existing lead returned with `already_checked_in: true`; HTTP `200` |
| Existing key reused with changed body | Request rejected |

An idempotency row is stored for a newly created lead. When the separate duplicate-visitor check returns an existing lead, the service exits before inserting a key row for that attempt.

## 6. Idempotency is not duplicate detection

**Idempotency asks:** “Did this exact request already create a lead?” It uses the request key and hash.

**Duplicate detection asks:** “Was this visitor recently checked in to this same sub-brand through this same channel?” It uses lead fields and a time window.

So, the same request key protects against replaying one submission. A new key does not bypass the visitor duplicate check. A later visit outside the configured window can be recorded as another lead.

## 7. Database configuration and key cleanup

The API connects through `DATABASE_URL`. The local default is SQLite (`sqlite:///./check-in.sqlite3`); the request logic uses SQLAlchemy and is not hard-coded to MySQL.

The configured idempotency retention is 24 hours by default. `purge_expired_keys()` removes keys older than that setting when the cleanup function is run; after an old key has been purged, it is no longer available for replay lookup.

## Code locations

- Frontend key creation and request: [`NewLead.tsx`](../apps/web/src/features/leads/NewLead.tsx)
- Header validation and endpoints: [`leads/router.py`](../apps/api/app/modules/leads/router.py)
- Hashing, replay, duplicate check, and transaction: [`leads/service.py`](../apps/api/app/modules/leads/service.py)
- Idempotency table: [`leads/models.py`](../apps/api/app/modules/leads/models.py)
- Retention and duplicate-window settings: [`core/config.py`](../apps/api/app/core/config.py)
- Duplicate-check behavior test: [`test_duplicate_checkin.py`](../apps/api/tests/test_duplicate_checkin.py)
