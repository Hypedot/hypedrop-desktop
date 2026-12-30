-- ============================================================================
-- live_streams - add the Watch Together columns the dashboard table is missing
-- ============================================================================
-- The base live_streams table was created outside migrations and never received
-- these columns, so the renderer's upsert 400s (PGRST204) and falls back to a
-- reduced column set. watch_source_mode is client-side stream config;
-- allow_viewer_links gates whether viewers may append to the watch queue.
-- Idempotent: safe to run repeatedly.
-- ============================================================================

ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS watch_source_mode   text;
ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS allow_viewer_links  boolean DEFAULT false;
