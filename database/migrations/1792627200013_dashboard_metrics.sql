-- Live administrator summaries and bounded first-party aggregate counters.
-- Up Migration
CREATE TABLE tingo_public.metric_collection (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  started_at timestamptz,
  minute_at timestamptz,
  minute_count integer NOT NULL DEFAULT 0 CHECK(minute_count BETWEEN 0 AND 600)
);
INSERT INTO tingo_public.metric_collection(singleton) VALUES(true);
REVOKE ALL ON tingo_public.metric_collection FROM PUBLIC;

CREATE FUNCTION tingo_public.record_page_view(kind text, public_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE place uuid; route uuid; moment timestamptz; bucket date; state record;
BEGIN
  IF kind NOT IN ('discovery','place') OR kind IS NULL OR
    (kind='discovery' AND public_id IS NOT NULL) OR
    (kind='place' AND (public_id IS NULL OR public_id !~ '^[a-z0-9][a-z0-9-]{0,127}$')) THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  -- Same lock order as publication/removal; no transport or visitor data stored.
  PERFORM 1 FROM public.catalog_state WHERE singleton FOR UPDATE;
  IF kind='place' THEN
    SELECT e.place_id INTO place FROM tingo_public.eligible_places e WHERE e.public_id=$2;
    IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  END IF;
  SELECT * INTO state FROM tingo_public.metric_collection WHERE singleton FOR UPDATE;
  moment:=clock_timestamp(); bucket:=(moment AT TIME ZONE 'UTC')::date;
  IF state.minute_at=date_trunc('minute',moment) AND state.minute_count>=600 THEN RAISE EXCEPTION 'rate_limited'; END IF;
  UPDATE tingo_public.metric_collection SET started_at=coalesce(started_at,moment),minute_at=date_trunc('minute',moment),
    minute_count=CASE WHEN minute_at=date_trunc('minute',moment) THEN minute_count+1 ELSE 1 END WHERE singleton;
  SELECT m.id INTO route FROM public.metric_routes m WHERE m.route_kind=kind AND m.place_id IS NOT DISTINCT FROM place;
  IF route IS NULL THEN
    route:=gen_random_uuid(); INSERT INTO public.metric_routes(id,route_kind,place_id) VALUES(route,kind,place);
  END IF;
  INSERT INTO public.daily_page_views(route_id,utc_date,view_count) VALUES(route,bucket,1)
    ON CONFLICT(route_id,utc_date) DO UPDATE SET view_count=public.daily_page_views.view_count+1;
  DELETE FROM public.daily_page_views WHERE utc_date<bucket-89;
END $$;

CREATE FUNCTION tingo_review.dashboard_actor(digest text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE context record;
BEGIN
  SELECT * INTO context FROM tingo_identity.session_context(digest,false);
  IF NOT FOUND THEN RAISE EXCEPTION 'session_required'; END IF;
  IF context.restricted THEN RAISE EXCEPTION 'password_change_required'; END IF;
  IF context.role_code<>'administrator' THEN RAISE EXCEPTION 'forbidden'; END IF;
END $$;

CREATE FUNCTION tingo_review.dashboard_catalog(digest text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  PERFORM tingo_review.dashboard_actor(digest);
  RETURN (SELECT jsonb_build_object('published',jsonb_build_object(
    'attraction',(SELECT count(*)::text FROM tingo_public.eligible_places WHERE kind='attraction'),
    'restaurant',(SELECT count(*)::text FROM tingo_public.eligible_places WHERE kind='restaurant'),
    'hotel',(SELECT count(*)::text FROM tingo_public.eligible_places WHERE kind='lodging')),
    'draftRequests',(SELECT count(*)::text FROM public.change_requests WHERE state='draft' AND blocked_by_removal_id IS NULL),
    'pendingReviews',(SELECT count(*)::text FROM public.change_requests WHERE state='submitted' AND blocked_by_removal_id IS NULL),
    'updatedAt',clock_timestamp()));
END $$;

CREATE FUNCTION tingo_review.dashboard_metrics(digest text, from_day date, to_day date) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE started timestamptz; today date:=(clock_timestamp() AT TIME ZONE 'UTC')::date; result jsonb;
BEGIN
  PERFORM tingo_review.dashboard_actor(digest);
  IF from_day IS NULL OR to_day IS NULL OR from_day>to_day OR to_day>today OR from_day<today-89 OR to_day-from_day>89 THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;
  SELECT started_at INTO started FROM tingo_public.metric_collection WHERE singleton;
  WITH days AS (
    SELECT d::date AS day,CASE WHEN started IS NULL OR d::date<(started AT TIME ZONE 'UTC')::date THEN NULL
      ELSE coalesce((SELECT sum(v.view_count) FROM public.daily_page_views v WHERE v.utc_date=d::date),0)::text END AS views
    FROM generate_series(from_day::timestamp,to_day::timestamp,interval '1 day') d
  ), ranked AS (
    SELECT e.public_id,t.name,sum(v.view_count)::text AS views,sum(v.view_count) AS ranking
    FROM public.daily_page_views v JOIN public.metric_routes m ON m.id=v.route_id
    JOIN tingo_public.eligible_places e ON e.place_id=m.place_id
    JOIN public.place_translations t ON t.place_revision_id=e.id AND t.locale='es'
    WHERE v.utc_date BETWEEN greatest(from_day,(started AT TIME ZONE 'UTC')::date) AND to_day AND started IS NOT NULL
    GROUP BY e.public_id,t.name ORDER BY ranking DESC,e.public_id LIMIT 10
  ) SELECT jsonb_build_object('status','available','timezone','UTC','from',from_day,'to',to_day,
    'updatedAt',clock_timestamp(),'collectionStartedAt',started,
    'total',(SELECT sum(views::numeric)::text FROM days),
    'days',(SELECT jsonb_agg(jsonb_build_object('date',day,'views',views) ORDER BY day) FROM days),
    'topPlaces',coalesce((SELECT jsonb_agg(jsonb_build_object('publicId',public_id,'name',name,'views',views) ORDER BY ranking DESC,public_id) FROM ranked),'[]'::jsonb)) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION tingo_public.record_page_view(text,text),tingo_review.dashboard_actor(text),
  tingo_review.dashboard_catalog(text),tingo_review.dashboard_metrics(text,date,date) FROM PUBLIC;

-- Down Migration
DO $$ BEGIN
  RAISE EXCEPTION 'Forward-only migration: use a reviewed corrective migration; never restore erased values' USING ERRCODE='0A000';
END $$;
