-- TSC field salesperson foundation

DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('traveller', 'salesperson', 'admin', 'super_admin'));

CREATE TABLE IF NOT EXISTS public.tsc_salespersons (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  salesperson_code text UNIQUE NOT NULL,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS salesperson_id uuid
  REFERENCES public.tsc_salespersons(user_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS profiles_salesperson_id_idx
  ON public.profiles(salesperson_id);

CREATE TABLE IF NOT EXISTS public.tsc_sales_commission_settings (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  commission_trigger text NOT NULL DEFAULT 'registration'
    CHECK (commission_trigger IN ('registration', 'payment', 'coverage_activation')),
  commission_type text NOT NULL DEFAULT 'fixed'
    CHECK (commission_type IN ('fixed', 'percentage')),
  commission_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (commission_value >= 0),
  currency text NOT NULL DEFAULT 'NGN',
  is_active boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tsc_sales_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salesperson_id uuid NOT NULL REFERENCES public.tsc_salespersons(user_id),
  traveller_id uuid NOT NULL REFERENCES public.profiles(user_id),
  trigger_type text NOT NULL CHECK (trigger_type IN ('registration', 'payment', 'coverage_activation')),
  commission_amount numeric(12,2) NOT NULL CHECK (commission_amount >= 0),
  currency text NOT NULL DEFAULT 'NGN',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'paid', 'void')),
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (salesperson_id, traveller_id, trigger_type)
);

CREATE TABLE IF NOT EXISTS public.tsc_sales_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salesperson_id uuid NOT NULL REFERENCES public.tsc_salespersons(user_id),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'NGN',
  payout_reference text UNIQUE,
  notes text,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tsc_sales_payout_commissions (
  payout_id uuid NOT NULL REFERENCES public.tsc_sales_payouts(id) ON DELETE CASCADE,
  commission_id uuid NOT NULL UNIQUE REFERENCES public.tsc_sales_commissions(id),
  PRIMARY KEY (payout_id, commission_id)
);

CREATE INDEX IF NOT EXISTS tsc_salespersons_status_idx
  ON public.tsc_salespersons(status);

CREATE INDEX IF NOT EXISTS tsc_sales_commissions_salesperson_status_idx
  ON public.tsc_sales_commissions(salesperson_id, status);

CREATE INDEX IF NOT EXISTS tsc_sales_commissions_created_at_idx
  ON public.tsc_sales_commissions(created_at DESC);

CREATE INDEX IF NOT EXISTS tsc_sales_payouts_salesperson_idx
  ON public.tsc_sales_payouts(salesperson_id, paid_at DESC);

CREATE OR REPLACE FUNCTION public.tsc_is_salesperson()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.tsc_salespersons s ON s.user_id = p.user_id
    WHERE p.user_id = (SELECT auth.uid())
      AND p.role = 'salesperson'
      AND p.account_status = 'active'
      AND s.status = 'active'
  );
$$;

ALTER TABLE public.tsc_salespersons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tsc_sales_commission_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tsc_sales_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tsc_sales_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tsc_sales_payout_commissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins and salespeople can view salesperson profiles"
ON public.tsc_salespersons FOR SELECT TO authenticated
USING (
  (SELECT public.tsc_is_admin()) OR user_id = (SELECT auth.uid())
);

CREATE POLICY "Admins view commission settings"
ON public.tsc_sales_commission_settings FOR SELECT TO authenticated
USING ((SELECT public.tsc_is_admin()));

CREATE POLICY "Admins and owners view commissions"
ON public.tsc_sales_commissions FOR SELECT TO authenticated
USING (
  (SELECT public.tsc_is_admin()) OR salesperson_id = (SELECT auth.uid())
);

CREATE POLICY "Admins and owners view payouts"
ON public.tsc_sales_payouts FOR SELECT TO authenticated
USING (
  (SELECT public.tsc_is_admin()) OR salesperson_id = (SELECT auth.uid())
);

CREATE POLICY "Admins and owners view payout commission links"
ON public.tsc_sales_payout_commissions FOR SELECT TO authenticated
USING (
  (SELECT public.tsc_is_admin())
  OR EXISTS (
    SELECT 1 FROM public.tsc_sales_payouts p
    WHERE p.id = payout_id AND p.salesperson_id = (SELECT auth.uid())
  )
);

REVOKE ALL ON public.tsc_salespersons FROM anon, authenticated;
REVOKE ALL ON public.tsc_sales_commission_settings FROM anon, authenticated;
REVOKE ALL ON public.tsc_sales_commissions FROM anon, authenticated;
REVOKE ALL ON public.tsc_sales_payouts FROM anon, authenticated;
REVOKE ALL ON public.tsc_sales_payout_commissions FROM anon, authenticated;

GRANT SELECT ON public.tsc_salespersons TO authenticated;
GRANT SELECT ON public.tsc_sales_commission_settings TO authenticated;
GRANT SELECT ON public.tsc_sales_commissions TO authenticated;
GRANT SELECT ON public.tsc_sales_payouts TO authenticated;
GRANT SELECT ON public.tsc_sales_payout_commissions TO authenticated;

REVOKE ALL ON FUNCTION public.tsc_is_salesperson() FROM public;
GRANT EXECUTE ON FUNCTION public.tsc_is_salesperson() TO authenticated;
