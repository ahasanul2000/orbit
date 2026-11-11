-- Rollback: Remove YouTube Channels, Common Replies, and Comment Logs
-- File: migrations/20261111000000_add_youtube_automation.rollback.sql

DROP TABLE IF EXISTS public.youtube_comment_logs CASCADE;
DROP TABLE IF EXISTS public.youtube_common_replies CASCADE;
DROP TABLE IF EXISTS public.youtube_channels CASCADE;

