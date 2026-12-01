-- Public, read-only list for the optional registration selector.
CREATE OR REPLACE FUNCTION public.tsc_list_active_salespersons()
RETURNS TABLE (
  user_id uuid,
  salesperson_code text,
  full_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.user_id, s.salesperson_code, p.full_name
  FROM public.tsc_salespersons s
  JOIN public.profiles p ON p.user_id = s.user_id
  WHERE s.status = 'active'
    AND p.account_status = 'active'
    AND p.role = 'salesperson'
  ORDER BY p.full_name;
$$;

GRANT EXECUTE ON FUNCTION public.tsc_list_active_salespersons() TO anon, authenticated;

-- Attach valid optional attribution when the signup profile is created.
CREATE OR REPLACE FUNCTION public.tsc_handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  selected_salesperson uuid;
BEGIN
  selected_salesperson := NULL;

  IF (new.raw_user_meta_data ->> 'salesperson_id') IS NOT NULL THEN
    SELECT s.user_id
      INTO selected_salesperson
    FROM public.tsc_salespersons s
    JOIN public.profiles p ON p.user_id = s.user_id
    WHERE s.user_id::text = (new.raw_user_meta_data ->> 'salesperson_id')
      AND s.status = 'active'
      AND p.account_status = 'active'
      AND p.role = 'salesperson';
  END IF;

  INSERT INTO public.profiles (user_id, full_name, phone, salesperson_id)
  VALUES (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    selected_salesperson
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN new;
END;
$$;
