-- Synthetic constraint fixtures only; never tourism data or an import.
-- EXPECTED_CASES: 51
BEGIN;

CREATE FUNCTION pg_temp.fixture_id(label text) RETURNS uuid
LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT md5(label)::uuid $$;

CREATE FUNCTION pg_temp.assert_true(label text, actual boolean) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF actual IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL %', label; END IF;
  RAISE NOTICE 'PASS %', label;
END $$;

CREATE FUNCTION pg_temp.expect_error(label text, command text, expected text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE actual text;
BEGIN
  BEGIN
    EXECUTE command;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS actual = RETURNED_SQLSTATE;
    IF actual <> expected THEN
      RAISE EXCEPTION 'FAIL %: expected SQLSTATE %, got % (%)', label, expected, actual, SQLERRM;
    END IF;
    RAISE NOTICE 'PASS %', label;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: expected SQLSTATE %, statement succeeded', label, expected;
END $$;

INSERT INTO accounts(id,email,password_hash,role_code) VALUES
  (pg_temp.fixture_id('admin'),'admin@example.invalid','synthetic-not-a-login-hash','administrator'),
  (pg_temp.fixture_id('operator'),'operator@example.invalid','synthetic-not-a-login-hash','operator');
INSERT INTO change_requests(id,author_id,state,version,submitted_version,submitted_by,submitted_at,decided_by,decided_at)
VALUES (pg_temp.fixture_id('live-request'),pg_temp.fixture_id('admin'),'approved',3,2,
        pg_temp.fixture_id('admin'),now(),pg_temp.fixture_id('admin'),now());
INSERT INTO change_requests(id,author_id) VALUES
  (pg_temp.fixture_id('draft-request'),pg_temp.fixture_id('operator')),
  (pg_temp.fixture_id('other-request'),pg_temp.fixture_id('operator'));
INSERT INTO categories(id) VALUES ('test-category'),('other-category');
INSERT INTO category_revisions(id,category_id,change_request_id,base_head_version,action,icon_key) VALUES
  (pg_temp.fixture_id('category-live'),'test-category',pg_temp.fixture_id('live-request'),0,'upsert','nature'),
  (pg_temp.fixture_id('other-category-live'),'other-category',pg_temp.fixture_id('live-request'),0,'upsert','nature');
UPDATE categories SET status='published', head_version=1, first_published_at=now(),
  live_revision_id=CASE id WHEN 'test-category' THEN pg_temp.fixture_id('category-live')
  ELSE pg_temp.fixture_id('other-category-live') END;
INSERT INTO places(id) VALUES ('test-place'),('other-place');
INSERT INTO place_revisions(id,place_id,change_request_id,base_head_version,action,category_id,kind,latitude,longitude) VALUES
  (pg_temp.fixture_id('place-live'),'test-place',pg_temp.fixture_id('live-request'),0,'upsert','test-category','lodging',-9.3,-76.0),
  (pg_temp.fixture_id('place-draft'),'test-place',pg_temp.fixture_id('draft-request'),1,'upsert','test-category','lodging',-9.3,-76.0),
  (pg_temp.fixture_id('other-place-draft'),'other-place',pg_temp.fixture_id('other-request'),0,'upsert','test-category','lodging',-9.3,-76.0);
UPDATE places SET status='published',head_version=1,first_published_at=now(),live_revision_id=pg_temp.fixture_id('place-live')
WHERE id='test-place';
INSERT INTO place_translations(place_revision_id,locale,name) VALUES
  (pg_temp.fixture_id('place-live'),'es','Synthetic approved title'),
  (pg_temp.fixture_id('place-draft'),'es','Synthetic pending title');
INSERT INTO media_assets(id,storage_key,width,height,credit) VALUES
  (pg_temp.fixture_id('media-a'),'test/a',10,10,'Synthetic credit'),
  (pg_temp.fixture_id('media-b'),'test/b',10,10,'Synthetic credit');
INSERT INTO place_media(place_revision_id,media_id,display_order,is_primary) VALUES
  (pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('media-a'),0,true);
INSERT INTO price_items(id,place_revision_id,kind) VALUES
  (pg_temp.fixture_id('room'),pg_temp.fixture_id('place-live'),'room'),
  (pg_temp.fixture_id('room'),pg_temp.fixture_id('place-draft'),'room');
INSERT INTO price_quotes(id,place_revision_id,item_id,audience_code,price_kind,amount_min,currency_code,charging_unit) VALUES
  (pg_temp.fixture_id('rate'),pg_temp.fixture_id('place-live'),pg_temp.fixture_id('room'),'all','exact',120.00,'PEN','room_night'),
  (pg_temp.fixture_id('rate'),pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('room'),'all','exact',999.00,'PEN','room_night');

SELECT pg_temp.assert_true('01 reference seeds', (SELECT count(*)=3 FROM roles) AND (SELECT count(*)=2 FROM locales));
SELECT pg_temp.expect_error('02 email case collision', $$INSERT INTO accounts(id,email,password_hash,role_code)
  VALUES(pg_temp.fixture_id('duplicate'),'ADMIN@example.invalid','synthetic','operator')$$, '23505');
SELECT pg_temp.expect_error('03 unknown account role', $$UPDATE accounts SET role_code='invented' WHERE id=pg_temp.fixture_id('operator')$$, '23503');
SELECT pg_temp.expect_error('04 expired-at-creation session', $$INSERT INTO sessions(token_digest,account_id,expires_at)
  VALUES(repeat('a',64),pg_temp.fixture_id('operator'),now())$$, '23514');
SELECT pg_temp.expect_error('05 submission metadata required', $$UPDATE change_requests SET state='submitted'
  WHERE id=pg_temp.fixture_id('draft-request')$$, '23514');
SELECT pg_temp.expect_error('06 rejection reason required', $$UPDATE change_requests SET state='rejected',version=3,
  submitted_version=2,submitted_by=pg_temp.fixture_id('operator'),submitted_at=now(),decided_by=pg_temp.fixture_id('admin'),decided_at=now()
  WHERE id=pg_temp.fixture_id('draft-request')$$, '23514');
SELECT pg_temp.expect_error('07 approval actor required', $$UPDATE change_requests SET decided_by=NULL
  WHERE id=pg_temp.fixture_id('live-request')$$, '23514');
SELECT pg_temp.expect_error('08 first-publication withdrawal invalid', $$UPDATE place_revisions SET action='withdraw'
  WHERE id=pg_temp.fixture_id('other-place-draft')$$, '23514');
SELECT pg_temp.expect_error('09 coordinate range', $$UPDATE place_revisions SET latitude=91
  WHERE id=pg_temp.fixture_id('place-draft')$$, '23514');
SELECT pg_temp.expect_error('10 paired arrival coordinates', $$UPDATE place_revisions SET arrival_latitude=-9.3
  WHERE id=pg_temp.fixture_id('place-draft')$$, '23514');
SELECT pg_temp.expect_error('11 public head belongs to own place', $$UPDATE places SET live_revision_id=pg_temp.fixture_id('other-place-draft')
  WHERE id='test-place'$$, '23503');
SELECT pg_temp.expect_error('12 public head belongs to own category', $$UPDATE categories SET live_revision_id=pg_temp.fixture_id('other-category-live')
  WHERE id='test-category'$$, '23503');
SELECT pg_temp.expect_error('13 one place member per request', $$INSERT INTO place_revisions(id,place_id,change_request_id,base_head_version,action,category_id,kind,latitude,longitude)
  VALUES(pg_temp.fixture_id('duplicate-member'),'test-place',pg_temp.fixture_id('draft-request'),1,'upsert','test-category','lodging',-9.3,-76.0)$$, '23505');
SELECT pg_temp.expect_error('14 translation locale uniqueness', $$INSERT INTO place_translations(place_revision_id,locale,name)
  VALUES(pg_temp.fixture_id('place-draft'),'es','Duplicate')$$, '23505');
SELECT pg_temp.expect_error('15 canonical contact syntax', $$INSERT INTO place_contacts(place_revision_id,id,channel,number,display_order)
  VALUES(pg_temp.fixture_id('place-draft'),'test-contact','phone','123',0)$$, '23514');
SELECT pg_temp.expect_error('16 one primary image per snapshot', $$INSERT INTO place_media(place_revision_id,media_id,display_order,is_primary)
  VALUES(pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('media-b'),1,true)$$, '23505');
SELECT pg_temp.expect_error('17 rights approval needs evidence', $$UPDATE media_assets SET rights_status='approved'
  WHERE id=pg_temp.fixture_id('media-a')$$, '23514');
SELECT pg_temp.expect_error('18 quote cannot borrow another snapshot item', $$INSERT INTO price_quotes(id,place_revision_id,item_id,audience_code,price_kind,charging_unit)
  VALUES(pg_temp.fixture_id('foreign-quote'),pg_temp.fixture_id('other-place-draft'),pg_temp.fixture_id('room'),'all','unknown','night')$$, '23503');
SELECT pg_temp.expect_error('19 quote translation stays inside snapshot', $$INSERT INTO price_quote_translations(place_revision_id,quote_id,locale,audience_label)
  VALUES(pg_temp.fixture_id('other-place-draft'),pg_temp.fixture_id('rate'),'es','Example')$$, '23503');
SELECT pg_temp.expect_error('20 alt text requires same snapshot media link', $$INSERT INTO place_media_translations(place_revision_id,media_id,locale,alt_text)
  VALUES(pg_temp.fixture_id('other-place-draft'),pg_temp.fixture_id('media-a'),'es','Example')$$, '23503');
SELECT pg_temp.expect_error('21 known price requires amount', $$UPDATE price_quotes SET amount_min=NULL
  WHERE place_revision_id=pg_temp.fixture_id('place-draft')$$, '23514');
SELECT pg_temp.expect_error('22 unknown price has no amount', $$UPDATE price_quotes SET price_kind='unknown'
  WHERE place_revision_id=pg_temp.fixture_id('place-draft')$$, '23514');
SELECT pg_temp.expect_error('23 price range ordering', $$UPDATE price_quotes SET price_kind='range',amount_max=1.00
  WHERE place_revision_id=pg_temp.fixture_id('place-draft')$$, '23514');
SELECT pg_temp.expect_error('24 validity date ordering', $$UPDATE price_quotes SET valid_from='2026-10-22',valid_until='2026-10-21'
  WHERE place_revision_id=pg_temp.fixture_id('place-draft')$$, '23514');
SELECT pg_temp.expect_error('25 public revision singleton', $$INSERT INTO catalog_state(singleton) VALUES(false)$$, '23514');
SELECT pg_temp.expect_error('26 decision needs request and catalog revision', $$INSERT INTO audit_events(id,actor_id,action,resource_type,resource_id)
  VALUES(pg_temp.fixture_id('bad-audit'),pg_temp.fixture_id('admin'),'review.decision','request','example')$$, '23514');
INSERT INTO audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,catalog_revision,resource_version)
VALUES(pg_temp.fixture_id('decision'),pg_temp.fixture_id('admin'),'review.decision','request','example',pg_temp.fixture_id('live-request'),0,3);
SELECT pg_temp.expect_error('27 one decision event per request', $$INSERT INTO audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,catalog_revision,resource_version)
  VALUES(pg_temp.fixture_id('duplicate-decision'),pg_temp.fixture_id('admin'),'review.decision','request','example',pg_temp.fixture_id('live-request'),0,3)$$, '23505');

-- Illustrative head query only, not the unimplemented backend projection.
SELECT pg_temp.assert_true('28 draft price excluded by approved-head query',
  (SELECT q.amount_min=120.00 FROM places p JOIN place_revisions r ON r.id=p.live_revision_id AND r.place_id=p.id
   JOIN change_requests c ON c.id=r.change_request_id AND c.state='approved'
   JOIN price_quotes q ON q.place_revision_id=r.id WHERE p.id='test-place' AND p.status='published'));
UPDATE change_requests SET state='submitted',version=2,submitted_version=2,
  submitted_by=pg_temp.fixture_id('operator'),submitted_at=now() WHERE id=pg_temp.fixture_id('draft-request');
SELECT pg_temp.assert_true('29 submitted content remains outside public head',
  (SELECT t.name='Synthetic approved title' FROM places p JOIN place_translations t ON t.place_revision_id=p.live_revision_id
   WHERE p.id='test-place' AND t.locale='es'));
UPDATE change_requests SET state='rejected',version=3,decided_by=pg_temp.fixture_id('admin'),decided_at=now(),rejection_reason='Synthetic rejection'
WHERE id=pg_temp.fixture_id('draft-request');
SELECT pg_temp.assert_true('30 rejection leaves head and catalog revision unchanged',
  (SELECT live_revision_id=pg_temp.fixture_id('place-live') AND head_version=1 FROM places WHERE id='test-place')
  AND (SELECT revision=0 FROM catalog_state));
SELECT pg_temp.assert_true('31 administrator self-approval has separate attribution',
  (SELECT author_id=decided_by AND submitted_by=author_id AND decided_at IS NOT NULL
   FROM change_requests WHERE id=pg_temp.fixture_id('live-request')));

-- Expected boundary: DDL alone does not freeze submitted/rejected children.
-- Application transaction/permissions tests must enforce that rule later.
UPDATE place_translations SET name='Direct DML bypass' WHERE place_revision_id=pg_temp.fixture_id('place-draft');
SELECT pg_temp.assert_true('32 documented boundary: direct DML bypasses editorial freeze',
  (SELECT name='Direct DML bypass' FROM place_translations WHERE place_revision_id=pg_temp.fixture_id('place-draft') AND locale='es'));

-- Expanded confirmed scope: approved ownership, menu dishes, PEN/USD and sessions.
INSERT INTO accounts(id,email,password_hash,role_code) VALUES
  (pg_temp.fixture_id('owner-a'),'owner-a@example.invalid','synthetic','business_owner'),
  (pg_temp.fixture_id('owner-b'),'owner-b@example.invalid','synthetic','business_owner');
INSERT INTO businesses(id,name) VALUES
  (pg_temp.fixture_id('business-a'),'Synthetic business A'),
  (pg_temp.fixture_id('business-b'),'Synthetic business B'),
  (pg_temp.fixture_id('business-c'),'Synthetic business C');
INSERT INTO business_ownership_revisions(id,business_id,change_request_id,base_business_version,owner_account_id) VALUES
  (pg_temp.fixture_id('assignment-a'),pg_temp.fixture_id('business-a'),pg_temp.fixture_id('live-request'),1,pg_temp.fixture_id('owner-a')),
  (pg_temp.fixture_id('assignment-b'),pg_temp.fixture_id('business-b'),pg_temp.fixture_id('live-request'),1,pg_temp.fixture_id('owner-a')),
  (pg_temp.fixture_id('assignment-c'),pg_temp.fixture_id('business-c'),pg_temp.fixture_id('live-request'),1,pg_temp.fixture_id('owner-a')),
  (pg_temp.fixture_id('assignment-pending'),pg_temp.fixture_id('business-a'),pg_temp.fixture_id('other-request'),2,pg_temp.fixture_id('owner-b'));
INSERT INTO business_owners(business_id,account_id,assigned_by,approved_by,assignment_revision_id) VALUES
  (pg_temp.fixture_id('business-a'),pg_temp.fixture_id('owner-a'),pg_temp.fixture_id('admin'),pg_temp.fixture_id('admin'),pg_temp.fixture_id('assignment-a')),
  (pg_temp.fixture_id('business-b'),pg_temp.fixture_id('owner-a'),pg_temp.fixture_id('admin'),pg_temp.fixture_id('admin'),pg_temp.fixture_id('assignment-b'));
UPDATE businesses SET version=2 WHERE id IN (pg_temp.fixture_id('business-a'),pg_temp.fixture_id('business-b'));
SELECT pg_temp.expect_error('33 business cannot have two current owners', $$INSERT INTO business_owners(business_id,account_id,assigned_by,approved_by,assignment_revision_id)
  VALUES(pg_temp.fixture_id('business-a'),pg_temp.fixture_id('owner-b'),pg_temp.fixture_id('operator'),pg_temp.fixture_id('admin'),pg_temp.fixture_id('assignment-pending'))$$,'23505');
SELECT pg_temp.assert_true('34 one owner can own several businesses',
  (SELECT count(*)=2 FROM business_owners WHERE account_id=pg_temp.fixture_id('owner-a')));
SELECT pg_temp.assert_true('35 proposed ownership does not overwrite current assignment',
  (SELECT account_id=pg_temp.fixture_id('owner-a') FROM business_owners WHERE business_id=pg_temp.fixture_id('business-a'))
  AND (SELECT owner_account_id=pg_temp.fixture_id('owner-b') FROM business_ownership_revisions WHERE id=pg_temp.fixture_id('assignment-pending')));
SELECT pg_temp.expect_error('36 assignment revision belongs to own business', $$UPDATE business_owners
  SET assignment_revision_id=pg_temp.fixture_id('assignment-c') WHERE business_id=pg_temp.fixture_id('business-a')$$,'23503');
SELECT pg_temp.expect_error('37 one ownership member per request and business', $$INSERT INTO business_ownership_revisions(id,business_id,change_request_id,base_business_version,owner_account_id)
  VALUES(pg_temp.fixture_id('duplicate-assignment'),pg_temp.fixture_id('business-a'),pg_temp.fixture_id('other-request'),2,pg_temp.fixture_id('owner-a'))$$,'23505');
INSERT INTO price_quotes(id,place_revision_id,item_id,audience_code,price_kind,amount_min,currency_code,charging_unit)
VALUES(pg_temp.fixture_id('usd-rate'),pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('room'),'all','exact',35.00,'USD','room_night');
SELECT pg_temp.assert_true('38 PEN and USD are independently stored reference prices',
  (SELECT count(*)=2 AND count(DISTINCT currency_code)=2 FROM price_quotes WHERE place_revision_id=pg_temp.fixture_id('place-draft')));
SELECT pg_temp.expect_error('39 unsupported currency rejected', $$UPDATE price_quotes SET currency_code='EUR'
  WHERE id=pg_temp.fixture_id('usd-rate')$$,'23514');
SELECT pg_temp.expect_error('40 dish requires menu section', $$INSERT INTO price_items(id,place_revision_id,kind)
  VALUES(pg_temp.fixture_id('missing-section'),pg_temp.fixture_id('other-place-draft'),'dish')$$,'23514');
-- Subtype completeness is an application publication rule, not a SQL CHECK.
UPDATE place_revisions SET kind='restaurant' WHERE id=pg_temp.fixture_id('other-place-draft');
INSERT INTO menu_sections(place_revision_id,id) VALUES(pg_temp.fixture_id('other-place-draft'),pg_temp.fixture_id('menu-section'));
INSERT INTO menu_section_translations(place_revision_id,section_id,locale,name)
VALUES(pg_temp.fixture_id('other-place-draft'),pg_temp.fixture_id('menu-section'),'es','Synthetic menu');
INSERT INTO price_items(id,place_revision_id,kind,menu_section_id,is_featured)
VALUES(pg_temp.fixture_id('dish'),pg_temp.fixture_id('other-place-draft'),'dish',pg_temp.fixture_id('menu-section'),true);
SELECT pg_temp.expect_error('41 menu section cannot cross snapshots', $$INSERT INTO price_items(id,place_revision_id,kind,menu_section_id)
  VALUES(pg_temp.fixture_id('foreign-dish'),pg_temp.fixture_id('place-draft'),'dish',pg_temp.fixture_id('menu-section'))$$,'23503');
SELECT pg_temp.expect_error('42 non-dish cannot be a featured dish', $$UPDATE price_items SET is_featured=true
  WHERE place_revision_id=pg_temp.fixture_id('place-draft') AND kind='room'$$,'23514');
SELECT pg_temp.expect_error('43 menu section locale uniqueness', $$INSERT INTO menu_section_translations(place_revision_id,section_id,locale,name)
  VALUES(pg_temp.fixture_id('other-place-draft'),pg_temp.fixture_id('menu-section'),'es','Duplicate')$$,'23505');
SELECT pg_temp.expect_error('44 admission mode only belongs to attractions', $$UPDATE place_revisions SET admission_mode='free'
  WHERE id=pg_temp.fixture_id('other-place-draft')$$,'23514');
SELECT pg_temp.expect_error('45 invalid admission mode rejected', $$UPDATE place_revisions SET kind='attraction',admission_mode='invented'
  WHERE id=pg_temp.fixture_id('other-place-draft')$$,'23514');
SELECT pg_temp.expect_error('46 last seen cannot predate session', $$INSERT INTO sessions(token_digest,account_id,expires_at,last_seen_at)
  VALUES(repeat('b',64),pg_temp.fixture_id('owner-a'),now()+interval '8 hours',now()-interval '1 second')$$,'23514');
SELECT pg_temp.expect_error('47 reauthentication cannot exceed expiry', $$INSERT INTO sessions(token_digest,account_id,expires_at,reauthenticated_at)
  VALUES(repeat('c',64),pg_temp.fixture_id('owner-a'),now()+interval '8 hours',now()+interval '9 hours')$$,'23514');
SELECT pg_temp.expect_error('48 temporary password expiry requires restricted credential', $$UPDATE accounts
  SET temporary_password_expires_at=now()+interval '24 hours',password_change_required=false WHERE id=pg_temp.fixture_id('owner-a')$$,'23514');
SELECT pg_temp.expect_error('49 ordinary audit action requires authenticated actor', $$INSERT INTO audit_events(id,action,resource_type,resource_id)
  VALUES(pg_temp.fixture_id('actorless-edit'),'catalog.edit','place','test-place')$$,'23514');
INSERT INTO audit_events(id,action,resource_type,resource_id,resource_version)
VALUES(pg_temp.fixture_id('bootstrap-audit'),'account.bootstrap','account',pg_temp.fixture_id('admin')::text,1);
SELECT pg_temp.assert_true('50 first-admin bootstrap needs no fictitious session actor',
  (SELECT actor_id IS NULL AND action='account.bootstrap' FROM audit_events WHERE id=pg_temp.fixture_id('bootstrap-audit')));
INSERT INTO price_quotes(id,place_revision_id,item_id,audience_code,price_kind,amount_min,currency_code,charging_unit)
VALUES(pg_temp.fixture_id('dish-quote'),pg_temp.fixture_id('other-place-draft'),pg_temp.fixture_id('dish'),'all','exact',25.00,'PEN','dish');
SAVEPOINT remove_menu_member;
DELETE FROM place_revisions WHERE id=pg_temp.fixture_id('other-place-draft');
SELECT pg_temp.assert_true('51 draft member removal cleans menu children but reserves identity',
  NOT EXISTS(SELECT 1 FROM menu_sections WHERE place_revision_id=pg_temp.fixture_id('other-place-draft'))
  AND NOT EXISTS(SELECT 1 FROM price_items WHERE place_revision_id=pg_temp.fixture_id('other-place-draft'))
  AND NOT EXISTS(SELECT 1 FROM price_quotes WHERE place_revision_id=pg_temp.fixture_id('other-place-draft'))
  AND EXISTS(SELECT 1 FROM places WHERE id='other-place'));
ROLLBACK TO SAVEPOINT remove_menu_member;
ROLLBACK;
