import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createAccountService } from '../../../src/application/identity/account-service.ts';
import { createPostgresAccountStore } from '../../../src/infrastructure/postgres/account-store.ts';
import { createIdentityService } from '../../../src/application/identity/identity-service.ts';
import { createPostgresIdentityStore } from '../../../src/infrastructure/postgres/identity-store.ts';
import { identitySecurity } from '../../../src/infrastructure/security/identity-security.mjs';

const code = (expected) => (error) => error.code === expected;

export async function runAccountCases({ bootstrap, migrator, runtime, secondRuntime, adminToken, adminId, failAudit, clearAuditFailure }) {
  if (process.env.TINGO_DISPOSABLE_TEST !== '1') throw new Error('Disposable sidecar marker required');
  const passed = [];
  const accounts = createAccountService(createPostgresAccountStore(runtime), identitySecurity);
  const identity = createIdentityService(createPostgresIdentityStore(runtime), identitySecurity);
  const row = async (id) => (await migrator.query('SELECT * FROM accounts WHERE id=$1', [id])).rows[0];
  const auditCount = async () => (await migrator.query("SELECT count(*)::int AS n FROM audit_events WHERE action='account.change'")).rows[0].n;
  const activate = async (created, password) => {
    const login = await identity.login(created.account.email, created.temporaryPassword);
    return identity.changeOwnPassword(login.token, created.temporaryPassword, password);
  };

  for (const sql of ["SELECT tingo_identity.administrator_context(NULL,NULL)",
    "SELECT * FROM tingo_identity.account_projection(NULL)"]) await assert.rejects(runtime.query(sql), code('42501'));
  await assert.rejects(accounts.account('invalid', adminId), code('session_required'));
  await assert.rejects(accounts.account(identitySecurity.createSessionToken().token, adminId), code('session_required'));
  await assert.rejects(accounts.account(adminToken, randomUUID()), code('not_found'));
  passed.push('A01 runtime cannot bypass administrator helper and missing/invalid sessions or accounts fail');

  const operator = await accounts.createAccount(adminToken, 'Operator+tag@example.invalid', 'operator');
  const owner = await accounts.createAccount(adminToken, 'owner@example.invalid', 'business_owner');
  assert.equal(operator.account.version, '1');
  assert.equal(operator.account.passwordChangeRequired, true);
  const stored = await row(operator.account.accountId);
  assert.equal(await identitySecurity.verifyPassword(operator.temporaryPassword, stored.password_hash), true);
  assert.equal(stored.temporary_password_expires_at - stored.created_at, 24 * 60 * 60_000);
  assert.equal('passwordHash' in operator.account, false);
  assert.equal('password_hash' in operator.account, false);
  await assert.rejects(accounts.createAccount(adminToken, 'operator+tag@EXAMPLE.invalid', 'operator'), code('email_in_use'));
  const restricted = await identity.login(operator.account.email, operator.temporaryPassword);
  await assert.rejects(accounts.account(restricted.token, adminId), code('password_change_required'));
  const operatorSession = await activate(operator, 'Synthetic operator permanent password');
  const ownerSession = await activate(owner, 'Synthetic owner permanent password');
  for (const token of [operatorSession.token, ownerSession.token]) {
    await assert.rejects(accounts.account(token, adminId), code('forbidden'));
    await assert.rejects(accounts.createAccount(token, 'denied@example.invalid', 'administrator'), code('forbidden'));
    await assert.rejects(accounts.resetPassword(token, adminId, '1'), code('forbidden'));
    await assert.rejects(accounts.changeAccess(token, adminId, '1', 'operator', 'disabled'), code('forbidden'));
  }
  passed.push('A02 administrator creates hashed temporary accounts; duplicate identity, restricted and other-role access denied');

  const digest = identitySecurity.sessionDigest(adminToken);
  await migrator.query("UPDATE sessions SET created_at=clock_timestamp()-interval '20 minutes', reauthenticated_at=clock_timestamp()-interval '15 minutes' WHERE token_digest=$1", [digest]);
  await assert.rejects(accounts.account(adminToken, adminId), code('reauthentication_required'));
  await assert.rejects(accounts.createAccount(adminToken, 'stale@example.invalid', 'operator'), code('reauthentication_required'));
  await assert.rejects(accounts.resetPassword(adminToken, operator.account.accountId, '2'), code('reauthentication_required'));
  await assert.rejects(accounts.changeAccess(adminToken, operator.account.accountId, '2', 'operator', 'disabled'), code('reauthentication_required'));
  await migrator.query('UPDATE sessions SET reauthenticated_at=clock_timestamp() WHERE token_digest=$1', [digest]);
  passed.push('A03 SQL independently enforces the recent reauthentication deadline on read and every mutation');

  await failAudit('account.change');
  const beforeAudit = await auditCount();
  const beforeOperator = await row(operator.account.accountId);
  try {
    await assert.rejects(accounts.createAccount(adminToken, 'rollback-create@example.invalid', 'operator'), code('P0001'));
    await assert.rejects(accounts.resetPassword(adminToken, operator.account.accountId, '2'), code('P0001'));
    await assert.rejects(accounts.changeAccess(adminToken, operator.account.accountId, '2', 'business_owner', 'disabled'), code('P0001'));
  } finally { await clearAuditFailure(); }
  assert.equal((await migrator.query("SELECT count(*)::int AS n FROM accounts WHERE email='rollback-create@example.invalid'")).rows[0].n, 0);
  assert.deepEqual(await row(operator.account.accountId), beforeOperator);
  assert.equal(await auditCount(), beforeAudit);
  assert.equal((await identity.session(operatorSession.token)).role, 'operator');
  passed.push('A04 audit failure rolls back creation password reset access change versions and session revocation');

  const secondOperatorSession = await identity.login(operator.account.email, 'Synthetic operator permanent password');
  const reset = await accounts.resetPassword(adminToken, operator.account.accountId, '2');
  assert.equal(reset.account.version, '3');
  assert.equal(reset.account.passwordChangeRequired, true);
  await assert.rejects(identity.session(operatorSession.token), code('session_required'));
  await assert.rejects(identity.session(secondOperatorSession.token), code('session_required'));
  await assert.rejects(identity.login(operator.account.email, 'Synthetic operator permanent password'), code('invalid_credentials'));
  await assert.rejects(accounts.resetPassword(adminToken, operator.account.accountId, '2'), code('conflict'));
  const resetLogin = await identity.login(operator.account.email, reset.temporaryPassword);
  assert.equal(resetLogin.principal.restricted, true);
  const resetRow = await row(operator.account.accountId);
  assert.equal(resetRow.temporary_password_expires_at - resetRow.updated_at, 24 * 60 * 60_000);
  passed.push('A05 reset revokes every session and old password, expires in 24 hours and refuses stale replay');

  const disabled = await accounts.changeAccess(adminToken, operator.account.accountId, '3', 'operator', 'disabled');
  await assert.rejects(identity.session(resetLogin.token), code('session_required'));
  await assert.rejects(identity.login(operator.account.email, reset.temporaryPassword), code('invalid_credentials'));
  const enabled = await accounts.changeAccess(adminToken, operator.account.accountId, disabled.version, 'operator', 'active');
  await assert.rejects(identity.session(resetLogin.token), code('session_required'));
  const enabledLogin = await identity.login(operator.account.email, reset.temporaryPassword);
  const changedRole = await accounts.changeAccess(adminToken, operator.account.accountId, enabled.version, 'business_owner', 'active');
  await assert.rejects(identity.session(enabledLogin.token), code('session_required'));
  assert.equal((await identity.login(operator.account.email, reset.temporaryPassword)).principal.role, 'business_owner');
  const countBeforeNoop = await auditCount();
  const noop = await accounts.changeAccess(adminToken, operator.account.accountId, changedRole.version, 'business_owner', 'active');
  assert.equal(noop.version, changedRole.version);
  assert.equal(await auditCount(), countBeforeNoop);
  await assert.rejects(accounts.changeAccess(adminToken, operator.account.accountId, '1', 'business_owner', 'active'), code('conflict'));
  passed.push('A06 disable re-enable and role changes cannot revive sessions; no-op preserves version/audit and stale no-op fails');

  const currentAdmin = await accounts.account(adminToken, adminId);
  for (const [role, status] of [['operator', 'active'], ['administrator', 'disabled']]) {
    await assert.rejects(accounts.changeAccess(adminToken, adminId, currentAdmin.version, role, status), code('last_administrator'));
  }
  assert.equal((await identity.session(adminToken)).role, 'administrator');
  passed.push('A07 last active administrator cannot be demoted or disabled and failure preserves its session');

  // Test-only fixture: real role changes must not delete or edit these records.
  const [business, request, revision] = Array.from({ length: 3 }, randomUUID);
  await migrator.query('INSERT INTO businesses(id) VALUES($1)', [business]);
  await migrator.query('INSERT INTO change_requests(id,author_id) VALUES($1,$2)', [request, adminId]);
  await migrator.query('INSERT INTO business_ownership_revisions(id,business_id,change_request_id,base_business_version,owner_account_id) VALUES($1,$2,$3,1,$4)',
    [revision, business, request, owner.account.accountId]);
  await assert.rejects(accounts.changeAccess(adminToken, owner.account.accountId, '2', 'operator', 'active'), code('assignment_conflict'));
  await migrator.query("UPDATE change_requests SET state='submitted',submitted_version=1,submitted_by=$2,submitted_at=clock_timestamp() WHERE id=$1", [request, adminId]);
  await assert.rejects(accounts.changeAccess(adminToken, owner.account.accountId, '2', 'administrator', 'active'), code('assignment_conflict'));
  await migrator.query("UPDATE change_requests SET state='approved',decided_by=$2,decided_at=clock_timestamp() WHERE id=$1", [request, adminId]);
  await migrator.query('INSERT INTO business_owners(business_id,account_id,assigned_by,approved_by,assignment_revision_id) VALUES($1,$2,$3,$3,$4)', [business, owner.account.accountId, adminId, revision]);
  await assert.rejects(accounts.changeAccess(adminToken, owner.account.accountId, '2', 'operator', 'active'), code('assignment_conflict'));
  const ownerDisabled = await accounts.changeAccess(adminToken, owner.account.accountId, '2', 'business_owner', 'disabled');
  assert.equal((await migrator.query('SELECT account_id FROM business_owners WHERE business_id=$1', [business])).rows[0].account_id, owner.account.accountId);
  await assert.rejects(identity.session(ownerSession.token), code('session_required'));
  await accounts.changeAccess(adminToken, owner.account.accountId, ownerDisabled.version, 'business_owner', 'active');
  await assert.rejects(identity.session(ownerSession.token), code('session_required'));
  passed.push('A08 draft submitted and active ownership block incompatible roles; owner disable retains assignments without restoring sessions');

  const accounts2 = createAccountService(createPostgresAccountStore(secondRuntime), identitySecurity);
  const beforeConcurrent = await accounts.account(adminToken, operator.account.accountId);
  const competing = await Promise.allSettled([
    accounts.resetPassword(adminToken, operator.account.accountId, beforeConcurrent.version),
    accounts2.resetPassword(adminToken, operator.account.accountId, beforeConcurrent.version),
  ]);
  assert.equal(competing.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(competing.find((r) => r.status === 'rejected').reason.code, 'conflict');
  assert.equal(BigInt((await row(operator.account.accountId)).version), BigInt(beforeConcurrent.version) + 1n);
  passed.push('A09 competing resets with one expected version commit exactly one credential and version');

  const secondAdmin = await accounts.createAccount(adminToken, 'second-admin@example.invalid', 'administrator');
  const secondAdminSession = await activate(secondAdmin, 'Synthetic second administrator password');
  const adminBeforeRace = await accounts.account(adminToken, adminId);
  await bootstrap.query('BEGIN');
  await bootstrap.query('SELECT pg_advisory_xact_lock(846207,1)');
  const attempts = Promise.allSettled([
    accounts.changeAccess(adminToken, adminId, adminBeforeRace.version, 'operator', 'active'),
    accounts2.changeAccess(secondAdminSession.token, secondAdmin.account.accountId, '2', 'administrator', 'disabled'),
  ]);
  try {
    const deadline = Date.now() + 2000;
    while (true) {
      const waiters = (await bootstrap.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND classid=846207 AND objid=1 AND NOT granted")).rows[0].n;
      if (waiters === 2) break;
      if (Date.now() >= deadline) throw new Error('Account operations did not reach observed lock barrier');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  } finally { await bootstrap.query('COMMIT'); }
  const race = await attempts;
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(race.find((r) => r.status === 'rejected').reason.code, 'last_administrator');
  assert.equal((await migrator.query("SELECT count(*)::int AS n FROM accounts WHERE role_code='administrator' AND status='active'")).rows[0].n, 1);
  const winner = race.find((r) => r.status === 'fulfilled').value;
  const revoked = winner.accountId === adminId ? adminToken : secondAdminSession.token;
  await assert.rejects(identity.session(revoked), code('session_required'));
  passed.push('A10 observed concurrent administrator demotion/disable preserves exactly one active administrator');

  const audit = (await migrator.query("SELECT actor_id,resource_version FROM audit_events WHERE resource_id=$1 AND action='account.change' ORDER BY resource_version DESC LIMIT 1", [winner.accountId])).rows[0];
  assert.equal(audit.actor_id, winner.accountId);
  assert.equal(String(audit.resource_version), winner.version);
  passed.push('A11 successful self-change records the actor and committed resource version before revoking its session');

  const survivingToken = winner.accountId === adminId ? secondAdminSession.token : adminToken;
  const survivingId = winner.accountId === adminId ? secondAdmin.account.accountId : adminId;
  await assert.rejects(accounts.createAccount(revoked, 'revoked@example.invalid', 'operator'), code('session_required'));
  const survivingDigest = identitySecurity.sessionDigest(survivingToken);
  const sessionBefore = (await migrator.query('SELECT * FROM sessions WHERE token_digest=$1', [survivingDigest])).rows[0];
  await migrator.query("UPDATE sessions SET created_at=clock_timestamp()-interval '31 minutes', last_seen_at=clock_timestamp()-interval '30 minutes' WHERE token_digest=$1", [survivingDigest]);
  await assert.rejects(accounts.createAccount(survivingToken, 'idle@example.invalid', 'operator'), code('session_required'));
  await migrator.query('UPDATE sessions SET created_at=$2,last_seen_at=$3 WHERE token_digest=$1', [survivingDigest, sessionBefore.created_at, sessionBefore.last_seen_at]);
  await migrator.query("UPDATE accounts SET status='disabled' WHERE id=$1", [survivingId]);
  await assert.rejects(accounts.resetPassword(survivingToken, operator.account.accountId, '1'), code('session_required'));
  await migrator.query("UPDATE accounts SET status='active' WHERE id=$1", [survivingId]);

  // Observe a request waiting, then invalidate its actor before it acquires locks.
  await bootstrap.query('BEGIN');
  await bootstrap.query('SELECT pg_advisory_xact_lock(846207,1)');
  const waiting = Promise.allSettled([accounts.createAccount(survivingToken, 'waiter@example.invalid', 'operator')]);
  try {
    const deadline = Date.now() + 2000;
    while (true) {
      const waiters = (await bootstrap.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND classid=846207 AND objid=1 AND NOT granted")).rows[0].n;
      if (waiters === 1) break;
      if (Date.now() >= deadline) throw new Error('Authorization waiter did not reach observed lock barrier');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await migrator.query("UPDATE accounts SET role_code='operator' WHERE id=$1", [survivingId]);
  } finally { await bootstrap.query('COMMIT'); }
  const denied = (await waiting)[0];
  assert.equal(denied.status, 'rejected');
  assert.equal(denied.reason.code, 'forbidden');
  await migrator.query("UPDATE accounts SET role_code='administrator' WHERE id=$1", [survivingId]);
  assert.equal((await migrator.query("SELECT count(*)::int AS n FROM accounts WHERE email IN ('waiter@example.invalid','idle@example.invalid','revoked@example.invalid')")).rows[0].n, 0);
  passed.push('A12 revoked idle disabled and role-invalidated waiting actors cannot mutate accounts');
  return { passed };
}
