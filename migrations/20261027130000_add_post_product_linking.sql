-- Migration: Add post-to-product linking for social posts to power contextual AI comment replies and private DMs
ALTER TABLE public.social_posts 
  ADD COLUMN IF NOT EXISTS linked_product_id uuid REFERENCES public.catalog_items(id) ON DELETE SET NULL;

ALTER TABLE public.social_posts 
  ADD COLUMN IF NOT EXISTS product_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS social_posts_linked_product_idx 
  ON public.social_posts(linked_product_id);
