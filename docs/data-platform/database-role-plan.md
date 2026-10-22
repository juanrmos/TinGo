# Database role isolation

Scope: PLATFORM-FR-010–016/021 and PLATFORM-QR-010/014–016. Continue from
the merged versioned migrations on `feature/database-role-isolation`.

## Objective and acceptance

Separate schema ownership from application execution before adding transactional
services. Provision two fixed NOLOGIN group roles in a new dedicated database:
`tingo_migrator` owns application/migration objects; `tingo_runtime` has CONNECT,
public-schema USAGE and SELECT on `locales`/`roles` only. Neither is a cluster
administrator. Deployment-specific login credentials are a separate operation.

Runtime must fail actual DDL, private reads, audit tampering, raw revision/child
writes, migration-history changes, role escalation and sequence/routine access.
New migration-owned objects must remain denied by default, including function
EXECUTE (normally granted to PUBLIC). Successful migration with a non-superuser
login must create all objects under the group role and remain repeat-safe.

## Repository evidence and sequence

Three immutable baseline SQL migrations and their manifest/snapshot already have
isolated lifecycle, SQL and storage-race coverage. The application remains static;
there is no runtime driver, HTTP authorization, or transaction service to grant.

1. Add explicit-target, transactional bootstrap that rejects existing role names,
   nonempty databases and wrong targets; do not adopt or reassign old databases.
2. Make the migration CLI require a nonprivileged login and SET ROLE before
   creating history/schema objects. Set owner-specific defaults before migration.
3. Extend the disposable Node suite with actual separate-login permission checks,
   frozen synthetic data, default-privilege probes and rejected escalation. Run
   existing migration/storage coverage unchanged as a regression gate.
4. Record commands, outcomes, cleanup and remaining scope in validation/handoff.

Files: `tools/database/roles.mjs`, migration CLI, role cases, disposable-suite
integration and runbooks. No SQL migration or previously published hash changes.

## Boundaries and recovery

This is a deliberately closed initial runtime profile. It does not implement
draft edits, approval, user authorization or public projections. Future narrowly
granted transaction entry points must enforce current role/assignment, freeze,
atomic audit and safe retries before runtime writes are enabled. Do not solve that
by granting runtime unrestricted DML on the 48 tables.

Only new networkless test resources are changed and removed. Bootstrap rolls back
its role/ACL changes on failure and refuses reapplication. No real database, login,
account provisioning, dependency download, commit, push or deployment is included.
Real environment adoption/recovery and credential provisioning need their own
reviewed target-specific procedure; dropping roles is not an application rollback.

References: PostgreSQL 18 [privileges](https://www.postgresql.org/docs/18/ddl-priv.html),
[defaults](https://www.postgresql.org/docs/18/sql-alterdefaultprivileges.html) and
[membership](https://www.postgresql.org/docs/18/role-membership.html).
