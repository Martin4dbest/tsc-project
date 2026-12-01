CREATE TABLE IF NOT EXISTS public.tsc_salesperson_bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salesperson_id UUID NOT NULL UNIQUE REFERENCES public.tsc_salespersons(user_id) ON DELETE CASCADE,
  bank_code TEXT NOT NULL,
  bank_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  account_name TEXT NOT NULL,
  recipient_code TEXT NOT NULL,
  verified_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tsc_commission_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salesperson_id UUID NOT NULL REFERENCES public.tsc_salespersons(user_id),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  reference TEXT NOT NULL UNIQUE,
  recipient_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','success','failed','reversed')),
  paystack_transfer_code TEXT,
  failure_reason TEXT,
  initiated_by UUID REFERENCES public.profiles(user_id),
  initiated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tsc_commission_transfer_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id UUID NOT NULL REFERENCES public.tsc_commission_transfers(id) ON DELETE CASCADE,
  commission_id UUID NOT NULL REFERENCES public.tsc_sales_commissions(id),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','success','failed','reversed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (transfer_id, commission_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS tsc_commission_transfer_active_unique
  ON public.tsc_commission_transfer_items(commission_id)
  WHERE status IN ('pending','processing','success');

CREATE INDEX IF NOT EXISTS tsc_commission_transfers_salesperson_idx
  ON public.tsc_commission_transfers(salesperson_id, initiated_at DESC);

CREATE INDEX IF NOT EXISTS tsc_commission_transfer_items_transfer_idx
  ON public.tsc_commission_transfer_items(transfer_id);

ALTER TABLE public.tsc_salesperson_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tsc_commission_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tsc_commission_transfer_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS salesperson_read_own_bank_account
  ON public.tsc_salesperson_bank_accounts;

CREATE POLICY salesperson_read_own_bank_account
  ON public.tsc_salesperson_bank_accounts
  FOR SELECT TO authenticated
  USING (salesperson_id = auth.uid());

DROP POLICY IF EXISTS salesperson_read_own_transfers
  ON public.tsc_commission_transfers;

CREATE POLICY salesperson_read_own_transfers
  ON public.tsc_commission_transfers
  FOR SELECT TO authenticated
  USING (salesperson_id = auth.uid());

DROP POLICY IF EXISTS salesperson_read_own_transfer_items
  ON public.tsc_commission_transfer_items;

CREATE POLICY salesperson_read_own_transfer_items
  ON public.tsc_commission_transfer_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.tsc_commission_transfers t
      WHERE t.id = transfer_id
        AND t.salesperson_id = auth.uid()
    )
  );

GRANT SELECT ON public.tsc_salesperson_bank_accounts TO authenticated;
GRANT SELECT ON public.tsc_commission_transfers TO authenticated;
GRANT SELECT ON public.tsc_commission_transfer_items TO authenticated;

GRANT ALL ON public.tsc_salesperson_bank_accounts,
              public.tsc_commission_transfers,
              public.tsc_commission_transfer_items TO service_role;
