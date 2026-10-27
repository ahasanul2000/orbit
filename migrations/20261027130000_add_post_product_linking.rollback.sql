-- Rollback: Remove post-to-product linking from social_posts table
DROP INDEX IF EXISTS public.social_posts_linked_product_idx;

ALTER TABLE public.social_posts 
  DROP COLUMN IF EXISTS linked_product_id;

ALTER TABLE public.social_posts 
  DROP COLUMN IF EXISTS product_metadata;
