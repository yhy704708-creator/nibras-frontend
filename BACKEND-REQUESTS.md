# Backend requests — Al-Nibras frontend

> Scope note: these requests are based on the frontend source and backend source package supplied on 2026-12-10. The currently deployed Worker implements auth plus an allowlisted `/api/db` endpoint; it does **not** expose dedicated APIs for payments, subscription entitlements, moderation, device bans, or AI provider linking. Do not treat browser-side visibility/locking as authorization. Every entitlement, ownership check, role check, and moderation decision must be enforced by the Worker.
>
> Please implement in numbered order or report blockers on each Status line. Keep current auth transport (`Authorization: Bearer`) and existing response envelope conventions. Never return password hashes or secrets.

## REQ-001 — Reliable approval status and registration state

Path: `GET /api/student/approval-status` (authenticated student; student ID derived from token, not accepted from client)
Method: `GET`
Sends: no body
Returns: `{ status: 'pending_approval'|'approved'|'rejected', rejectionReason?: string|null, paymentReviewStatus?: 'not_submitted'|'pending_review'|'approved'|'rejected'|'resubmit_needed' }`; read current persisted student + latest relevant request on every call, no stale cache; distinguish access approval from payment review; return 401/403 consistently.
Status: The frontend currently forces a fresh read using the existing authenticated, allowlisted `/api/db` queries. A dedicated endpoint is optional; do not duplicate behavior. Payment state no longer mutates account access in the updated source.

## REQ-002 — Student registration with contact, attendance, and group data

Path: `POST /api/auth/register` (extend existing endpoint compatibly)
Method: `POST`
Sends: existing registration fields plus `whatsappPhone`, `parentPhone`, `attendanceType`, `stageId`, `gradeId`, `groupId`, `deviceFingerprint`; validate group exists and is active, require a group for in-person students, and persist account as pending approval. Do not collect payment proof or require payment to create an account. Never trust a client-supplied role/status/subscription flag.
Returns: `{ student, token, expiresIn }` with pending status; reject invalid/inactive group with a stable error code. Add migration(s), validation, rate limits, and tests.
Status: Implemented in the updated local Worker source: pending approval is the default, in-person registration requires a same-grade group, and explicit auto-approval requires `AUTO_APPROVE_STUDENTS=true`. The frontend no longer asks for payment or allows a session-slot substitute during signup. No deployment has been performed.

## REQ-003 — Administrative access-application review

Path: `GET /api/admin/access-requests` and `POST /api/admin/access-requests/:id/decision`
Method: `GET`, `POST`
Sends: teacher/admin auth; decision body `{ decision: 'approve'|'reject'|'ban_device', rejectionReason?: string }`. Device ban must bind to the server-recorded fingerprint and be enforced during login/register; do not accept a target student ID that differs from the request. Require the existing relevant admin permission.
Returns: request rows with only fields needed for review; decision response with persisted final status and safe student summary. Approval enables account access but must not imply paid subscription. Add audit records and tests for unauthorized access, duplicate decisions, and device-ban enforcement.
Status:

## REQ-004 — Payment request submission and proof lifecycle

Path: `POST /api/student/payment-requests`, `GET /api/student/payment-requests/current`
Method: `POST`, `GET`
Sends: authenticated student; submission `{ amount, paymentMethod, senderNumber, proofUploadId }`; upload must be owned by this student and validated for size/type. Do not accept student name/phone/status from the client as authoritative.
Returns: sanitized request/status and server timestamps; prevent duplicate active requests or define deterministic replacement behavior. Store proof in private object storage, expose only authorized, short-lived review access, and support deleting the object after a configured retention window (maximum 7 days) or immediately after a terminal decision if requested. Add tests for ownership, invalid uploads, and retention/deletion.
Status:

## REQ-005 — Staff payment review actions

Path: `GET /api/admin/payment-requests`, `GET /api/admin/payment-requests/:id/proof`, `POST /api/admin/payment-requests/:id/decision`
Method: `GET`, `GET`, `POST`
Sends: staff auth + permission; decision `{ decision: 'approve'|'reject'|'request_resubmission'|'extend_wait', reason?: string, waitUntil?: string }`. The proof URL must not be public or permanent. Validate the selected request belongs to the same student and use a transaction/batch for status changes.
Returns: minimal review data, one-time/short-lived proof URL, and persisted status. Payment review must never approve account access; only the access-request decision does that. `approve` payment should grant paid entitlement for the configured term; rejection/resubmission reason and extended wait must be visible to the student. Add audit log and tests.
Status:

## REQ-006 — Subscription entitlements and access enforcement

Path: `GET /api/student/entitlements`, staff-only `POST /api/admin/subscription-settings`
Method: `GET`, `POST`
Sends: student GET has no body; settings body validates monthly price, duration, and payment instructions. Derive student identity from token.
Returns: `{ active, startsAt, expiresAt, daysRemaining, aiQuota/usage, featureAccess }`; worker/API must enforce paid access for lessons, assignments, exams, training, and AI usage. Unpaid students may use account, forum read/comment allowance (maximum 2 comments/day), and public information only; block posting in restricted forums. Never rely on frontend-only route hiding.
Status:

## REQ-007 — Schedule/group-linked data and moderation/admin APIs

Path: provide scoped, authenticated endpoints for group schedule retrieval and staff CRUD, forum moderator assignment/actions, and developer-only settings/video configuration; exact route contract to be finalized alongside frontend implementation.
Method: `GET`/`POST`/`PATCH`/`DELETE` as appropriate
Sends: authenticated identity plus validated resource data; derive roles/permissions server-side. Forum tools must support general and gender-scoped spaces, moderation queue, delete post/comment, temporary mute (7 days), permanent forum ban, forum-wide lock, and auditable moderator actions. Developer settings must be accessible only to a separately provisioned developer/admin role; do not create a hard-coded backdoor account.
Returns: scoped data and persisted results; enforce group membership, gender scope, subscription, moderation, and admin permission in Worker. Add migrations, tests, and audit events.
Status:

## REQ-008 — AI connection/provider configuration boundary

Path: `GET /api/config` (extend safely if needed) and any callback/exchange route required by Puter.js
Method: `GET` plus required OAuth callback method
Sends: no provider secret from browser; document the Puter.js client auth flow and approved return URL. Do not implement a server-side paid model proxy unless explicitly agreed; no secret keys in frontend/build artifacts.
Returns: public, non-sensitive feature configuration only. Persist provider connection/usage identity only if supported and with user consent; the Worker must not claim a provider account is linked based solely on client storage. Add origin/redirect validation and tests.
Status:
