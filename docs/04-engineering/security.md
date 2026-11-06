# Security

A summary of the security rules the project has selected. The owning documents hold the rationale and detail; where a policy is an engineering default chosen under delegated judgment, the source says so.

## Authorization

- Enforce permissions at the trusted server boundary for every protected operation. Visual blur is a presentation effect, not authorization, and a client-selected role is never proof of permission ([access and entry](../02-requirements/access-entry-requirements.md#domain-concepts-and-rules)).
- Check the active role and ownership on every protected request; apply origin/CSRF validation to login, logout and mutations.

## Sessions and passwords

Source: [session policy](../02-requirements/owner-decisions.md#session-policy-selected-under-delegated-judgment).

- One server-side opaque session for all roles: only a SHA-256 digest of the token is stored; cookie `__Host-tingo_session` is Secure, HttpOnly and SameSite=Lax; no persistent remember-me.
- Idle expiry is 30 minutes and absolute expiry is 8 hours.
- Password reauthentication within 15 minutes is required for account/role changes, password reset, business ownership transfer and approval.
- Throttle: after five failures in 15 minutes, a 15-minute cooldown for that account/IP bucket; no permanent lockout. These values are TinGO settings, not mandated by ISO or OWASP.

## Uploads and publication

Source: [publication, image and location policies](../02-requirements/owner-decisions.md#publication-image-and-location-policies) and the [private upload workflow](../../features/FEAT-011-media-upload/records/media-upload-http-ui.md).

- Accept decoded static JPEG, PNG and WebP only; verify extension, MIME, signature and actual decoding; cap input at 10 MiB and 40 megapixels.
- Re-encode approved public derivatives, strip EXIF including GPS, use generated storage keys and keep originals and pending files private.
- Reject active SVG/HTML and never fetch arbitrary remote image URLs server-side.
- Rights approval and content publication are separate decisions ([PRODUCT.md](../../PRODUCT.md#capabilities-and-constraints)).

## Removal and privacy

Removed information leaves metadata-only audit records; whole-place operational erasure needs an approved withdrawal, explicit offline intent, independent export, cleanup and restore proofs ([PRODUCT.md](../../PRODUCT.md#capabilities-and-constraints), [FEAT-006](../../features/FEAT-006-removal/spec.md)). No visitor location is uploaded or stored by TinGO ([requirements A-07](../02-requirements/requirements.md#confirmed-assumptions-and-defaults---owner-approval-2026-10-18)).

## Deployment security

- [Trusted ingress](../05-delivery/deployment/trusted-ingress.md) and [runtime secrets and TLS](../05-delivery/deployment/runtime-secrets.md) define the production boundary.
- The [2026-10-20 security remediation](../05-delivery/deployment/security-remediation.md) records a GO for commit review and a NO-GO for private deployment until residual build risks were accepted and ingress verified. Its 116-row advisory matrix is [security-findings.csv](../05-delivery/deployment/security-findings.csv); a scanner match is not proof of an exploitable TinGO path.
- Production ingress, packaging, backup/restore and real-device acceptance need environment-specific evidence; local test success does not establish production readiness.
