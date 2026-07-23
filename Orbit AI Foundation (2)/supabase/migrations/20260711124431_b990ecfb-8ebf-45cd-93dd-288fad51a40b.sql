
-- 1) contact_segments table
CREATE TABLE public.contact_segments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  filter JSONB NOT NULL DEFAULT '{}'::jsonb,
  contact_count INTEGER NOT NULL DEFAULT 0,
  last_synced_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX contact_segments_workspace_idx ON public.contact_segments(workspace_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.contact_segments TO authenticated;
GRANT ALL ON public.contact_segments TO service_role;

ALTER TABLE public.contact_segments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wm manage segments" ON public.contact_segments
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE TRIGGER trg_contact_segments_upd BEFORE UPDATE ON public.contact_segments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2) Extend segment matcher (backward compatible)
CREATE OR REPLACE FUNCTION public.match_contacts_for_segment(_workspace_id uuid, _segment jsonb)
RETURNS TABLE(id uuid, email text, phone text, full_name text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _tags TEXT[];
  _exclude_tags TEXT[];
  _min_score INT;
  _max_score INT;
  _has_email BOOLEAN;
  _has_phone BOOLEAN;
  _search TEXT;
  _business_unit TEXT;
  _created_after TIMESTAMPTZ;
  _created_before TIMESTAMPTZ;
BEGIN
  IF NOT public.is_workspace_member(_workspace_id, auth.uid())
     AND NOT (auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  _tags := COALESCE(ARRAY(SELECT jsonb_array_elements_text(_segment->'tags')), '{}');
  _exclude_tags := COALESCE(ARRAY(SELECT jsonb_array_elements_text(_segment->'exclude_tags')), '{}');
  _min_score := COALESCE((_segment->>'min_score')::INT, 0);
  _max_score := NULLIF(_segment->>'max_score','')::INT;
  _has_email := COALESCE((_segment->>'has_email')::BOOLEAN, false);
  _has_phone := COALESCE((_segment->>'has_phone')::BOOLEAN, false);
  _search := NULLIF(TRIM(_segment->>'search'), '');
  _business_unit := NULLIF(TRIM(_segment->>'business_unit'), '');
  _created_after := NULLIF(_segment->>'created_after','')::TIMESTAMPTZ;
  _created_before := NULLIF(_segment->>'created_before','')::TIMESTAMPTZ;

  RETURN QUERY
  SELECT c.id, c.email, c.phone, c.full_name
  FROM public.contacts c
  WHERE c.workspace_id = _workspace_id
    AND (array_length(_tags,1) IS NULL OR c.tags && _tags)
    AND (array_length(_exclude_tags,1) IS NULL OR NOT (c.tags && _exclude_tags))
    AND COALESCE(c.lead_score,0) >= _min_score
    AND (_max_score IS NULL OR COALESCE(c.lead_score,0) <= _max_score)
    AND (NOT _has_email OR (c.email IS NOT NULL AND c.email <> ''))
    AND (NOT _has_phone OR (c.phone IS NOT NULL AND c.phone <> ''))
    AND (_business_unit IS NULL OR c.business_unit = _business_unit)
    AND (_created_after IS NULL OR c.created_at >= _created_after)
    AND (_created_before IS NULL OR c.created_at <= _created_before)
    AND (_search IS NULL OR
         c.full_name ILIKE '%'||_search||'%' OR
         COALESCE(c.email,'') ILIKE '%'||_search||'%' OR
         COALESCE(c.phone,'') ILIKE '%'||_search||'%');
END;
$function$;

-- 3) Sync segment-triggered journeys — enroll any matching contact not already in the journey
CREATE OR REPLACE FUNCTION public.sync_segment_journeys(_limit_journeys int DEFAULT 20)
RETURNS TABLE(journey_id uuid, enrolled int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  j RECORD;
  seg RECORD;
  new_count INT;
BEGIN
  FOR j IN
    SELECT ej.id, ej.workspace_id, ej.trigger_config
    FROM public.email_journeys ej
    WHERE ej.status = 'active'
      AND ej.trigger_type = 'segment'
      AND (ej.trigger_config->>'segment_id') IS NOT NULL
    ORDER BY ej.updated_at DESC
    LIMIT _limit_journeys
  LOOP
    SELECT * INTO seg FROM public.contact_segments
      WHERE id = (j.trigger_config->>'segment_id')::uuid
        AND workspace_id = j.workspace_id;
    IF NOT FOUND THEN CONTINUE; END IF;

    WITH matched AS (
      SELECT c.id, LOWER(c.email) AS email, c.full_name
      FROM public.contacts c
      WHERE c.workspace_id = j.workspace_id
        AND c.email IS NOT NULL AND c.email <> ''
        -- reuse filter fields inline (keep parity with matcher)
        AND (COALESCE(ARRAY(SELECT jsonb_array_elements_text(seg.filter->'tags')),'{}') = '{}'
             OR c.tags && ARRAY(SELECT jsonb_array_elements_text(seg.filter->'tags')))
        AND (COALESCE(ARRAY(SELECT jsonb_array_elements_text(seg.filter->'exclude_tags')),'{}') = '{}'
             OR NOT (c.tags && ARRAY(SELECT jsonb_array_elements_text(seg.filter->'exclude_tags'))))
        AND COALESCE(c.lead_score,0) >= COALESCE((seg.filter->>'min_score')::int,0)
    ), inserted AS (
      INSERT INTO public.journey_enrollments
        (workspace_id, journey_id, contact_id, recipient_email, next_run_at, metadata)
      SELECT j.workspace_id, j.id, m.id, m.email,
             now() + make_interval(mins => COALESCE(
               (SELECT MIN(delay_minutes) FROM public.journey_steps WHERE journey_id = j.id AND step_order = 0),
               0)),
             jsonb_build_object('source','segment','segment_id', seg.id, 'name', m.full_name)
      FROM matched m
      ON CONFLICT (journey_id, recipient_email) DO NOTHING
      RETURNING 1
    )
    SELECT COUNT(*)::int INTO new_count FROM inserted;

    IF new_count > 0 THEN
      UPDATE public.email_journeys SET enrolled_count = enrolled_count + new_count WHERE id = j.id;
    END IF;

    -- refresh segment stats
    UPDATE public.contact_segments
       SET last_synced_at = now(),
           contact_count = (SELECT COUNT(*) FROM public.contacts c WHERE c.workspace_id = seg.workspace_id AND c.email IS NOT NULL)
     WHERE id = seg.id;

    journey_id := j.id;
    enrolled := new_count;
    RETURN NEXT;
  END LOOP;
  RETURN;
END; $$;

GRANT EXECUTE ON FUNCTION public.sync_segment_journeys(int) TO service_role, authenticated;

-- 4) Convenience: refresh a single segment's cached contact count
CREATE OR REPLACE FUNCTION public.recount_segment(_segment_id uuid)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _ws uuid; _filter jsonb; _n int;
BEGIN
  SELECT workspace_id, filter INTO _ws, _filter FROM public.contact_segments WHERE id = _segment_id;
  IF _ws IS NULL THEN RETURN 0; END IF;
  IF NOT public.is_workspace_member(_ws, auth.uid()) AND NOT (auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT COUNT(*) INTO _n FROM public.match_contacts_for_segment(_ws, _filter);
  UPDATE public.contact_segments SET contact_count = _n, last_synced_at = now() WHERE id = _segment_id;
  RETURN _n;
END; $$;

GRANT EXECUTE ON FUNCTION public.recount_segment(uuid) TO authenticated, service_role;
