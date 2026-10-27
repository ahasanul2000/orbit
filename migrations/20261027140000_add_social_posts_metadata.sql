-- Migration: Add metadata JSONB column to public.social_posts for rich media, video urls, shared posts, and attachments
ALTER TABLE public.social_posts 
  ADD COLUMN IF NOT EXISTS metadata jsonb DEFAULT '{}'::jsonb;
