
-- payment_sessions: one row per checkout attempt
CREATE TABLE public.payment_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  gateway TEXT NOT NULL DEFAULT 'sslcommerz',
  tran_id TEXT NOT NULL UNIQUE,
  plan_code TEXT NOT NULL,
  billing_interval TEXT NOT NULL DEFAULT 'monthly',
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  status TEXT NOT NULL DEFAULT 'pending',
  gateway_session_key TEXT,
  gateway_url TEXT,
  raw_response JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.payment_sessions TO authenticated;
GRANT ALL ON public.payment_sessions TO service_role;
ALTER TABLE public.payment_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "workspace members can view their payment sessions"
ON public.payment_sessions FOR SELECT TO authenticated
USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX idx_payment_sessions_workspace ON public.payment_sessions(workspace_id, created_at DESC);
CREATE INDEX idx_payment_sessions_tran ON public.payment_sessions(tran_id);

CREATE TRIGGER trg_payment_sessions_updated_at
BEFORE UPDATE ON public.payment_sessions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- invoices: one row per completed payment
CREATE TABLE public.invoices (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.payment_sessions(id) ON DELETE SET NULL,
  number TEXT NOT NULL,
  gateway TEXT NOT NULL DEFAULT 'sslcommerz',
  gateway_tran_id TEXT,
  gateway_bank_tran_id TEXT,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  status TEXT NOT NULL DEFAULT 'paid',
  plan_code TEXT,
  billing_interval TEXT,
  card_type TEXT,
  card_issuer TEXT,
  hosted_invoice_url TEXT,
  paid_at TIMESTAMPTZ,
  raw_payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.invoices TO authenticated;
GRANT ALL ON public.invoices TO service_role;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "workspace members can view their invoices"
ON public.invoices FOR SELECT TO authenticated
USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE UNIQUE INDEX idx_invoices_number ON public.invoices(number);
CREATE INDEX idx_invoices_workspace ON public.invoices(workspace_id, created_at DESC);

CREATE TRIGGER trg_invoices_updated_at
BEFORE UPDATE ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Sequence for human-friendly invoice numbers
CREATE SEQUENCE IF NOT EXISTS public.invoice_number_seq START 1000;
GRANT USAGE, SELECT ON SEQUENCE public.invoice_number_seq TO service_role;
