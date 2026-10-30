-- Proposal management: a draft can be discarded, a proposal carries an optional title and the reviewer's note, and the catalog list and detail say who wrote and decided each proposal.
-- Up Migration

-- A discarded draft is kept for audit and identity reservation; it is never submitted, decided or deleted.
ALTER TABLE public.change_requests
  DROP CONSTRAINT change_requests_state_check,
  DROP CONSTRAINT change_requests_check1,
  DROP CONSTRAINT change_requests_check2;
ALTER TABLE public.change_requests
  ADD CONSTRAINT change_requests_state_check CHECK (state IN ('draft', 'submitted', 'approved', 'rejected', 'discarded')),
  ADD CONSTRAINT change_requests_submission_check CHECK (
    (state IN ('draft', 'discarded') AND submitted_version IS NULL AND submitted_by IS NULL AND submitted_at IS NULL) OR
    (state NOT IN ('draft', 'discarded') AND submitted_version IS NOT NULL AND submitted_version > 0
      AND submitted_version <= version AND submitted_by IS NOT NULL AND submitted_at IS NOT NULL
      AND submitted_at >= created_at)
  ),
  ADD CONSTRAINT change_requests_decision_check CHECK (
    (state IN ('draft', 'submitted', 'discarded') AND decided_by IS NULL AND decided_at IS NULL AND rejection_reason_code IS NULL) OR
    (state = 'approved' AND decided_by IS NOT NULL AND decided_at IS NOT NULL
      AND decided_at >= submitted_at AND rejection_reason_code IS NULL) OR
    (state = 'rejected' AND decided_by IS NOT NULL AND decided_at IS NOT NULL
      AND decided_at >= submitted_at AND rejection_reason_code IS NOT NULL)
  );

-- The proposal title shares the erasable explanatory-text row with the reviewer's note, so the reviewed
-- review_note removal scope already covers both and no removal function changes.
ALTER TABLE public.request_review_notes DROP CONSTRAINT request_review_notes_note_check;
ALTER TABLE public.request_review_notes ALTER COLUMN note DROP NOT NULL;
ALTER TABLE public.request_review_notes ADD COLUMN title text;
ALTER TABLE public.request_review_notes ADD CONSTRAINT request_review_notes_text_check CHECK (
  (note IS NOT NULL OR title IS NOT NULL) AND
  (note IS NULL OR (note = btrim(note) AND length(note) BETWEEN 1 AND 500)) AND
  (title IS NULL OR (title = btrim(title) AND length(title) BETWEEN 1 AND 120 AND title !~ '[[:cntrl:]]'))
);

CREATE OR REPLACE FUNCTION tingo_review.content_projection(request_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT tingo_review.projection(request_id)||jsonb_build_object(
    'categories',coalesce((SELECT jsonb_agg(jsonb_build_object('entityId',r.category_id,'revisionId',r.id,
      'publicId',ids.public_id,'baseHeadVersion',r.base_head_version::text,'currentHeadVersion',c.head_version::text,
      'action',r.action,'redacted',r.redacted_at IS NOT NULL,'snapshot',tingo_review.category_snapshot(r.id)) ORDER BY r.category_id)
      FROM public.category_revisions r JOIN public.categories c ON c.id=r.category_id
      LEFT JOIN public.category_public_ids ids ON ids.category_id=c.id WHERE r.change_request_id=request_id),'[]'::jsonb),
    'places',coalesce((SELECT jsonb_agg(jsonb_build_object('entityId',r.place_id,'revisionId',r.id,
      'publicId',ids.public_id,'baseHeadVersion',r.base_head_version::text,'currentHeadVersion',p.head_version::text,
      'action',r.action,'redacted',r.redacted_at IS NOT NULL,'snapshot',tingo_review.place_snapshot(r.id)) ORDER BY r.place_id)
      FROM public.place_revisions r JOIN public.places p ON p.id=r.place_id
      LEFT JOIN public.place_public_ids ids ON ids.place_id=p.id WHERE r.change_request_id=request_id),'[]'::jsonb))
  ||(SELECT jsonb_build_object('title',n.title,'reviewNote',n.note)
      FROM (SELECT 1) one LEFT JOIN public.request_review_notes n ON n.change_request_id=request_id)
  ||(SELECT jsonb_build_object('authorEmail',a.email,'submittedByEmail',s.email,'decidedByEmail',d.email)
      FROM public.change_requests r JOIN public.accounts a ON a.id=r.author_id
      LEFT JOIN public.accounts s ON s.id=r.submitted_by LEFT JOIN public.accounts d ON d.id=r.decided_by WHERE r.id=request_id)
$$;

-- Saves the members through the reviewed save function, then sets or clears the title in the same transaction.
CREATE FUNCTION tingo_review.save_content_titled(digest text, request_id uuid, expected_version bigint, content jsonb, proposal_title text, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF proposal_title IS NOT NULL AND (proposal_title<>btrim(proposal_title) OR length(proposal_title) NOT BETWEEN 1 AND 120 OR
    proposal_title ~ '[[:cntrl:]]') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM tingo_review.save_content(digest,request_id,expected_version,content,audit_id);
  IF proposal_title IS NULL THEN
    DELETE FROM public.request_review_notes n WHERE n.change_request_id=request_id AND n.note IS NULL;
    UPDATE public.request_review_notes n SET title=NULL WHERE n.change_request_id=request_id;
  ELSE
    INSERT INTO public.request_review_notes(change_request_id,title) VALUES(request_id,proposal_title)
      ON CONFLICT (change_request_id) DO UPDATE SET title=EXCLUDED.title;
  END IF;
  RETURN tingo_review.content_projection(request_id);
END $$;

-- Decides through the reviewed decision function, then keeps the reviewer's note; a retried decision keeps the first note.
CREATE FUNCTION tingo_review.decide_content_noted(digest text, request_id uuid, reviewed_version bigint, decision text, reason text, review_note text, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF review_note IS NOT NULL AND (review_note<>btrim(review_note) OR length(review_note) NOT BETWEEN 1 AND 500 OR
    review_note ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]') THEN RAISE EXCEPTION 'invalid_input'; END IF;
  PERFORM tingo_review.decide_content(digest,request_id,reviewed_version,decision,reason,audit_id);
  IF review_note IS NOT NULL THEN
    INSERT INTO public.request_review_notes(change_request_id,note) VALUES(request_id,review_note)
      ON CONFLICT (change_request_id) DO UPDATE SET note=coalesce(public.request_review_notes.note,EXCLUDED.note);
  END IF;
  RETURN tingo_review.content_projection(request_id);
END $$;

-- Only a draft can be discarded, by its author or an administrator; an ownership proposal has its own flow.
CREATE FUNCTION tingo_review.discard_content(digest text, request_id uuid, expected_version bigint, audit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; request public.change_requests%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(846207,1);
  actor_id:=tingo_review.actor(digest,ARRAY[]::uuid[],false,false);
  IF request_id IS NULL OR expected_version IS NULL OR expected_version<1 OR audit_id IS NULL THEN RAISE EXCEPTION 'invalid_input'; END IF;
  request:=tingo_review.content_lock(request_id,actor_id);
  IF EXISTS (SELECT 1 FROM public.business_ownership_revisions m WHERE m.change_request_id=request_id) THEN RAISE EXCEPTION 'invalid_input'; END IF;
  IF request.state='discarded' THEN RETURN tingo_review.content_projection(request_id); END IF;
  IF request.state<>'draft' OR request.version<>expected_version THEN RAISE EXCEPTION 'conflict'; END IF;
  UPDATE public.change_requests SET state='discarded',version=version+1,updated_at=clock_timestamp() WHERE id=request_id;
  INSERT INTO public.audit_events(id,actor_id,action,resource_type,resource_id,change_request_id,resource_version)
    VALUES(audit_id,actor_id,'catalog.edit','request',request_id,request_id,request.version+1);
  RETURN tingo_review.content_projection(request_id);
END $$;

-- The catalog list names a proposal by its title, else its first named place or category, else not at all (the
-- interface words the gap); it also reports who wrote it and when it was sent and decided. Discarded drafts sort last.
CREATE OR REPLACE FUNCTION tingo_review.workspace_catalog(digest text, search_text text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor_id uuid; administrator boolean; result jsonb;
BEGIN
  actor_id:=tingo_review.catalog_reader(digest);
  IF search_text IS NULL OR length(search_text)>80 THEN RAISE EXCEPTION 'invalid_input'; END IF;
  SELECT role_code='administrator' INTO administrator FROM public.accounts WHERE id=actor_id;
  WITH category_rows AS (
    SELECT c.id AS "entityId",i.public_id AS "publicId",c.head_version::text AS version,c.status,t.name,q.decided_at AS "updatedAt"
    FROM public.categories c JOIN public.category_public_ids i ON i.category_id=c.id
    JOIN public.category_revisions r ON r.id=c.live_revision_id AND r.redacted_at IS NULL
    JOIN public.change_requests q ON q.id=r.change_request_id
    JOIN public.category_translations t ON t.category_revision_id=r.id AND t.locale='es'
    WHERE strpos(lower(t.name),lower(search_text))>0 ORDER BY t.name,c.id LIMIT 101
  ), place_rows AS (
    SELECT p.id AS "entityId",i.public_id AS "publicId",p.head_version::text AS version,p.status,t.name,
      d.kind,ct.name AS "categoryName",q.decided_at AS "updatedAt"
    FROM public.places p JOIN public.place_public_ids i ON i.place_id=p.id
    JOIN public.place_revisions r ON r.id=p.live_revision_id AND r.redacted_at IS NULL
    JOIN public.change_requests q ON q.id=r.change_request_id
    JOIN public.place_translations t ON t.place_revision_id=r.id AND t.locale='es'
    LEFT JOIN public.place_revision_payloads d ON d.id=r.id
    LEFT JOIN public.categories pc ON pc.id=d.category_id
    LEFT JOIN public.category_revisions cr ON cr.id=pc.live_revision_id AND cr.redacted_at IS NULL
    LEFT JOIN public.category_translations ct ON ct.category_revision_id=cr.id AND ct.locale='es'
    WHERE strpos(lower(t.name),lower(search_text))>0 ORDER BY t.name,p.id LIMIT 101
  ), business_rows AS (
    SELECT b.id,p.name,b.version::text FROM public.businesses b JOIN public.business_payloads p ON p.business_id=b.id
    WHERE strpos(lower(p.name),lower(search_text))>0 ORDER BY p.name,b.id LIMIT 101
  ), media_rows AS (
    SELECT id,credit,width,height FROM public.media_asset_payloads WHERE rights_status='approved'
      AND rights_checked_at<=clock_timestamp() AND strpos(lower(credit),lower(search_text))>0 ORDER BY credit,id LIMIT 101
  ), source_rows AS (
    SELECT id,title,url FROM public.source_payloads WHERE strpos(lower(title||' '||url),lower(search_text))>0 ORDER BY title,id LIMIT 101
  ), request_rows AS (
    SELECT req.id,req.state,req.version::text,req.updated_at AS "updatedAt",n.title,a.email AS "authorEmail",
      req.submitted_at AS "submittedAt",req.decided_at AS "decidedAt",req.rejection_reason_code AS "rejectionReason",
      (SELECT count(*) FROM public.place_revisions r WHERE r.change_request_id=req.id)+
        (SELECT count(*) FROM public.category_revisions r WHERE r.change_request_id=req.id) AS "memberCount",
      coalesce(n.title,
        (SELECT t.name FROM public.place_revisions r JOIN public.place_translations t ON t.place_revision_id=r.id
          WHERE r.change_request_id=req.id AND t.locale='es' ORDER BY r.id LIMIT 1),
        (SELECT t.name FROM public.category_revisions r JOIN public.category_translations t ON t.category_revision_id=r.id
          WHERE r.change_request_id=req.id AND t.locale='es' ORDER BY r.id LIMIT 1)) AS name
    FROM public.change_requests req JOIN public.accounts a ON a.id=req.author_id
    LEFT JOIN public.request_review_notes n ON n.change_request_id=req.id
    WHERE (administrator OR req.author_id=actor_id)
      AND NOT EXISTS(SELECT 1 FROM public.business_ownership_revisions m WHERE m.change_request_id=req.id)
  ), matching_requests AS (
    SELECT * FROM request_rows WHERE strpos(lower(coalesce(name,'')),lower(search_text))>0
      ORDER BY state='discarded',"updatedAt" DESC,id LIMIT 101
  ) SELECT jsonb_build_object(
    'categories',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM category_rows LIMIT 100) r),'[]'::jsonb),
    'places',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM place_rows LIMIT 100) r),'[]'::jsonb),
    'businesses',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM business_rows LIMIT 100) r),'[]'::jsonb),
    'media',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM media_rows LIMIT 100) r),'[]'::jsonb),
    'sources',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM source_rows LIMIT 100) r),'[]'::jsonb),
    'requests',coalesce((SELECT jsonb_agg(r) FROM (SELECT * FROM matching_requests LIMIT 100) r),'[]'::jsonb),
    'truncated',(SELECT count(*)>100 FROM category_rows) OR (SELECT count(*)>100 FROM place_rows) OR
      (SELECT count(*)>100 FROM business_rows) OR (SELECT count(*)>100 FROM media_rows) OR
      (SELECT count(*)>100 FROM source_rows) OR (SELECT count(*)>100 FROM matching_requests)
  ) INTO result;
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION tingo_review.save_content_titled(text,uuid,bigint,jsonb,text,uuid),
  tingo_review.decide_content_noted(text,uuid,bigint,text,text,text,uuid),
  tingo_review.discard_content(text,uuid,bigint,uuid) FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
