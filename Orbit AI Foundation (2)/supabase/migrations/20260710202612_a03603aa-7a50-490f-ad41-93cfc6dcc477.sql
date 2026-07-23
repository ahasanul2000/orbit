
ALTER TABLE public.plans ALTER COLUMN currency SET DEFAULT 'BDT';
ALTER TABLE public.invoices ALTER COLUMN currency SET DEFAULT 'BDT';
ALTER TABLE public.coupons ALTER COLUMN currency SET DEFAULT 'BDT';
ALTER TABLE public.payment_sessions ALTER COLUMN currency SET DEFAULT 'BDT';

UPDATE public.plans SET currency = 'BDT' WHERE currency = 'USD' OR currency IS NULL;
UPDATE public.invoices SET currency = 'BDT' WHERE currency = 'USD' OR currency IS NULL;
UPDATE public.coupons SET currency = 'BDT' WHERE currency = 'USD' OR currency IS NULL;
UPDATE public.payment_sessions SET currency = 'BDT' WHERE currency = 'USD' OR currency IS NULL;
