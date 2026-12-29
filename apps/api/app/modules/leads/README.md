# Leads API

The Leads API records visitor check-ins and customer enquiries, assigns them to managers, and supports searching, follow-up visits, imports, photos, and file attachments.

All routes below are relative to:

```text
{{baseUrl}}/api/v1
```

For example, `POST /leads` is `POST {{baseUrl}}/api/v1/leads`.

An importable Postman collection covering these routes, plus login, is available at [leads.postman_collection.json](../../../../../postman/leads.postman_collection.json).

## Authentication and access

- `POST /leads` is the public reception check-in endpoint. It does not require a staff session.
- Other lead routes require the `session` cookie from `POST /api/v1/auth/login`.
- Authenticated `POST`, `PATCH`, and `DELETE` requests also require `X-CSRF-Token`, using the `csrf_token` returned by login.
- Access is scoped by role: super admins can access all leads; admins can access leads in their assigned brands; sub-brand admins can access their sub-brands; managers can access leads assigned to them.
- `POST /leads/import` requires a sub-brand admin or higher and the destination sub-brand must be within the user's management scope.

Example headers for an authenticated mutation:

```http
Cookie: session=<session-cookie-value>
X-CSRF-Token: <csrf-token>
Content-Type: application/json
```

The Postman login request stores the session and CSRF values as collection variables. Set `loginEmail` and `loginPassword`, then run **POST Login** before testing protected routes.

## Endpoints

| Method and path | Purpose | Access |
|---|---|---|
| `POST /leads` | Create a public visitor check-in | Public |
| `GET /leads` | Search and page through visible leads | Session |
| `POST /leads/staff` | Create a staff-recorded check-in or phone enquiry | Session |
| `POST /leads/assignment-preview` | Preview a manager assignment without creating a lead | Session |
| `POST /leads/import` | Preview or import a CSV/XLSX file | Sub-brand admin or higher |
| `GET /leads/{lead_id}` | Get one lead | Session |
| `PATCH /leads/{lead_id}` | Update lead fields | Session |
| `PATCH /leads/{lead_id}/assignee` | Reassign a lead | Session |
| `GET /leads/{lead_id}/photo` | Download the check-in photo, if present | Session |
| `GET /leads/{lead_id}/visits` | List a lead's return visits | Session |
| `POST /leads/{lead_id}/visits` | Record a return visit | Session |
| `GET /leads/{lead_id}/files` | List attached files | Session |
| `POST /leads/{lead_id}/files` | Upload an attachment | Session |
| `GET /leads/{lead_id}/files/{file_id}` | Download an attachment | Session |
| `DELETE /leads/{lead_id}/files/{file_id}` | Delete an attachment | Session |

`{lead_id}` and `{file_id}` are UUIDs returned by the API. Use IDs from existing records in requests that operate on a lead.

## Create a public check-in

### `POST /leads`

Send JSON and a required `Idempotency-Key` header (8–128 characters). The public endpoint is rate-limited per client IP.

```http
Idempotency-Key: {{$guid}}
Content-Type: application/json
```

```json
{
  "full_name": "Asha Sharma",
  "email": "asha@example.com",
  "phone": "+919876543210",
  "extra_phones": [],
  "sub_brand_id": "00000000-0000-4000-8000-000000000001",
  "reason": "Interested in new windows",
  "store": "Hyderabad",
  "location": "Banjara Hills"
}
```

Required fields: `full_name`, `phone`, `sub_brand_id`, and `reason`. `email`, `extra_phones`, `store`, `location`, `lead_source`, `customer_type`, `project_stage`, `product_category`, `drawing_link`, `notes`, and `event_id` are optional.

The selected sub-brand and parent brand must be active. If supplied, `store` must be an active location of that sub-brand and `event_id` must refer to an open event belonging to it. Phone numbers are validated and normalized to E.164 using the configured default region. Up to four extra phone numbers are accepted.

The response contains a limited `data` object with the new check-in ID, name, reason, brand, sub-brand, store, assigned manager, repeat count, and flags. It intentionally does not return the visitor's contact details.

If the same person checks in to the same sub-brand and channel within the configured duplicate window (15 minutes by default), the earlier check-in is returned instead of creating another. An identical retry with the same idempotency key returns the original result. Reusing an idempotency key with different request data is rejected. A newly created check-in normally returns `201`; a replay or duplicate returns `200`.

## Staff check-in

### `POST /leads/staff`

This endpoint requires a session, CSRF token, and `Idempotency-Key`. Its request extends the public check-in fields:

```json
{
  "full_name": "Ravi Kumar",
  "email": "ravi@example.com",
  "phone": "+919876543210",
  "extra_phones": [],
  "sub_brand_id": "00000000-0000-4000-8000-000000000001",
  "reason": "Asked about security doors",
  "channel": "walk_in",
  "assigned_user_id": null,
  "attended_by_id": null,
  "store": "Hyderabad",
  "location": "Jubilee Hills",
  "lead_source": "Referral",
  "customer_type": "new",
  "project_stage": "Planning",
  "product_category": "Doors"
}
```

`store`, `location`, `lead_source`, and `customer_type` are required for staff requests. `channel` defaults to `walk_in`; allowed values are `walk_in`, `phone`, and `import`. `assigned_user_id` may select an eligible manager; omit it or use `null` for automatic assignment. `attended_by_id` optionally records the team member currently attending the visitor.

Allowed values:

- `lead_source`: `Referral`, `Website`, `Social media`, `Advertisement`, `Architect/Designer`, `Other`
- `customer_type`: `new`, `existing`
- `project_stage`: `Planning`, `Construction`, `Renovation`, `Ready to install`
- `product_category`: `Windows`, `Doors`, `Security doors`, `Other`

## Preview assignment

### `POST /leads/assignment-preview`

Requires a session and CSRF token. This does not create a lead; it returns the proposed manager and whether the customer appears to be returning.

```json
{
  "sub_brand_id": "00000000-0000-4000-8000-000000000001",
  "phone": "+919876543210",
  "email": "ravi@example.com",
  "store": "Hyderabad"
}
```

`email` and `store` are optional. The endpoint uses `POST` so phone and email are not placed in the URL.

## List and retrieve leads

### `GET /leads`

Requires a session. Supports these query parameters:

| Parameter | Meaning |
|---|---|
| `q` | Search name, email, phone, and extra phone numbers |
| `brand_id`, `sub_brand_id` | Filter by brand or sub-brand UUID |
| `assigned_user_id`, `created_by` | Filter by manager or creator UUID |
| `date_from`, `date_to` | Filter by creation time; `date_to` is exclusive |
| `sort` | `desc` (default, newest first) or `asc` |
| `repeat` | `true` for repeat walk-ins, `false` for first-time walk-ins |
| `status` | `new`, `in_progress`, `won`, or `lost` |
| `channel` | `walk_in`, `phone`, or `import` |
| `lead_source`, `customer_type`, `project_stage`, `product_category` | Filter by the corresponding field values |
| `store`, `event_id` | Filter by store name or event UUID |
| `page` | Page number; defaults to `1` |
| `page_size` | Items per page; defaults to `20`, maximum `100` |

Example:

```http
GET /api/v1/leads?page=1&page_size=20&sort=desc&status=new&sub_brand_id=<uuid>
```

The JSON response is wrapped in `data`; the page contains `items`, `total`, `page`, and `page_size`. Each lead includes its IDs/names for brand, sub-brand, manager, and creator, visitor details, status and sales details, repeat-visit information, and `has_photo`.

### `GET /leads/{lead_id}`

Returns the full lead representation for a lead visible to the caller. A record that is missing or outside the caller's scope returns `404`.

## Update and reassign

### `PATCH /leads/{lead_id}`

Requires a session and CSRF token. Send only fields to change:

```json
{
  "status": "in_progress",
  "notes": "Customer requested a follow-up next week",
  "quotation_value": 25000
}
```

Updatable fields include `full_name`, `email`, `phone`, `extra_phones`, `reason`, `status`, `store`, `location`, `lead_source`, `customer_type`, `project_stage`, `product_category`, `drawing_link`, `notes`, `event_id`, `quotation_value`, and `order_value`. Unknown fields are rejected. A supplied store or event must belong to the lead's sub-brand. Status values are `new`, `in_progress`, `won`, and `lost`.

### `PATCH /leads/{lead_id}/assignee`

Requires a session and CSRF token. The selected ID must be an eligible manager in the same sub-brand:

```json
{
  "assigned_user_id": "00000000-0000-4000-8000-000000000003"
}
```

## Return visits

### `GET /leads/{lead_id}/visits`

Returns recorded visits for the lead, newest first.

### `POST /leads/{lead_id}/visits`

Requires a session and CSRF token:

```json
{
  "attended_by_id": "00000000-0000-4000-8000-000000000003",
  "note": "Discussed measurements and next steps"
}
```

Both fields are optional. When `attended_by_id` is omitted, the current user is selected if they are an eligible attendant; otherwise, the lead's assigned manager is selected.

## Photos and file attachments

### `GET /leads/{lead_id}/photo`

Returns the photo bytes with the stored media type. A `404` with `No photo for this check-in` means the lead exists but has no photo attached. This endpoint downloads a photo; it does not upload one.

### `GET /leads/{lead_id}/files`

Returns attachment metadata: `id`, `filename`, `content_type`, `size`, and `created_at`.

### `POST /leads/{lead_id}/files?filename=<name>`

Requires a session and CSRF token. Send the **raw file bytes**, not JSON or multipart form data. `filename` is a required query parameter (maximum 255 characters). Only PDF, JPEG, and PNG file content is accepted; maximum size is 4 MB and maximum count is five attachments per lead.

### `GET /leads/{lead_id}/files/{file_id}`

Returns the file bytes for an attachment belonging to that lead.

### `DELETE /leads/{lead_id}/files/{file_id}`

Requires a session and CSRF token. Deletes the specified attachment and returns a success envelope.

## Import leads

### `POST /leads/import?sub_brand_id=<uuid>&dry_run=true`

Requires a session and sub-brand admin or higher. Send the CSV or `.xlsx` file as the raw request body. `sub_brand_id` is required; `event_id` is optional; `dry_run` defaults to `true`.

- `dry_run=true` validates and previews rows without creating leads.
- Set `dry_run=false` to save valid rows.
- Maximum upload size is 2 MB; maximum 500 data rows and 40 columns.
- `.xlsx` reads the first worksheet. Old `.xls` files are not supported.
- Rows for customers already in the sub-brand (matching phone or email) are skipped.
- Rows are assigned to eligible managers automatically. The sub-brand must be active and have an active manager.

The first row is treated as column headers. Common recognized headers include:

| Data | Recognized examples |
|---|---|
| Name | `name`, `full_name`, `customer`, `customer_name` |
| Phone | `phone`, `mobile`, `contact`, `phone_number` |
| Additional phones | `phone2`, `alternate_phone`, `other_phones` |
| Email | `email`, `email_address` |
| Store | `store`, `showroom`, `branch` |
| Customer area | `location`, `area`, `city`, `address` |
| Source/type/stage/product | `lead_source`, `customer_type`, `project_stage`, `product_category` |
| Reason/notes | `reason`, `enquiry`, `notes`, `remarks` |

Import rows use the same phone, source, stage, and product rules as individual leads. If a row has an invalid value or an unknown store, it is reported as an error while other rows continue. The response includes `dry_run`, `total`, `created`, `skipped`, `failed`, and up to 100 row-level `problems`.

## Response format and common errors

Most JSON endpoints use this success envelope:

```json
{
  "success": true,
  "message": null,
  "data": {}
}
```

Photo and file download endpoints return bytes instead of the JSON envelope. Errors use this shape:

```json
{
  "success": false,
  "error": {
    "code": "not_found",
    "message": "Check-in not found",
    "details": null
  }
}
```

Common statuses:

| Status | Meaning |
|---|---|
| `200` | Successful request; also used for an idempotent replay or recognized duplicate check-in |
| `201` | New check-in, visit, or file created |
| `401` | Missing, invalid, or expired session |
| `403` | Invalid CSRF token or insufficient permission |
| `404` | Missing/inaccessible lead or file, or no photo attached |
| `409` | Conflict |
| `422` | Invalid request data or business-rule violation |
| `429` | Rate limit reached |

## Postman

Import [leads.postman_collection.json](../../../../../postman/leads.postman_collection.json). Set `baseUrl`, `loginEmail`, `loginPassword`, and real `subBrandId`, `leadId`, `managerId`, and `fileId` values in the collection variables. Run **POST Login** first for protected routes. For the import and file upload requests, select the appropriate file as the raw body in Postman.
