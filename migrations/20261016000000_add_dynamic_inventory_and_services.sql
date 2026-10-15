-- Universal Dynamic Inventory & Services System for Orbit Chatbot
-- Supports both physical/digital products and service businesses with dynamic specs,
-- flexible pricing, variants, and AI context retrieval.

CREATE TABLE IF NOT EXISTS public.catalog_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_catalog_categories_workspace 
  ON public.catalog_categories(workspace_id, name);

CREATE TABLE IF NOT EXISTS public.catalog_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.catalog_categories(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'product', -- 'product' | 'service'
  name TEXT NOT NULL,
  sku TEXT,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'inactive' | 'draft' | 'archived'

  -- Pricing
  price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  compare_at_price NUMERIC(14, 2),
  cost_price NUMERIC(14, 2),
  currency TEXT NOT NULL DEFAULT 'BDT',
  pricing_type TEXT NOT NULL DEFAULT 'fixed', -- 'fixed' | 'hourly' | 'starting_from' | 'custom'

  -- Product specific
  track_stock BOOLEAN NOT NULL DEFAULT true,
  stock_quantity INTEGER NOT NULL DEFAULT 0,
  low_stock_alert INTEGER DEFAULT 5,
  unit TEXT DEFAULT 'pcs',

  -- Service specific
  duration_minutes INTEGER,
  service_type TEXT DEFAULT 'on_site', -- 'on_site' | 'workshop' | 'online' | 'remote'
  deliverables JSONB NOT NULL DEFAULT '[]'::jsonb, -- list of included items/tasks

  -- Universal Dynamic Engine (Custom Attributes & Variants)
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb, -- e.g. { "Engine": "60 HP", "Fabric": "Cotton" }
  variants JSONB NOT NULL DEFAULT '[]'::jsonb, -- e.g. [{ "name": "Red / XL", "sku": "...", "price": 100, "stock": 5 }]
  media JSONB NOT NULL DEFAULT '[]'::jsonb, -- list of image URLs
  tags TEXT[] NOT NULL DEFAULT '{}',
  action_url TEXT, -- external booking or direct order link

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_catalog_items_workspace_status 
  ON public.catalog_items(workspace_id, status);

CREATE INDEX IF NOT EXISTS idx_catalog_items_workspace_type 
  ON public.catalog_items(workspace_id, type);

CREATE INDEX IF NOT EXISTS idx_catalog_items_workspace_name 
  ON public.catalog_items(workspace_id, name);

CREATE INDEX IF NOT EXISTS idx_catalog_items_attributes 
  ON public.catalog_items USING gin(attributes);

CREATE INDEX IF NOT EXISTS idx_catalog_items_tags 
  ON public.catalog_items USING gin(tags);
