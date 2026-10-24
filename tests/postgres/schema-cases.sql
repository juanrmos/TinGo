-- Synthetic constraint fixtures only; never tourism data or an import.
-- EXPECTED_CASES: 96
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
INSERT INTO categories(id) VALUES (pg_temp.fixture_id('test-category')),(pg_temp.fixture_id('other-category'));
INSERT INTO category_revisions(id,category_id,change_request_id,base_head_version,action) VALUES
  (pg_temp.fixture_id('category-live'),pg_temp.fixture_id('test-category'),pg_temp.fixture_id('live-request'),0,'upsert'),
  (pg_temp.fixture_id('other-category-live'),pg_temp.fixture_id('other-category'),pg_temp.fixture_id('live-request'),0,'upsert');
INSERT INTO category_revision_payloads(id,icon_key) VALUES
  (pg_temp.fixture_id('category-live'),'nature'),(pg_temp.fixture_id('other-category-live'),'nature');
UPDATE categories SET status='published', head_version=1, first_published_at=now(),
  live_revision_id=CASE id WHEN pg_temp.fixture_id('test-category') THEN pg_temp.fixture_id('category-live')
  ELSE pg_temp.fixture_id('other-category-live') END;
INSERT INTO places(id) VALUES (pg_temp.fixture_id('test-place')),(pg_temp.fixture_id('other-place'));
INSERT INTO place_revisions(id,place_id,change_request_id,base_head_version,action) VALUES
  (pg_temp.fixture_id('place-live'),pg_temp.fixture_id('test-place'),pg_temp.fixture_id('live-request'),0,'upsert'),
  (pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('test-place'),pg_temp.fixture_id('draft-request'),1,'upsert'),
  (pg_temp.fixture_id('other-place-draft'),pg_temp.fixture_id('other-place'),pg_temp.fixture_id('other-request'),0,'upsert');
INSERT INTO place_revision_payloads(id,place_id,category_id,kind,latitude,longitude) VALUES
  (pg_temp.fixture_id('place-live'),pg_temp.fixture_id('test-place'),pg_temp.fixture_id('test-category'),'lodging',-9.3,-76.0),
  (pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('test-place'),pg_temp.fixture_id('test-category'),'lodging',-9.3,-76.0),
  (pg_temp.fixture_id('other-place-draft'),pg_temp.fixture_id('other-place'),pg_temp.fixture_id('test-category'),'lodging',-9.3,-76.0);
UPDATE places SET status='published',head_version=1,first_published_at=now(),live_revision_id=pg_temp.fixture_id('place-live')
WHERE id=pg_temp.fixture_id('test-place');
INSERT INTO place_translations(place_revision_id,locale,name) VALUES
  (pg_temp.fixture_id('place-live'),'es','Synthetic approved title'),
  (pg_temp.fixture_id('place-draft'),'es','Synthetic pending title');
INSERT INTO media_assets(id) VALUES (pg_temp.fixture_id('media-a')),(pg_temp.fixture_id('media-b'));
INSERT INTO media_asset_payloads(id,storage_key,width,height,credit) VALUES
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
SELECT pg_temp.expect_error('09 coordinate range', $$UPDATE place_revision_payloads SET latitude=91
  WHERE id=pg_temp.fixture_id('place-draft')$$, '23514');
SELECT pg_temp.expect_error('10 paired arrival coordinates', $$UPDATE place_revision_payloads SET arrival_latitude=-9.3
  WHERE id=pg_temp.fixture_id('place-draft')$$, '23514');
SELECT pg_temp.expect_error('11 public head belongs to own place', $$UPDATE places SET live_revision_id=pg_temp.fixture_id('other-place-draft')
  WHERE id=pg_temp.fixture_id('test-place')$$, '23503');
SELECT pg_temp.expect_error('12 public head belongs to own category', $$UPDATE categories SET live_revision_id=pg_temp.fixture_id('other-category-live')
  WHERE id=pg_temp.fixture_id('test-category')$$, '23503');
SELECT pg_temp.expect_error('13 one place member per request', $$INSERT INTO place_revisions(id,place_id,change_request_id,base_head_version,action)
  VALUES(pg_temp.fixture_id('duplicate-member'),pg_temp.fixture_id('test-place'),pg_temp.fixture_id('draft-request'),1,'upsert')$$, '23505');
SELECT pg_temp.expect_error('14 translation locale uniqueness', $$INSERT INTO place_translations(place_revision_id,locale,name)
  VALUES(pg_temp.fixture_id('place-draft'),'es','Duplicate')$$, '23505');
SELECT pg_temp.expect_error('15 canonical contact syntax', $$INSERT INTO place_contacts(place_revision_id,id,channel,number,display_order)
  VALUES(pg_temp.fixture_id('place-draft'),'test-contact','phone','123',0)$$, '23514');
SELECT pg_temp.expect_error('16 one primary image per snapshot', $$INSERT INTO place_media(place_revision_id,media_id,display_order,is_primary)
  VALUES(pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('media-b'),1,true)$$, '23505');
SELECT pg_temp.expect_error('17 rights approval needs evidence', $$UPDATE media_asset_payloads SET rights_status='approved'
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
  VALUES(pg_temp.fixture_id('bad-audit'),pg_temp.fixture_id('admin'),'review.decision','request',pg_temp.fixture_id('live-request'))$$, '23514');
INSERT INTO audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,catalog_revision,resource_version)
VALUES(pg_temp.fixture_id('decision'),pg_temp.fixture_id('admin'),'review.decision','request',pg_temp.fixture_id('live-request'),pg_temp.fixture_id('live-request'),0,3);
SELECT pg_temp.expect_error('27 one decision event per request', $$INSERT INTO audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,catalog_revision,resource_version)
  VALUES(pg_temp.fixture_id('duplicate-decision'),pg_temp.fixture_id('admin'),'review.decision','request',pg_temp.fixture_id('live-request'),pg_temp.fixture_id('live-request'),0,3)$$, '23505');

-- Illustrative head query only, not the unimplemented backend projection.
SELECT pg_temp.assert_true('28 draft price excluded by approved-head query',
  (SELECT q.amount_min=120.00 FROM places p JOIN place_revisions r ON r.id=p.live_revision_id AND r.place_id=p.id
   JOIN change_requests c ON c.id=r.change_request_id AND c.state='approved'
   JOIN price_quotes q ON q.place_revision_id=r.id WHERE p.id=pg_temp.fixture_id('test-place') AND p.status='published'));
UPDATE change_requests SET state='submitted',version=2,submitted_version=2,
  submitted_by=pg_temp.fixture_id('operator'),submitted_at=now() WHERE id=pg_temp.fixture_id('draft-request');
SELECT pg_temp.assert_true('29 submitted content remains outside public head',
  (SELECT t.name='Synthetic approved title' FROM places p JOIN place_translations t ON t.place_revision_id=p.live_revision_id
   WHERE p.id=pg_temp.fixture_id('test-place') AND t.locale='es'));
UPDATE change_requests SET state='rejected',version=3,decided_by=pg_temp.fixture_id('admin'),decided_at=now(),rejection_reason_code='content_invalid'
WHERE id=pg_temp.fixture_id('draft-request');
SELECT pg_temp.assert_true('30 rejection leaves head and catalog revision unchanged',
  (SELECT live_revision_id=pg_temp.fixture_id('place-live') AND head_version=1 FROM places WHERE id=pg_temp.fixture_id('test-place'))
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
INSERT INTO businesses(id) VALUES
  (pg_temp.fixture_id('business-a')),(pg_temp.fixture_id('business-b')),(pg_temp.fixture_id('business-c'));
INSERT INTO business_payloads(business_id,name) VALUES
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
UPDATE place_revision_payloads SET kind='restaurant' WHERE id=pg_temp.fixture_id('other-place-draft');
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
SELECT pg_temp.expect_error('44 admission mode only belongs to attractions', $$UPDATE place_revision_payloads SET admission_mode='free'
  WHERE id=pg_temp.fixture_id('other-place-draft')$$,'23514');
SELECT pg_temp.expect_error('45 invalid admission mode rejected', $$UPDATE place_revision_payloads SET kind='attraction',admission_mode='invented'
  WHERE id=pg_temp.fixture_id('other-place-draft')$$,'23514');
SELECT pg_temp.expect_error('46 last seen cannot predate session', $$INSERT INTO sessions(token_digest,account_id,expires_at,last_seen_at)
  VALUES(repeat('b',64),pg_temp.fixture_id('owner-a'),now()+interval '8 hours',now()-interval '1 second')$$,'23514');
SELECT pg_temp.expect_error('47 reauthentication cannot exceed expiry', $$INSERT INTO sessions(token_digest,account_id,expires_at,reauthenticated_at)
  VALUES(repeat('c',64),pg_temp.fixture_id('owner-a'),now()+interval '8 hours',now()+interval '9 hours')$$,'23514');
SELECT pg_temp.expect_error('48 temporary password expiry requires restricted credential', $$UPDATE accounts
  SET temporary_password_expires_at=now()+interval '24 hours',password_change_required=false WHERE id=pg_temp.fixture_id('owner-a')$$,'23514');
SELECT pg_temp.expect_error('49 ordinary audit action requires authenticated actor', $$INSERT INTO audit_events(id,action,resource_type,resource_id)
  VALUES(pg_temp.fixture_id('actorless-edit'),'catalog.edit','place',pg_temp.fixture_id('test-place'))$$,'23514');
INSERT INTO audit_events(id,action,resource_type,resource_id,resource_version)
VALUES(pg_temp.fixture_id('bootstrap-audit'),'account.bootstrap','account',pg_temp.fixture_id('admin'),1);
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
  AND EXISTS(SELECT 1 FROM places WHERE id=pg_temp.fixture_id('other-place')));
ROLLBACK TO SAVEPOINT remove_menu_member;

-- New scope: public-ID compatibility, report metadata, aggregation and erasure.
INSERT INTO place_public_ids(place_id,public_id) VALUES
  (pg_temp.fixture_id('test-place'),'test-place'),(pg_temp.fixture_id('other-place'),'other-place');
INSERT INTO category_public_ids(category_id,public_id) VALUES
  (pg_temp.fixture_id('test-category'),'test-category');
SELECT pg_temp.assert_true('52 legacy public URL resolves through erasable mapping',
  (SELECT p.live_revision_id=pg_temp.fixture_id('place-live') FROM place_public_ids u
   JOIN places p ON p.id=u.place_id WHERE u.public_id='test-place'));
INSERT INTO places(id) VALUES(pg_temp.fixture_id('third-place'));
SELECT pg_temp.expect_error('53 public place ID cannot map to two identities', $$INSERT INTO place_public_ids(place_id,public_id)
  VALUES(pg_temp.fixture_id('third-place'),'test-place')$$,'23505');
SELECT pg_temp.expect_error('54 payload cannot borrow another place envelope', $$UPDATE place_revision_payloads
  SET place_id=pg_temp.fixture_id('other-place') WHERE id=pg_temp.fixture_id('place-draft')$$,'23503');
UPDATE place_revision_payloads SET business_id=pg_temp.fixture_id('business-a')
WHERE id IN (pg_temp.fixture_id('place-live'),pg_temp.fixture_id('place-draft'));
INSERT INTO owner_price_reports(id,owner_account_id,business_id,place_id,base_revision_id,base_head_version,status_code)
VALUES(pg_temp.fixture_id('report'),pg_temp.fixture_id('owner-a'),pg_temp.fixture_id('business-a'),
       pg_temp.fixture_id('test-place'),pg_temp.fixture_id('place-live'),1,'changed');
SELECT pg_temp.assert_true('55 report stores base and intent without publishing price',
  (SELECT state='pending' AND version=1 FROM owner_price_reports WHERE id=pg_temp.fixture_id('report'))
  AND (SELECT amount_min=120 FROM price_quotes WHERE place_revision_id=pg_temp.fixture_id('place-live')));
SELECT pg_temp.expect_error('56 report base must belong to the reported place', $$UPDATE owner_price_reports
  SET base_revision_id=pg_temp.fixture_id('other-place-draft') WHERE id=pg_temp.fixture_id('report')$$,'23503');
SELECT pg_temp.expect_error('57 report requires a positive base version', $$UPDATE owner_price_reports
  SET base_head_version=0 WHERE id=pg_temp.fixture_id('report')$$,'23514');
SELECT pg_temp.expect_error('58 report status allowlist', $$UPDATE owner_price_reports
  SET status_code='new_price' WHERE id=pg_temp.fixture_id('report')$$,'23514');
SELECT pg_temp.expect_error('59 duplicate report ID cannot create another row', $$INSERT INTO owner_price_reports
  SELECT * FROM owner_price_reports WHERE id=pg_temp.fixture_id('report')$$,'23505');
SELECT pg_temp.expect_error('60 followup request must have a member for the reported place', $$UPDATE owner_price_reports
  SET followup_request_id=pg_temp.fixture_id('other-request') WHERE id=pg_temp.fixture_id('report')$$,'23503');
INSERT INTO price_report_reviews(id,report_id,actor_id,expected_report_version,outcome)
VALUES(pg_temp.fixture_id('review'),pg_temp.fixture_id('report'),pg_temp.fixture_id('operator'),1,'acknowledged');
SELECT pg_temp.expect_error('61 two staff reviews cannot decide the same report version', $$INSERT INTO price_report_reviews
  (id,report_id,actor_id,expected_report_version,outcome) VALUES(pg_temp.fixture_id('review-race'),
  pg_temp.fixture_id('report'),pg_temp.fixture_id('admin'),1,'dismissed')$$,'23505');
SELECT pg_temp.expect_error('62 proposal review requires a followup request', $$UPDATE price_report_reviews
  SET outcome='proposal_created' WHERE id=pg_temp.fixture_id('review')$$,'23514');
SELECT pg_temp.expect_error('63 acknowledgement cannot carry a proposal ID', $$UPDATE price_report_reviews
  SET followup_request_id=pg_temp.fixture_id('draft-request') WHERE id=pg_temp.fixture_id('review')$$,'23514');
SELECT pg_temp.expect_error('64 review requires an existing actor', $$UPDATE price_report_reviews
  SET actor_id=pg_temp.fixture_id('missing-account') WHERE id=pg_temp.fixture_id('review')$$,'23503');

INSERT INTO metric_routes(id,route_kind,place_id) VALUES
  (pg_temp.fixture_id('metric-place'),'place',pg_temp.fixture_id('test-place')),
  (pg_temp.fixture_id('metric-discovery'),'discovery',NULL),
  (pg_temp.fixture_id('metric-removed'),'removed_place',NULL);
INSERT INTO daily_page_views(route_id,utc_date,view_count) VALUES
  (pg_temp.fixture_id('metric-place'),'2026-10-22',3);
INSERT INTO daily_page_views(route_id,utc_date,view_count) VALUES
  (pg_temp.fixture_id('metric-place'),'2026-10-22',2)
ON CONFLICT (route_id,utc_date) DO UPDATE SET view_count=daily_page_views.view_count+EXCLUDED.view_count;
SELECT pg_temp.assert_true('65 repeated aggregate increment adds to one UTC bucket',
  (SELECT view_count=5 FROM daily_page_views WHERE route_id=pg_temp.fixture_id('metric-place')));
SELECT pg_temp.expect_error('66 analytics cannot store negative counts', $$UPDATE daily_page_views SET view_count=-1$$,'23514');
SELECT pg_temp.expect_error('67 place metric route requires a place', $$INSERT INTO metric_routes(id,route_kind)
  VALUES(pg_temp.fixture_id('bad-route'),'place')$$,'23514');
SELECT pg_temp.expect_error('68 generic removed bucket cannot identify a place', $$UPDATE metric_routes
  SET place_id=pg_temp.fixture_id('test-place') WHERE id=pg_temp.fixture_id('metric-removed')$$,'23514');
SELECT pg_temp.expect_error('69 only one route bucket per published identity', $$INSERT INTO metric_routes(id,route_kind,place_id)
  VALUES(pg_temp.fixture_id('duplicate-route'),'place',pg_temp.fixture_id('test-place'))$$,'23505');
SELECT pg_temp.expect_error('70 one fixed removed bucket', $$INSERT INTO metric_routes(id,route_kind)
  VALUES(pg_temp.fixture_id('duplicate-removed'),'removed_place')$$,'23505');
SELECT pg_temp.expect_error('71 route deletion requires count transfer first', $$DELETE FROM metric_routes
  WHERE id=pg_temp.fixture_id('metric-place')$$,'23001');

INSERT INTO removal_operations(id,actor_id,reason_code)
VALUES(pg_temp.fixture_id('removal'),pg_temp.fixture_id('admin'),'privacy');
SELECT pg_temp.expect_error('72 removal cannot be complete without manifest acknowledgement', $$UPDATE removal_operations
  SET state='complete',completed_at=now() WHERE id=pg_temp.fixture_id('removal')$$,'23514');
SELECT pg_temp.expect_error('73 removal reason cannot retain arbitrary removed text', $$UPDATE removal_operations
  SET reason_code='Synthetic deleted title' WHERE id=pg_temp.fixture_id('removal')$$,'23514');
INSERT INTO removal_targets(operation_id,resource_kind,resource_id,revision_id,field_code)
VALUES(pg_temp.fixture_id('removal'),'place',pg_temp.fixture_id('test-place'),pg_temp.fixture_id('place-draft'),'all_content');
SELECT pg_temp.expect_error('74 removal targets use controlled fields', $$UPDATE removal_targets SET field_code='phone number'$$,'23514');
SELECT pg_temp.expect_error('75 redaction marker requires an operation', $$INSERT INTO place_revisions
  (id,place_id,change_request_id,base_head_version,action,redacted_at)
  VALUES(pg_temp.fixture_id('missing-operation-envelope'),pg_temp.fixture_id('test-place'),
  pg_temp.fixture_id('other-request'),1,'upsert',now())$$,'23514');
SELECT pg_temp.expect_error('76 cannot mark a revision erased while its payload survives', $$UPDATE place_revisions
  SET redacted_at=now(),removal_operation_id=pg_temp.fixture_id('removal')
  WHERE id=pg_temp.fixture_id('place-draft')$$,'23514');

-- Populate every relevant root/child to prove cascade coverage, not just an empty delete.
INSERT INTO place_contacts(place_revision_id,id,channel,number,display_order)
VALUES(pg_temp.fixture_id('place-draft'),'contact','phone','+51999999999',0);
INSERT INTO place_media_translations(place_revision_id,media_id,locale,alt_text)
VALUES(pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('media-a'),'es','Synthetic removed alt text');
INSERT INTO sources(id) VALUES(pg_temp.fixture_id('source'));
INSERT INTO source_payloads(id,url,title) VALUES(pg_temp.fixture_id('source'),'https://example.invalid/source','Synthetic source');
INSERT INTO place_sources(place_revision_id,source_id) VALUES(pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('source'));
INSERT INTO price_item_translations(place_revision_id,item_id,locale,name)
VALUES(pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('room'),'es','Synthetic room');
INSERT INTO price_quote_translations(place_revision_id,quote_id,locale,audience_label,note)
VALUES(pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('rate'),'es','Synthetic audience','Synthetic removed price note');
INSERT INTO lodging_details(place_revision_id,booking_url) VALUES(pg_temp.fixture_id('place-draft'),'https://example.invalid/booking');
INSERT INTO lodging_translations(place_revision_id,locale,stay_note) VALUES(pg_temp.fixture_id('place-draft'),'es','Synthetic stay');
INSERT INTO place_features(id,place_revision_id) VALUES(pg_temp.fixture_id('feature'),pg_temp.fixture_id('place-draft'));
INSERT INTO place_feature_translations(place_revision_id,feature_id,locale,description)
VALUES(pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('feature'),'es','Synthetic feature');
INSERT INTO request_review_notes(change_request_id,note) VALUES(pg_temp.fixture_id('draft-request'),'Synthetic removed review note');
-- Shared media still serves a distinct, nonremoved live payload.
INSERT INTO place_media(place_revision_id,media_id,display_order)
VALUES(pg_temp.fixture_id('place-live'),pg_temp.fixture_id('media-a'),0);
SAVEPOINT atomic_removal;
DELETE FROM place_revision_payloads WHERE id=pg_temp.fixture_id('place-draft');
UPDATE place_revisions SET redacted_at=now(),removal_operation_id=pg_temp.fixture_id('removal')
WHERE id=pg_temp.fixture_id('place-draft');
ROLLBACK TO SAVEPOINT atomic_removal;
SELECT pg_temp.assert_true('77 aborted removal restores payload children and unmarked envelope',
  EXISTS(SELECT 1 FROM place_contacts WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND (SELECT redacted_at IS NULL FROM place_revisions WHERE id=pg_temp.fixture_id('place-draft')));
DELETE FROM place_revision_payloads WHERE id=pg_temp.fixture_id('place-draft');
UPDATE place_revisions SET redacted_at=now(),removal_operation_id=pg_temp.fixture_id('removal')
WHERE id=pg_temp.fixture_id('place-draft');
UPDATE change_requests SET blocked_by_removal_id=pg_temp.fixture_id('removal') WHERE id=pg_temp.fixture_id('draft-request');
DELETE FROM request_review_notes WHERE change_request_id=pg_temp.fixture_id('draft-request');
SELECT pg_temp.assert_true('78 erasure cascades through all populated lodging payload descendants',
  NOT EXISTS(SELECT 1 FROM place_translations WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM place_contacts WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM place_media WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM place_media_translations WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM place_sources WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM price_items WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM price_item_translations WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM price_quotes WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM price_quote_translations WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM lodging_details WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM lodging_translations WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM place_features WHERE place_revision_id=pg_temp.fixture_id('place-draft'))
  AND NOT EXISTS(SELECT 1 FROM place_feature_translations WHERE place_revision_id=pg_temp.fixture_id('place-draft')));
SELECT pg_temp.assert_true('79 envelope decision and blocked metadata survive without review free text',
  (SELECT redacted_at IS NOT NULL FROM place_revisions WHERE id=pg_temp.fixture_id('place-draft'))
  AND (SELECT state='rejected' AND rejection_reason_code='content_invalid' AND blocked_by_removal_id IS NOT NULL
       FROM change_requests WHERE id=pg_temp.fixture_id('draft-request'))
  AND NOT EXISTS(SELECT 1 FROM request_review_notes));
SELECT pg_temp.expect_error('80 redacted revision cannot receive a new payload', $$INSERT INTO place_revision_payloads
  (id,place_id,category_id,kind,latitude,longitude) VALUES(pg_temp.fixture_id('place-draft'),pg_temp.fixture_id('test-place'),
  pg_temp.fixture_id('test-category'),'lodging',-9.3,-76.0)$$,'23514');
SELECT pg_temp.expect_error('81 redaction cannot be cleared for resurrection', $$UPDATE place_revisions
  SET redacted_at=NULL,removal_operation_id=NULL WHERE id=pg_temp.fixture_id('place-draft')$$,'23514');
SELECT pg_temp.assert_true('82 another live revision retains its shared media and price',
  EXISTS(SELECT 1 FROM place_media WHERE place_revision_id=pg_temp.fixture_id('place-live'))
  AND EXISTS(SELECT 1 FROM media_asset_payloads WHERE id=pg_temp.fixture_id('media-a'))
  AND EXISTS(SELECT 1 FROM price_quotes WHERE place_revision_id=pg_temp.fixture_id('place-live')));
INSERT INTO category_translations(category_revision_id,locale,name)
VALUES(pg_temp.fixture_id('other-category-live'),'es','Synthetic category');
DELETE FROM category_revision_payloads WHERE id=pg_temp.fixture_id('other-category-live');
UPDATE category_revisions SET redacted_at=now(),removal_operation_id=pg_temp.fixture_id('removal')
WHERE id=pg_temp.fixture_id('other-category-live');
SELECT pg_temp.assert_true('83 category erasure removes translations and retains revision identity',
  NOT EXISTS(SELECT 1 FROM category_translations WHERE category_revision_id=pg_temp.fixture_id('other-category-live'))
  AND EXISTS(SELECT 1 FROM category_revisions WHERE id=pg_temp.fixture_id('other-category-live')));
SELECT pg_temp.expect_error('84 category payload cannot be resurrected', $$INSERT INTO category_revision_payloads(id,icon_key)
  VALUES(pg_temp.fixture_id('other-category-live'),'nature')$$,'23514');
DELETE FROM place_public_ids WHERE place_id=pg_temp.fixture_id('other-place');
SELECT pg_temp.assert_true('85 deleting a public text mapping preserves only internal identity',
  NOT EXISTS(SELECT 1 FROM place_public_ids WHERE public_id='other-place')
  AND EXISTS(SELECT 1 FROM places WHERE id=pg_temp.fixture_id('other-place')));
INSERT INTO daily_page_views(route_id,utc_date,view_count)
SELECT pg_temp.fixture_id('metric-removed'),utc_date,view_count FROM daily_page_views
WHERE route_id=pg_temp.fixture_id('metric-place')
ON CONFLICT (route_id,utc_date) DO UPDATE SET view_count=daily_page_views.view_count+EXCLUDED.view_count;
DELETE FROM daily_page_views WHERE route_id=pg_temp.fixture_id('metric-place');
DELETE FROM metric_routes WHERE id=pg_temp.fixture_id('metric-place');
SELECT pg_temp.assert_true('86 removed-route rebucketing preserves counts without a place association',
  (SELECT sum(view_count)=5 FROM daily_page_views)
  AND NOT EXISTS(SELECT 1 FROM metric_routes WHERE place_id=pg_temp.fixture_id('test-place')));
INSERT INTO cleanup_locators(object_id,backend_kind,private_locator)
VALUES(pg_temp.fixture_id('cleanup-object'),'media','synthetic/private/path');
INSERT INTO cleanup_tasks(id,operation_id,object_id,backend_kind)
VALUES(pg_temp.fixture_id('cleanup-task'),pg_temp.fixture_id('removal'),pg_temp.fixture_id('cleanup-object'),'media');
SELECT pg_temp.expect_error('87 cleanup cannot be marked complete without a receipt timestamp', $$UPDATE cleanup_tasks
  SET state='complete' WHERE id=pg_temp.fixture_id('cleanup-task')$$,'23514');
SELECT pg_temp.expect_error('88 cleanup retry counts cannot be negative', $$UPDATE cleanup_tasks SET attempt_count=-1$$,'23514');
SELECT pg_temp.expect_error('89 one cleanup task per operation backend and object', $$INSERT INTO cleanup_tasks
  (id,operation_id,object_id,backend_kind) VALUES(pg_temp.fixture_id('duplicate-cleanup'),pg_temp.fixture_id('removal'),
  pg_temp.fixture_id('cleanup-object'),'media')$$,'23505');
UPDATE cleanup_tasks SET state='complete',completed_at=now(),attempt_count=1 WHERE id=pg_temp.fixture_id('cleanup-task');
DELETE FROM cleanup_locators WHERE object_id=pg_temp.fixture_id('cleanup-object');
-- Storage-only simulation of an offline export acknowledgement. Filesystem
-- persistence and crash/retry ordering are exercised by removal-manifest cases.
SELECT tingo_review.acknowledge_removal_manifest(tingo_review.removal_manifest());
UPDATE removal_operations SET state='complete',completed_at=now(),manifest_acknowledged_at=now()
WHERE id=pg_temp.fixture_id('removal');
SELECT pg_temp.assert_true('90 cleanup receipt outlives the deleted private locator',
  (SELECT state='complete' FROM cleanup_tasks WHERE id=pg_temp.fixture_id('cleanup-task'))
  AND NOT EXISTS(SELECT 1 FROM cleanup_locators)
  AND (SELECT state='complete' FROM removal_operations WHERE id=pg_temp.fixture_id('removal')));
DELETE FROM business_payloads WHERE business_id=pg_temp.fixture_id('business-c');
DELETE FROM source_payloads WHERE id=pg_temp.fixture_id('source');
DELETE FROM media_asset_payloads WHERE id=pg_temp.fixture_id('media-b');
SELECT pg_temp.assert_true('91 private business source and media payloads are separately erasable',
  EXISTS(SELECT 1 FROM businesses WHERE id=pg_temp.fixture_id('business-c'))
  AND EXISTS(SELECT 1 FROM sources WHERE id=pg_temp.fixture_id('source'))
  AND EXISTS(SELECT 1 FROM media_assets WHERE id=pg_temp.fixture_id('media-b'))
  AND NOT EXISTS(SELECT 1 FROM business_payloads WHERE business_id=pg_temp.fixture_id('business-c'))
  AND NOT EXISTS(SELECT 1 FROM source_payloads WHERE id=pg_temp.fixture_id('source'))
  AND NOT EXISTS(SELECT 1 FROM media_asset_payloads WHERE id=pg_temp.fixture_id('media-b')));
SELECT pg_temp.expect_error('92 audit action is a code not a removed-value dump', $$INSERT INTO audit_events
  (id,actor_id,action,resource_type,resource_id) VALUES(pg_temp.fixture_id('text-audit'),pg_temp.fixture_id('admin'),
  'Deleted Synthetic title','place',pg_temp.fixture_id('test-place'))$$,'23514');
SELECT pg_temp.expect_error('93 audit resource ID must be opaque UUID not a public name', $$INSERT INTO audit_events
  (id,actor_id,action,resource_type,resource_id) VALUES(pg_temp.fixture_id('named-audit'),pg_temp.fixture_id('admin'),
  'content.redact','place','Synthetic deleted title')$$,'22P02');
-- Demonstrate remaining service boundary honestly: an account FK does not grant permission.
UPDATE owner_price_reports SET owner_account_id=pg_temp.fixture_id('operator') WHERE id=pg_temp.fixture_id('report');
SELECT pg_temp.assert_true('94 documented boundary: raw DML does not enforce owner-role authorization',
  (SELECT owner_account_id=pg_temp.fixture_id('operator') FROM owner_price_reports WHERE id=pg_temp.fixture_id('report')));
DELETE FROM place_revision_payloads WHERE id=pg_temp.fixture_id('other-place-draft');
SELECT pg_temp.assert_true('95 restaurant payload erasure cascades menu sections dishes and quotes',
  NOT EXISTS(SELECT 1 FROM menu_sections WHERE place_revision_id=pg_temp.fixture_id('other-place-draft'))
  AND NOT EXISTS(SELECT 1 FROM menu_section_translations WHERE place_revision_id=pg_temp.fixture_id('other-place-draft'))
  AND NOT EXISTS(SELECT 1 FROM price_items WHERE place_revision_id=pg_temp.fixture_id('other-place-draft'))
  AND NOT EXISTS(SELECT 1 FROM price_quotes WHERE place_revision_id=pg_temp.fixture_id('other-place-draft'))
  AND EXISTS(SELECT 1 FROM place_revisions WHERE id=pg_temp.fixture_id('other-place-draft')));
SELECT pg_temp.assert_true('96 base envelope and report receipts survive unrelated draft erasure',
  (SELECT r.base_revision_id=p.live_revision_id FROM owner_price_reports r JOIN places p ON p.id=r.place_id
   WHERE r.id=pg_temp.fixture_id('report'))
  AND EXISTS(SELECT 1 FROM price_report_reviews WHERE id=pg_temp.fixture_id('review')));
ROLLBACK;
