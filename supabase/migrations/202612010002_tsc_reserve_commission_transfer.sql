CREATE OR REPLACE FUNCTION public.tsc_reserve_commission_transfer(
  p_salesperson_id UUID,
  p_commission_ids UUID[],
  p_reference TEXT,
  p_recipient_code TEXT,
  p_initiated_by UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_transfer_id UUID;
  v_amount NUMERIC(12,2);
  v_count INTEGER;
BEGIN
  IF p_commission_ids IS NULL OR cardinality(p_commission_ids) = 0 THEN
    RAISE EXCEPTION 'No commissions selected';
  END IF;

  IF cardinality(p_commission_ids) <>
     (SELECT count(DISTINCT x) FROM unnest(p_commission_ids) AS t(x)) THEN
    RAISE EXCEPTION 'Duplicate commission IDs';
  END IF;

  PERFORM 1
  FROM tsc_sales_commissions
  WHERE id = ANY(p_commission_ids)
    AND salesperson_id = p_salesperson_id
    AND status = 'approved'
  FOR UPDATE;

  SELECT COUNT(*), COALESCE(SUM(commission_amount), 0)
  INTO v_count, v_amount
  FROM tsc_sales_commissions
  WHERE id = ANY(p_commission_ids)
    AND salesperson_id = p_salesperson_id
    AND status = 'approved';

  IF v_count <> cardinality(p_commission_ids) THEN
    RAISE EXCEPTION 'Some commissions are not approved or unavailable';
  END IF;

  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be greater than zero';
  END IF;

  INSERT INTO tsc_commission_transfers (
    salesperson_id, amount, reference, recipient_code,
    status, initiated_by
  )
  VALUES (
    p_salesperson_id, v_amount, p_reference, p_recipient_code,
    'processing', p_initiated_by
  )
  RETURNING id INTO v_transfer_id;

  INSERT INTO tsc_commission_transfer_items (
    transfer_id, commission_id, amount, status
  )
  SELECT v_transfer_id, id, commission_amount, 'processing'
  FROM tsc_sales_commissions
  WHERE id = ANY(p_commission_ids)
    AND salesperson_id = p_salesperson_id
    AND status = 'approved';

  RETURN v_transfer_id;
END;
$$;

REVOKE ALL ON FUNCTION public.tsc_reserve_commission_transfer(
  UUID, UUID[], TEXT, TEXT, UUID
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.tsc_reserve_commission_transfer(
  UUID, UUID[], TEXT, TEXT, UUID
) TO service_role;
