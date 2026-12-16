# Adaptive Tutor production API

The learner-delivery API is separate from the synthetic demo and local research paths. Enable it
only with `TUTOR_API_MODE=production`; demo and research credentials cannot authenticate these
routes.

## Authentication and learner access

The deployment identity service issues HS256 bearer access tokens. The API verifies the signature,
issuer, audience, `iat`, `exp`, optional `nbf`, subject UUID, and role. Learner tokens must include a
signed `learner_id`; non-learner tokens must not include one.

Supported roles are:

- `learner`: may access only the learner in the signed token.
- `parent`: requires an active matching row in `tutor_learner_access_grants`.
- `teacher`: requires an active matching row in `tutor_learner_access_grants`.
- `administrator`: may select an existing learner without a delegated grant. The resulting session
  still records the administrator principal and role.

The account/roster administration process owns creating and revoking delegated access grants. The
Tutor API rechecks the grant for every session operation, so revocation also blocks an existing
session.

## Endpoints

All routes use the `/api/v1/adaptive-tutor` prefix.

- `POST /sessions` starts a durable session. Learners send `{}`; delegated roles send a
  `learner_id`.
- `POST /sessions/{session_id}/messages` submits one learner message.
- `DELETE /sessions/{session_id}` closes the caller-owned session idempotently.

The two POST routes require an `Idempotency-Key` header of at most 128 characters. Replaying the
same key and request returns the stored result; reusing a key for different input returns `409`.
Sessions and messages are bound to the authenticated principal and are not authorized by a
client-supplied learner UUID.

Only an orchestrator result with `APPROVED_RESPONSE`, real evidence, and a genuine verification
pass can contain `response_text`. Approved delivery writes the selection, generation,
verification, authorization, and `RESPONSE_DELIVERED` events to Tutor history.

## Deployment gates

Set the production variables documented in `backend/.env.example`, including:

- production composition and generation authorization;
- approved assessment scorer sources and severity-policy versions;
- an independent semantic verifier;
- JWT secret, issuer, and audience;
- session lifetime and rate limits.

Apply Alembic revision `tutor_20261216_01` before enabling the mode. The revision adds durable
sessions, messages, delegated learner grants, and shared rate-limit buckets.

Configuration only opens the API boundary. The selected generation provider, approved curriculum
corpus, semantic verifier, and learner evidence must also be available; otherwise the workflow
fails closed without returning a generated draft.
