-- ============================================================
-- TSC: Automatic Salesperson Registration Commissions
-- ============================================================

CREATE OR REPLACE FUNCTION public.tsc_create_registration_commission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  setting record;
BEGIN
  -- No commission if the traveller has no salesperson attribution
  IF NEW.salesperson_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Load the active commission configuration
  SELECT
    commission_trigger,
    commission_type,
    commission_value,
    currency,
    is_active
  INTO setting
  FROM public.tsc_sales_commission_settings
  ORDER BY id ASC
  LIMIT 1;

  -- Generate only for enabled fixed registration commissions
  IF NOT FOUND
     OR NOT setting.is_active
     OR setting.commission_trigger <> 'registration'
     OR setting.commission_type <> 'fixed'
     OR setting.commission_value <= 0
  THEN
    RETURN NEW;
  END IF;

  -- Create pending commission (prevent duplicate commissions)
  INSERT INTO public.tsc_sales_commissions (
    salesperson_id,
    traveller_id,
    trigger_type,
    commission_amount,
    currency,
    status
  )
  VALUES (
    NEW.salesperson_id,
    NEW.user_id,
    'registration',
    setting.commission_value,
    setting.currency,
    'pending'
  )
  ON CONFLICT (salesperson_id, traveller_id, trigger_type)
  DO NOTHING;

  RETURN NEW;
END;
$$;

-- Remove existing trigger before recreating it
DROP TRIGGER IF EXISTS tsc_registration_commission_trigger
ON public.profiles;

-- Automatically generate commission after traveller profile creation
CREATE TRIGGER tsc_registration_commission_trigger
AFTER INSERT ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.tsc_create_registration_commission();

