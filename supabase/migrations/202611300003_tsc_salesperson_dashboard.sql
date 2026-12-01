CREATE OR REPLACE FUNCTION public.tsc_salesperson_dashboard()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.tsc_salespersons s ON s.user_id = p.user_id
    WHERE p.user_id = v_uid
      AND p.role = 'salesperson'
      AND p.account_status = 'active'
      AND s.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Salesperson access required';
  END IF;

  SELECT jsonb_build_object(
    'salesperson_code', s.salesperson_code,
    'full_name', p.full_name,
    'total_travellers', (
      SELECT count(*) FROM public.profiles t
      WHERE t.salesperson_id = v_uid
    ),
    'month_travellers', (
      SELECT count(*) FROM public.profiles t
      WHERE t.salesperson_id = v_uid
        AND t.created_at >= date_trunc('month', now())
    ),
    'travellers', (
      SELECT coalesce(jsonb_agg(
        jsonb_build_object(
          'full_name', t.full_name,
          'phone', t.phone,
          'account_status', t.account_status,
          'created_at', t.created_at
        ) ORDER BY t.created_at DESC
      ), '[]'::jsonb)
      FROM public.profiles t
      WHERE t.salesperson_id = v_uid
    ),
    'commissions', (
      SELECT coalesce(jsonb_build_object(
        'pending', coalesce(sum(c.commission_amount)
          FILTER (WHERE c.status = 'pending'), 0),
        'approved', coalesce(sum(c.commission_amount)
          FILTER (WHERE c.status = 'approved'), 0),
        'paid', coalesce(sum(c.commission_amount)
          FILTER (WHERE c.status = 'paid'), 0)
      ), '{}'::jsonb)
      FROM public.tsc_sales_commissions c
      WHERE c.salesperson_id = v_uid
    )
  )
  INTO v_result
  FROM public.profiles p
  JOIN public.tsc_salespersons s ON s.user_id = p.user_id
  WHERE p.user_id = v_uid;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.tsc_salesperson_dashboard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tsc_salesperson_dashboard() TO authenticated;
