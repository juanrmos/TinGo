import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createOwnershipService } from '../../../src/application/catalog/ownership-service.ts';
import { createPostgresOwnershipStore } from '../../../src/infrastructure/postgres/ownership-store.ts';
import { createAccountService } from '../../../src/application/identity/account-service.ts';
import { createPostgresAccountStore } from '../../../src/infrastructure/postgres/account-store.ts';
import { createIdentityService } from '../../../src/application/identity/identity-service.ts';
import { createPostgresIdentityStore } from '../../../src/infrastructure/postgres/identity-store.ts';
import { identitySecurity } from '../../../src/infrastructure/security/identity-security.mjs';

const code = (value) => (error) => error.code === value;

export async function runOwnershipCases({ bootstrap, migrator, runtime, secondRuntime, adminToken, adminId, failAudit, clearAuditFailure }) {
  if (process.env.TINGO_DISPOSABLE_TEST !== '1') throw new Error('Disposable sidecar marker required');
  const service = createOwnershipService(createPostgresOwnershipStore(runtime), identitySecurity);
  const second = createOwnershipService(createPostgresOwnershipStore(secondRuntime), identitySecurity);
  const accounts = createAccountService(createPostgresAccountStore(runtime), identitySecurity);
  const secondAccounts = createAccountService(createPostgresAccountStore(secondRuntime), identitySecurity);
  const identity = createIdentityService(createPostgresIdentityStore(runtime), identitySecurity);
  const passed = [];
  const provision = async (role) => {
    const created = await accounts.createAccount(adminToken, `${randomUUID()}@example.invalid`, role);
    const temporary = await identity.login(created.account.email, created.temporaryPassword);
    const session = await identity.changeOwnPassword(temporary.token, created.temporaryPassword, 'Synthetic ownership permanent password');
    return { id: created.account.accountId, token: session.token };
  };
  const operator = await provision('operator'), other = await provision('operator');
  const owner = await provision('business_owner'), replacement = await provision('business_owner');
  const catalog = async () => (await migrator.query('SELECT revision::text FROM catalog_state')).rows[0].revision;
  const assigned = async (id) => (await migrator.query('SELECT * FROM business_owners WHERE business_id=$1', [id])).rows[0];
  const businessVersion = async (id) => (await migrator.query('SELECT version::text FROM businesses WHERE id=$1', [id])).rows[0].version;
  const decisionCount = async (id) => (await migrator.query("SELECT count(*)::int AS n FROM audit_events WHERE change_request_id=$1 AND action='review.decision'", [id])).rows[0].n;
  const member = (business, ownerId = owner.id, version = business.version) => ({ businessId: business.id, baseBusinessVersion: version, ownerAccountId: ownerId });
  const proposal = async (members, token = operator.token) => {
    let request = await service.createRequest(token);
    request = await service.save(token, request.id, request.version, members);
    return service.submit(token, request.id, request.version);
  };
  const barrier = async (operations, during = async () => {}) => {
    await bootstrap.query('BEGIN');
    await bootstrap.query('SELECT pg_advisory_xact_lock(846207,1)');
    const pending = Promise.allSettled(operations.map((operation) => operation()));
    try {
      const deadline = Date.now() + 2000;
      while (true) {
        const n = (await bootstrap.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND classid=846207 AND objid=1 AND NOT granted")).rows[0].n;
        if (n === operations.length) break;
        if (Date.now() >= deadline) throw new Error('Ownership operations did not reach observed advisory barrier');
        await new Promise((resolve) => setTimeout(resolve,10));
      }
      await during();
    } finally { await bootstrap.query('COMMIT'); }
    return pending;
  };

  for (const sql of ['SELECT tingo_review.actor(NULL,NULL,false,false)',
    'SELECT tingo_review.projection(NULL)', 'SELECT tingo_review.validate_ownership(NULL)',
    'SELECT tingo_review.lock_request(NULL,NULL)']) await assert.rejects(runtime.query(sql), code('42501'));
  await assert.rejects(service.createRequest('invalid'), code('session_required'));
  await assert.rejects(service.createRequest(identitySecurity.createSessionToken().token), code('session_required'));
  await assert.rejects(service.createRequest(owner.token), code('forbidden'));
  passed.push('W01 internal helpers and owner/missing sessions cannot access management');

  const business = await service.createBusiness(operator.token, 'Synthetic first business');
  const business2 = await service.createBusiness(adminToken, 'Synthetic second business');
  let draft = await service.createRequest(operator.token);
  const baseline = await catalog();
  await assert.rejects(service.request(other.token, draft.id), code('forbidden'));
  await assert.rejects(service.save(other.token, draft.id, draft.version, [member(business)]), code('forbidden'));
  await assert.rejects(service.request(owner.token, draft.id), code('forbidden'));
  await assert.rejects(service.request(operator.token, randomUUID()), code('not_found'));
  await assert.rejects(service.submit(operator.token, draft.id, draft.version), code('empty_request'));
  draft = await service.save(operator.token, draft.id, draft.version, [member(business), member(business2)]);
  assert.equal(draft.version, '2');
  assert.equal(await assigned(business.id), undefined);
  assert.equal(await catalog(), baseline);
  passed.push('W02 preparation and private drafts do not activate ownership or allow cross-author access');

  const oldRevision = draft.members[0].revisionId;
  draft = await service.save(adminToken, draft.id, draft.version, [member(business)]);
  assert.equal(draft.authorId, operator.id);
  assert.notEqual(draft.members[0].revisionId, oldRevision);
  const editAudit = (await migrator.query("SELECT actor_id,resource_version::text FROM audit_events WHERE change_request_id=$1 ORDER BY resource_version DESC LIMIT 1", [draft.id])).rows[0];
  assert.equal(editAudit.actor_id, adminId);
  assert.equal(editAudit.resource_version,draft.version);
  const saved = draft;
  const race = await barrier([
    () => service.save(operator.token,saved.id,saved.version,[member(business)]),
    () => second.save(adminToken,saved.id,saved.version,[member(business),member(business2)]),
  ]);
  assert.equal(race.filter((r) => r.status==='fulfilled').length,1);
  assert.equal(race.find((r) => r.status==='rejected').reason.code,'conflict');
  draft = await service.request(adminToken,draft.id);
  passed.push('W03 administrator edits retain author/actor attribution; competing expected-version saves have one winner');

  // Stabilize the complete set independently of the preceding race winner.
  draft = await service.save(operator.token,draft.id,draft.version,[member(business),member(business2)]);
  const submitted = await service.submit(operator.token,draft.id,draft.version);
  assert.equal(submitted.submittedVersion,submitted.version);
  assert.equal(submitted.submittedBy,operator.id);
  assert.ok(Date.parse(submitted.submittedAt) >= Date.parse(submitted.createdAt));
  await assert.rejects(service.save(adminToken,submitted.id,submitted.version,[]),code('conflict'));
  await assert.rejects(service.submit(operator.token,submitted.id,submitted.version),code('conflict'));
  await assert.rejects(service.decide(operator.token,submitted.id,submitted.version,'approved'),code('forbidden'));
  await assert.rejects(service.decide(adminToken,submitted.id,'1','approved'),code('conflict'));
  assert.equal(await assigned(business.id),undefined);
  passed.push('W04 submission freezes exact nonempty membership; operators and wrong reviewed versions cannot decide');

  const approved = await service.decide(adminToken,submitted.id,submitted.version,'approved');
  assert.equal(approved.state,'approved');
  assert.equal(BigInt(approved.version),BigInt(submitted.version)+1n);
  assert.equal(BigInt(await catalog()),BigInt(baseline)+1n);
  for (const b of [business,business2]) {
    const assignment = await assigned(b.id);
    assert.equal(assignment.account_id,owner.id);
    assert.equal(assignment.assigned_by,operator.id);
    assert.equal(assignment.approved_by,adminId);
    assert.equal(await businessVersion(b.id),'2');
  }
  assert.equal(await decisionCount(submitted.id),1);
  const retry = await service.decide(adminToken,submitted.id,submitted.version,'approved');
  assert.equal(retry.decisionCatalogRevision,approved.decisionCatalogRevision);
  assert.equal(retry.version,approved.version);
  await assert.rejects(service.decide(adminToken,submitted.id,submitted.version,'rejected','other'),code('conflict'));
  passed.push('W05 approval atomically activates several businesses for one owner; exact retries do not increment or duplicate audit');

  const reject = await proposal([member(business,replacement.id,'2')]);
  const revisionBeforeReject = await catalog();
  const rejected = await service.decide(adminToken,reject.id,reject.version,'rejected','content_invalid');
  assert.equal(rejected.state,'rejected');
  assert.equal(await catalog(),revisionBeforeReject);
  assert.equal((await assigned(business.id)).account_id,owner.id);
  assert.equal((await service.decide(adminToken,reject.id,reject.version,'rejected','content_invalid')).version,rejected.version);
  await assert.rejects(service.decide(adminToken,reject.id,reject.version,'rejected','other'),code('conflict'));
  passed.push('W06 rejection and exact retry preserve ownership/catalog; differing reason conflicts');

  const transfer = await proposal([member(business,replacement.id,'2')],adminToken);
  const stale = await proposal([member(business,owner.id,'2'),member(business2,replacement.id,'2')]);
  await service.decide(adminToken,transfer.id,transfer.version,'approved');
  const beforeStale = await catalog();
  await assert.rejects(service.decide(adminToken,stale.id,stale.version,'approved'),code('stale_public_base'));
  assert.equal(await catalog(),beforeStale);
  assert.equal((await assigned(business2.id)).account_id,owner.id);
  assert.equal(await businessVersion(business2.id),'2');
  assert.equal(await decisionCount(stale.id),0);
  assert.equal((await service.request(adminToken,stale.id)).state,'submitted');
  await service.decide(adminToken,stale.id,stale.version,'rejected','conflict');
  passed.push('W07 self-approval permits transfer; one stale base aborts the complete multi-business set');

  const disabled = await proposal([member(business,owner.id,'3')]);
  const account = await accounts.account(adminToken,owner.id);
  const off = await accounts.changeAccess(adminToken,owner.id,account.version,'business_owner','disabled');
  await assert.rejects(service.decide(adminToken,disabled.id,disabled.version,'approved'),code('invalid_owner'));
  assert.equal((await assigned(business.id)).account_id,replacement.id);
  await service.decide(adminToken,disabled.id,disabled.version,'rejected','content_invalid');
  await accounts.changeAccess(adminToken,owner.id,off.version,'business_owner','active');
  const release = await proposal([member(business2,null,'2')]);
  await service.decide(adminToken,release.id,release.version,'approved');
  const reconciled = await accounts.account(adminToken,owner.id);
  await accounts.changeAccess(adminToken,owner.id,reconciled.version,'operator','active');
  passed.push('W08 approval rechecks active owner role; reviewed release resolves account assignment conflicts');

  const concurrent = await proposal([member(business,null,'3')]);
  const decisions = await barrier([
    () => service.decide(adminToken,concurrent.id,concurrent.version,'approved'),
    () => second.decide(adminToken,concurrent.id,concurrent.version,'rejected','other'),
  ]);
  assert.equal(decisions.filter((r) => r.status==='fulfilled').length,1);
  assert.equal(decisions.find((r) => r.status==='rejected').reason.code,'conflict');
  assert.equal(await decisionCount(concurrent.id),1);
  passed.push('W09 observed competing decisions commit one outcome and one decision audit');

  const auditBusiness = await service.createBusiness(adminToken,'Synthetic rollback business');
  let auditRequest = await service.createRequest(operator.token);
  await failAudit('catalog.edit');
  try {
    await assert.rejects(service.save(operator.token,auditRequest.id,auditRequest.version,[member(auditBusiness,replacement.id)]));
  } finally { await clearAuditFailure(); }
  assert.equal((await service.request(adminToken,auditRequest.id)).version,auditRequest.version);
  assert.equal((await service.request(adminToken,auditRequest.id)).members.length,0);
  auditRequest = await service.save(operator.token,auditRequest.id,auditRequest.version,[member(auditBusiness,replacement.id)]);
  await failAudit('catalog.edit');
  try { await assert.rejects(service.submit(operator.token,auditRequest.id,auditRequest.version)); }
  finally { await clearAuditFailure(); }
  assert.equal((await service.request(adminToken,auditRequest.id)).state,'draft');
  auditRequest = await service.submit(operator.token,auditRequest.id,auditRequest.version);
  const beforeAudit = await catalog();
  await failAudit('review.decision');
  try { await assert.rejects(service.decide(adminToken,auditRequest.id,auditRequest.version,'approved')); }
  finally { await clearAuditFailure(); }
  assert.equal((await service.request(adminToken,auditRequest.id)).state,'submitted');
  assert.equal(await assigned(auditBusiness.id),undefined);
  assert.equal(await businessVersion(auditBusiness.id),'1');
  assert.equal(await catalog(),beforeAudit);
  passed.push('W10 audit failures roll back save membership submission and every approval effect');

  const removal = randomUUID();
  await migrator.query("INSERT INTO removal_operations(id,actor_id,reason_code) VALUES($1,$2,'privacy')",[removal,adminId]);
  await migrator.query('UPDATE change_requests SET blocked_by_removal_id=$1 WHERE id=$2',[removal,auditRequest.id]);
  await assert.rejects(service.decide(adminToken,auditRequest.id,auditRequest.version,'approved'),code('blocked_request'));
  await service.decide(adminToken,auditRequest.id,auditRequest.version,'rejected','other');
  const removed = await proposal([member(auditBusiness,replacement.id)]);
  await migrator.query('DELETE FROM business_payloads WHERE business_id=$1',[auditBusiness.id]);
  await assert.rejects(service.decide(adminToken,removed.id,removed.version,'approved'),code('blocked_request'));
  assert.equal((await service.request(adminToken,removed.id)).members[0].businessName,null);
  await service.decide(adminToken,removed.id,removed.version,'rejected','other');
  passed.push('W11 blocked and removed business content cannot activate; rejection remains available');

  const mixed = await service.createRequest(adminToken), category = randomUUID();
  await migrator.query('INSERT INTO categories(id) VALUES($1)',[category]);
  await migrator.query("INSERT INTO category_revisions(id,category_id,change_request_id,base_head_version,action) VALUES($1,$2,$3,0,'upsert')",[randomUUID(),category,mixed.id]);
  await assert.rejects(service.save(adminToken,mixed.id,mixed.version,[]),code('unsupported_request'));
  await assert.rejects(service.submit(adminToken,mixed.id,mixed.version),code('unsupported_request'));
  passed.push('W12 ownership-only entry points refuse mixed content instead of skipping publication validation');

  const digest = identitySecurity.sessionDigest(adminToken);
  await migrator.query("UPDATE sessions SET created_at=clock_timestamp()-interval '20 minutes',reauthenticated_at=clock_timestamp()-interval '15 minutes' WHERE token_digest=$1",[digest]);
  await assert.rejects(service.createBusiness(adminToken,'Stale reauthentication'),code('reauthentication_required'));
  await assert.rejects(service.decide(adminToken,submitted.id,submitted.version,'approved'),code('reauthentication_required'));
  await migrator.query('UPDATE sessions SET reauthenticated_at=clock_timestamp() WHERE token_digest=$1',[digest]);
  const waiting = await barrier([() => service.createRequest(operator.token)], async () => {
    await migrator.query("UPDATE accounts SET status='disabled' WHERE id=$1",[operator.id]);
  });
  assert.equal(waiting[0].status,'rejected');
  assert.equal(waiting[0].reason.code,'session_required');
  passed.push('W13 sensitive operations enforce fresh reauthentication and waiting actors are checked after lock acquisition');

  const empty = await service.createRequest(adminToken);
  const rawMember = { revisionId:randomUUID(),businessId:business.id,baseBusinessVersion:'1',ownerAccountId:null };
  for (const members of [null,{},[{}],[null],[1],['unexpected'],[{ ...rawMember,baseBusinessVersion:'9223372036854775808' }],
    [{ ...rawMember,ownerAccountId:false }], [{ ...rawMember,extra:'untrusted' }],
    [rawMember,{ ...rawMember,revisionId:randomUUID() }], Array(101).fill(rawMember)]) {
    await assert.rejects(runtime.query('SELECT tingo_review.save_ownership($1,$2,$3,$4::jsonb,$5)',[digest,empty.id,empty.version,JSON.stringify(members),randomUUID()]),
      (error) => error.code==='P0001' && error.message==='invalid_input');
  }
  const temporary = await accounts.createAccount(adminToken,`${randomUUID()}@example.invalid`,'operator');
  const restricted = await identity.login(temporary.account.email,temporary.temporaryPassword);
  await assert.rejects(service.createRequest(restricted.token),code('password_change_required'));
  assert.equal((await service.request(adminToken,empty.id)).version,'1');
  passed.push('W14 SQL repeats payload bounds and restricted temporary-password sessions cannot write');

  const raceBusiness = await service.createBusiness(adminToken,'Synthetic account race business');
  const raceRequest = await proposal([member(raceBusiness,replacement.id)],adminToken);
  const beforeDisable = await accounts.account(adminToken,replacement.id);
  const accountRace = await barrier([
    () => service.decide(adminToken,raceRequest.id,raceRequest.version,'approved'),
    () => secondAccounts.changeAccess(adminToken,replacement.id,beforeDisable.version,'business_owner','disabled'),
  ]);
  assert.equal(accountRace[1].status,'fulfilled');
  if (accountRace[0].status==='fulfilled') assert.equal((await assigned(raceBusiness.id)).account_id,replacement.id);
  else {
    assert.equal(accountRace[0].reason.code,'invalid_owner');
    assert.equal(await assigned(raceBusiness.id),undefined);
    await service.decide(adminToken,raceRequest.id,raceRequest.version,'rejected','content_invalid');
  }
  await assert.rejects(identity.session(replacement.token),code('session_required'));
  await accounts.changeAccess(adminToken,replacement.id,accountRace[1].value.version,'business_owner','active');
  passed.push('W15 observed approval/account-disable race serializes and disabled owners never retain session access');

  const baseBusiness = await service.createBusiness(adminToken,'Synthetic base race business');
  const first = await proposal([member(baseBusiness,replacement.id)],adminToken);
  const alternate = await proposal([member(baseBusiness,null)],adminToken);
  const beforeBases = await catalog();
  const bases = await barrier([
    () => service.decide(adminToken,first.id,first.version,'approved'),
    () => second.decide(adminToken,alternate.id,alternate.version,'approved'),
  ]);
  assert.equal(bases.filter((r) => r.status==='fulfilled').length,1);
  assert.equal(bases.find((r) => r.status==='rejected').reason.code,'stale_public_base');
  assert.equal(BigInt(await catalog()),BigInt(beforeBases)+1n);
  const result = bases.find((r) => r.status==='fulfilled').value;
  assert.equal((await service.decide(adminToken,result.id,result.submittedVersion,'approved')).version,result.version);
  const historicalRetry = await service.decide(adminToken,submitted.id,submitted.version,'approved');
  assert.equal(historicalRetry.decisionCatalogRevision,approved.decisionCatalogRevision);
  assert.notEqual(historicalRetry.decisionCatalogRevision,await catalog());
  passed.push('W16 competing proposals cannot activate the same base and historical decision retry returns original catalog revision');

  const beforeRejectedAudit = await catalog();
  const pending = bases.findIndex((r) => r.status==='rejected')===0 ? first : alternate;
  await failAudit('review.decision');
  try { await assert.rejects(service.decide(adminToken,pending.id,pending.version,'rejected','conflict')); }
  finally { await clearAuditFailure(); }
  assert.equal((await service.request(adminToken,pending.id)).state,'submitted');
  assert.equal(await decisionCount(pending.id),0);
  assert.equal(await catalog(),beforeRejectedAudit);
  const countBeforeCreate = (await migrator.query('SELECT count(*)::int AS n FROM businesses')).rows[0].n;
  await failAudit('catalog.edit');
  try { await assert.rejects(service.createBusiness(adminToken,'Rollback preparation')); }
  finally { await clearAuditFailure(); }
  assert.equal((await migrator.query('SELECT count(*)::int AS n FROM businesses')).rows[0].n,countBeforeCreate);
  passed.push('W17 rejected-decision and business-creation audit failures leave no partial records');
  return { passed };
}
