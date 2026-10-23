import assert from 'node:assert/strict';
import { Client } from 'pg';
import { createIdentityService, requireIdentityCapability } from '../../../src/application/identity/identity-service.ts';
import { createPostgresIdentityStore } from '../../../src/infrastructure/postgres/identity-store.ts';
import { identitySecurity } from '../../../src/infrastructure/security/identity-security.mjs';
import { assumeMigrationRole } from '../roles.mjs';
import { runAccountCases } from './account-cases.mjs';
import { runOwnershipCases } from './ownership-cases.mjs';
import { runContentCases } from './content-cases.mjs';
import { runPublicCases } from './public-cases.mjs';

const code = (expected) => (error) => error.code === expected;

export async function runIdentityCases({ bootstrap, migrator, runtime, database, migrationLogin, runtimeLogin }) {
  if (process.env.TINGO_DISPOSABLE_TEST !== '1') throw new Error('Disposable sidecar marker required');
  const passed = [];
  let accountCases;
  let ownershipCases;
  let contentCases;
  let publicCases;
  const opened = [];
  const connect = async (user) => {
    const client = new Client({ host: '127.0.0.1', user, database, connectionTimeoutMillis: 5000 });
    opened.push(client);
    await client.connect();
    await client.query("SET lock_timeout='3s'; SET statement_timeout='10s'");
    return client;
  };
  const ownerService = createIdentityService(createPostgresIdentityStore(migrator), identitySecurity);
  const runtimeStore = createPostgresIdentityStore(runtime);
  const service = createIdentityService(runtimeStore, identitySecurity);
  const failAudit = async (action) => migrator.query(`
    CREATE FUNCTION tingo_identity.test_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.action = '${action}' THEN RAISE EXCEPTION 'synthetic_audit_failure' USING ERRCODE='P0001'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER identity_audit_failure BEFORE INSERT ON public.audit_events
      FOR EACH ROW EXECUTE FUNCTION tingo_identity.test_audit_failure();
  `);
  const clearAuditFailure = () => migrator.query('DROP TRIGGER identity_audit_failure ON public.audit_events; DROP FUNCTION tingo_identity.test_audit_failure()');
  const account = async (id) => (await migrator.query('SELECT * FROM accounts WHERE id=$1', [id])).rows[0];
  const session = async (token) => (await migrator.query('SELECT * FROM sessions WHERE token_digest=$1', [identitySecurity.sessionDigest(token)])).rows[0];

  try {
    for (const sql of [
      "SELECT tingo_identity.bootstrap_administrator(NULL,NULL,NULL,NULL)",
      "SELECT * FROM tingo_identity.session_context('none',false)",
      "SELECT tingo_identity.valid_password_hash('none')",
    ]) await assert.rejects(runtime.query(sql), code('42501'));
    passed.push('I01 runtime cannot execute offline bootstrap or internal hash-bearing context helpers');

    await failAudit('account.bootstrap');
    try { await assert.rejects(ownerService.bootstrapAdministrator('rollback@example.invalid'), code('P0001')); }
    finally { await clearAuditFailure(); }
    assert.equal((await migrator.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n, 0);
    assert.equal((await migrator.query('SELECT count(*)::int AS n FROM audit_events')).rows[0].n, 0);
    passed.push('I02 failed bootstrap audit rolls back the administrator account');

    const secondMigrator = await connect(migrationLogin);
    await assumeMigrationRole(secondMigrator);
    const secondOwner = createIdentityService(createPostgresIdentityStore(secondMigrator), identitySecurity);
    await bootstrap.query('BEGIN; SELECT pg_advisory_xact_lock(846207,1)');
    let attempts;
    try {
      attempts = Promise.allSettled([
        ownerService.bootstrapAdministrator('first@example.invalid'),
        secondOwner.bootstrapAdministrator('second@example.invalid'),
      ]);
      const deadline = Date.now() + 2000;
      while (true) {
        const waiters = (await bootstrap.query(`SELECT count(*)::int AS n FROM pg_locks
          WHERE locktype='advisory' AND classid=846207 AND objid=1 AND NOT granted`)).rows[0].n;
        if (waiters === 2) break;
        if (Date.now() >= deadline) throw new Error('Both bootstrap callers did not reach the observed lock barrier');
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    } finally { await bootstrap.query('COMMIT'); }
    const results = await attempts;
    await secondMigrator.end();
    opened.splice(opened.indexOf(secondMigrator),1);
    assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
    const failure = results.find(({ status }) => status === 'rejected');
    assert.equal(failure.reason.code, 'P0001');
    const created = results.find(({ status }) => status === 'fulfilled').value;
    const initialAccount = await account(created.accountId);
    const email = initialAccount.email;
    assert.equal(initialAccount.password_change_required, true);
    assert.ok(initialAccount.temporary_password_expires_at - initialAccount.created_at === 24 * 60 * 60_000);
    assert.equal(await identitySecurity.verifyPassword(created.temporaryPassword, initialAccount.password_hash), true);
    assert.equal((await migrator.query("SELECT count(*)::int AS n FROM audit_events WHERE action='account.bootstrap' AND actor_id IS NULL")).rows[0].n, 1);
    passed.push('I03 two observed competing bootstrap transactions create exactly one Argon2id administrator and audit');

    await assert.rejects(ownerService.bootstrapAdministrator('repeat@example.invalid'), code('P0001'));
    await assert.rejects(service.login('unknown@example.invalid', created.temporaryPassword), code('invalid_credentials'));
    await assert.rejects(service.login(email, 'a wrong but long enough password'), code('invalid_credentials'));
    const temporary = await service.login(email.toUpperCase(), created.temporaryPassword);
    assert.equal(temporary.principal.restricted, true);
    assert.equal('passwordHash' in temporary.principal, false);
    const temporaryRow = await session(temporary.token);
    assert.equal(temporaryRow.token_digest, identitySecurity.sessionDigest(temporary.token));
    assert.equal(temporaryRow.expires_at - temporaryRow.created_at, 8 * 60 * 60_000);
    assert.throws(() => requireIdentityCapability(temporary.principal, 'catalog', Date.now()), code('password_change_required'));
    await assert.rejects(service.reauthenticate(temporary.token, created.temporaryPassword), code('invalid_credentials'));
    passed.push('I04 login is generic on failure, case-insensitive and temporary sessions are restricted with fixed eight-hour expiry');

    await migrator.query("UPDATE accounts SET temporary_password_expires_at=clock_timestamp()-interval '1 second' WHERE id=$1", [created.accountId]);
    await assert.rejects(service.session(temporary.token), code('session_required'));
    await assert.rejects(service.login(email, created.temporaryPassword), code('invalid_credentials'));
    await migrator.query("UPDATE accounts SET temporary_password_expires_at=clock_timestamp()+interval '24 hours' WHERE id=$1", [created.accountId]);
    passed.push('I05 expired temporary password denies both new login and existing session');

    await failAudit('account.change');
    try { await assert.rejects(service.changeOwnPassword(temporary.token, created.temporaryPassword, '  New private password with ñ 🌿  '), code('P0001')); }
    finally { await clearAuditFailure(); }
    assert.equal((await account(created.accountId)).password_hash, initialAccount.password_hash);
    assert.equal((await service.session(temporary.token)).restricted, true);
    passed.push('I06 password-change audit failure rolls back hash flags session revocation and replacement session');

    const otherTemporary = await service.login(email, created.temporaryPassword);
    await assert.rejects(service.changeOwnPassword(temporary.token, created.temporaryPassword, 'too short'), code('invalid_input'));
    assert.equal((await service.session(temporary.token)).restricted, true);
    const password = '  New private password with ñ 🌿  ';
    const changed = await service.changeOwnPassword(temporary.token, created.temporaryPassword, password);
    assert.equal(changed.principal.restricted, false);
    assert.equal(changed.principal.accountVersion, '2');
    assert.equal((await account(created.accountId)).temporary_password_expires_at, null);
    await assert.rejects(service.session(temporary.token), code('session_required'));
    await assert.rejects(service.session(otherTemporary.token), code('session_required'));
    await assert.rejects(service.login(email, created.temporaryPassword), code('invalid_credentials'));
    assert.equal((await migrator.query("SELECT count(*)::int AS n FROM audit_events WHERE action='account.change' AND actor_id=$1 AND resource_version=2", [created.accountId])).rows[0].n, 1);
    passed.push('I07 own password change clears restriction rotates token revokes all old sessions and commits attributed audit');

    const beforePassive = await session(changed.token);
    await service.session(changed.token);
    assert.equal((await session(changed.token)).last_seen_at.getTime(), beforePassive.last_seen_at.getTime());
    await service.session(changed.token, 'interaction');
    assert.ok((await session(changed.token)).last_seen_at >= beforePassive.last_seen_at);
    assert.equal((await session(changed.token)).expires_at.getTime(), beforePassive.expires_at.getTime());
    const idle = await service.login(email, password);
    await migrator.query("UPDATE sessions SET created_at=clock_timestamp()-interval '31 minutes', last_seen_at=clock_timestamp()-interval '30 minutes' WHERE token_digest=$1", [identitySecurity.sessionDigest(idle.token)]);
    await assert.rejects(service.session(idle.token, 'interaction'), code('session_required'));
    const expired = await service.login(email, password);
    await migrator.query(`UPDATE sessions SET created_at=clock_timestamp()-interval '9 hours',
      reauthenticated_at=clock_timestamp()-interval '2 minutes', last_seen_at=clock_timestamp()-interval '2 minutes',
      expires_at=clock_timestamp()-interval '1 minute' WHERE token_digest=$1`, [identitySecurity.sessionDigest(expired.token)]);
    await assert.rejects(service.session(expired.token), code('session_required'));
    passed.push('I08 passive reads do not renew activity interaction preserves absolute expiry and idle/absolute deadlines deny access');

    await migrator.query(`UPDATE sessions SET created_at=clock_timestamp()-interval '20 minutes',
      reauthenticated_at=clock_timestamp()-interval '16 minutes' WHERE token_digest=$1`, [identitySecurity.sessionDigest(changed.token)]);
    const stale = await service.session(changed.token);
    assert.throws(() => requireIdentityCapability(stale, 'approval', Date.now()), code('reauthentication_required'));
    await assert.rejects(service.reauthenticate(changed.token, 'wrong sufficiently long password'), code('invalid_credentials'));
    const reauthenticated = await service.reauthenticate(changed.token, password);
    requireIdentityCapability(reauthenticated, 'approval', Date.now());
    assert.equal(reauthenticated.expiresAt, stale.expiresAt);
    passed.push('I09 recent reauthentication requires correct password and never extends absolute expiry');

    const staleCredential = await runtimeStore.loginCredential(email);
    await migrator.query("UPDATE accounts SET role_code='operator',version=version+1 WHERE id=$1", [created.accountId]);
    const currentRole = await service.session(changed.token);
    assert.equal(currentRole.role, 'operator');
    assert.throws(() => requireIdentityCapability(currentRole, 'accounts', Date.now()), code('forbidden'));
    assert.equal(await runtimeStore.openSession(staleCredential, identitySecurity.createSessionToken().digest, null), null);
    await migrator.query("UPDATE accounts SET status='disabled',version=version+1 WHERE id=$1", [created.accountId]);
    await assert.rejects(service.session(changed.token), code('session_required'));
    await assert.rejects(service.login(email, password), code('invalid_credentials'));
    await assert.rejects(ownerService.bootstrapAdministrator('disabled-retry@example.invalid'), code('P0001'));
    await migrator.query("UPDATE accounts SET status='active',role_code='administrator',version=version+1 WHERE id=$1", [created.accountId]);
    passed.push('I10 session resolves current role/status and stale credential version cannot create a session or repeat bootstrap');

    const rotated = await service.login(email, password, changed.token);
    await assert.rejects(service.session(changed.token), code('session_required'));
    await service.logout(rotated.token);
    await service.logout(rotated.token);
    await service.logout('invalid');
    await assert.rejects(service.session(rotated.token), code('session_required'));
    passed.push('I11 relogin rotates prior same-account token and logout is immediate and idempotent');

    const concurrentSession = await service.login(email, password);
    const secondRuntime = await connect(runtimeLogin);
    const secondService = createIdentityService(createPostgresIdentityStore(secondRuntime), identitySecurity);
    const versionBefore = (await account(created.accountId)).version;
    const changes = await Promise.allSettled([
      service.changeOwnPassword(concurrentSession.token, password, 'First concurrent replacement password'),
      secondService.changeOwnPassword(concurrentSession.token, password, 'Second concurrent replacement password'),
    ]);
    assert.equal(changes.filter(({ status }) => status === 'fulfilled').length, 1);
    assert.equal(changes.find(({ status }) => status === 'rejected').reason.code, 'invalid_credentials');
    assert.equal(BigInt((await account(created.accountId)).version), BigInt(versionBefore) + 1n);
    const winning = changes.find(({ status }) => status === 'fulfilled').value;
    assert.equal((await service.session(winning.token)).accountId, created.accountId);
    await assert.rejects(service.session(concurrentSession.token), code('session_required'));
    passed.push('I12 concurrent password changes allow one transition with one new version and no replay of the old token');
    ownershipCases = await runOwnershipCases({ bootstrap, migrator, runtime,
      secondRuntime, adminToken: winning.token,
      adminId: created.accountId, failAudit, clearAuditFailure });
    contentCases = await runContentCases({ bootstrap, migrator, runtime,
      secondRuntime, adminToken: winning.token,
      adminId: created.accountId, failAudit, clearAuditFailure });
    publicCases = await runPublicCases({ migrator,runtime,secondRuntime,adminToken:winning.token,database,runtimeLogin });
    accountCases = await runAccountCases({ bootstrap, migrator, runtime,
      secondRuntime, adminToken: winning.token,
      adminId: created.accountId, failAudit, clearAuditFailure });
  } finally {
    for (const client of opened.reverse()) await client.end();
  }
  return { passed, accountCases, ownershipCases, contentCases, publicCases };
}
