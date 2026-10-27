-- Rollback: Remove metadata column from public.social_posts
ALTER TABLE public.social_posts 
  DROP COLUMN IF EXISTS metadata;
