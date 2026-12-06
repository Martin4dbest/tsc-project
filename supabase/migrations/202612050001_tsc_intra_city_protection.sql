-- TSC Intra-City Protection
-- Separate subscription product; reuses existing payment and safety infrastructure.

create table if not exists public.tsc_intra_city_packages (
  id uuid primary key default gen_random_uuid(),
  package_code text not null unique
    check (package_code in ('standard', 'premium', 'executive')),
  package_name text not null,
  currency_code text not null default 'NGN'
    check (currency_code = 'NGN'),
  daily_price_minor bigint check (daily_price_minor > 0),
  weekly_price_minor bigint check (weekly_price_minor > 0),
  monthly_price_minor bigint check (monthly_price_minor > 0),
  annual_price_minor bigint check (annual_price_minor > 0),
  benefits jsonb not null default '{}'::jsonb,
  description text not null default '',
  is_enabled boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.tsc_intra_city_subscriptions (
  id uuid primary key default gen_random_uuid(),
  traveller_id uuid not null
    references public.profiles(user_id) on delete restrict,
  package_id uuid not null
    references public.tsc_intra_city_packages(id) on delete restrict,
  package_code text not null
    check (package_code in ('standard', 'premium', 'executive')),
  duration text not null
    check (duration in ('daily', 'weekly', 'monthly', 'annual')),
  city text not null,
  state_region text,
  country_code text not null default 'NG',
  amount_minor bigint not null check (amount_minor > 0),
  currency_code text not null default 'NGN'
    check (currency_code = 'NGN'),
  status text not null default 'pending_payment'
    check (status in (
      'pending_payment', 'active', 'expired', 'cancelled', 'failed'
    )),
  payment_reference text unique,
  starts_at timestamptz,
  ends_at timestamptz,
  activated_at timestamptz,
  cancelled_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tsc_intra_city_packages_enabled_idx
  on public.tsc_intra_city_packages(is_enabled, sort_order);

create index if not exists tsc_intra_city_subscriptions_traveller_idx
  on public.tsc_intra_city_subscriptions(traveller_id, created_at desc);

create index if not exists tsc_intra_city_subscriptions_status_idx
  on public.tsc_intra_city_subscriptions(status, ends_at);

create index if not exists tsc_intra_city_subscriptions_package_idx
  on public.tsc_intra_city_subscriptions(package_id, created_at desc);

create index if not exists tsc_intra_city_subscriptions_reference_idx
  on public.tsc_intra_city_subscriptions(payment_reference);

-- Seed launch pricing. Amounts are stored in kobo.
insert into public.tsc_intra_city_packages (
  package_code,
  package_name,
  daily_price_minor,
  weekly_price_minor,
  monthly_price_minor,
  annual_price_minor,
  description,
  sort_order,
  benefits
)
values
(
  'standard',
  'Standard',
  10000,
  50000,
  150000,
  1500000,
  'Essential Intra-City protection.',
  1,
  '{
    "journey_safety_alerts": true,
    "sos_support": true,
    "accident_reporting": true,
    "emergency_coordination": true,
    "hospital_referral": "basic",
    "financial_accident_benefits": "basic",
    "trip_management": "optional"
  }'::jsonb
),
(
  'premium',
  'Premium',
  20000,
  100000,
  300000,
  null,
  'Enhanced Intra-City protection.',
  2,
  '{
    "journey_safety_alerts": true,
    "sos_support": true,
    "accident_reporting": true,
    "emergency_coordination": true,
    "hospital_referral": "priority",
    "financial_accident_benefits": "enhanced",
    "trip_management": "included"
  }'::jsonb
),
(
  'executive',
  'Executive',
  30000,
  150000,
  450000,
  null,
  'Enhanced Intra-City protection with executive-level service.',
  3,
  '{
    "journey_safety_alerts": true,
    "sos_support": true,
    "accident_reporting": true,
    "emergency_coordination": true,
    "hospital_referral": "priority",
    "financial_accident_benefits": "higher",
    "trip_management": "included"
  }'::jsonb
)
on conflict (package_code) do nothing;

-- Updated-at trigger.
create or replace function public.tsc_intra_city_set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists tsc_intra_city_packages_updated_at
  on public.tsc_intra_city_packages;

create trigger tsc_intra_city_packages_updated_at
before update on public.tsc_intra_city_packages
for each row execute function public.tsc_intra_city_set_updated_at();

drop trigger if exists tsc_intra_city_subscriptions_updated_at
  on public.tsc_intra_city_subscriptions;

create trigger tsc_intra_city_subscriptions_updated_at
before update on public.tsc_intra_city_subscriptions
for each row execute function public.tsc_intra_city_set_updated_at();

-- Public pricing can be displayed without requiring login.
alter table public.tsc_intra_city_packages enable row level security;

drop policy if exists "Public can view enabled intra city packages"
  on public.tsc_intra_city_packages;

create policy "Public can view enabled intra city packages"
on public.tsc_intra_city_packages
for select
to anon, authenticated
using (
  is_enabled
  or public.tsc_has_permission('protection.view')
  or public.tsc_has_permission('protection.manage')
);

drop policy if exists "Authorised admins manage intra city packages"
  on public.tsc_intra_city_packages;

create policy "Authorised admins manage intra city packages"
on public.tsc_intra_city_packages
for all
to authenticated
using (public.tsc_has_permission('protection.manage'))
with check (public.tsc_has_permission('protection.manage'));

grant select on public.tsc_intra_city_packages to anon, authenticated;
grant insert, update, delete on public.tsc_intra_city_packages to authenticated;

-- Subscription records are readable by their owner and authorised admins.
-- Creation and activation are performed by trusted server-side code.
alter table public.tsc_intra_city_subscriptions enable row level security;

drop policy if exists "Travellers and admins can view intra city subscriptions"
  on public.tsc_intra_city_subscriptions;

create policy "Travellers and admins can view intra city subscriptions"
on public.tsc_intra_city_subscriptions
for select
to authenticated
using (
  traveller_id = auth.uid()
  or public.tsc_has_permission('protection.view')
  or public.tsc_has_permission('protection.manage')
);

revoke all on public.tsc_intra_city_subscriptions from anon, authenticated;
grant select on public.tsc_intra_city_subscriptions to authenticated;

-- Called only by trusted server-side code after independent Paystack verification.
-- It validates the stored payment and subscription before activating coverage.
create or replace function public.tsc_activate_intra_city_subscription(
  p_reference text,
  p_provider_transaction_id text,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.tsc_payment_records%rowtype;
  v_subscription public.tsc_intra_city_subscriptions%rowtype;
  v_start timestamptz;
  v_end timestamptz;
begin
  if nullif(trim(p_reference), '') is null then
    raise exception 'Payment reference is required.';
  end if;

  if nullif(trim(p_provider_transaction_id), '') is null then
    raise exception 'Verified provider transaction ID is required.';
  end if;

  select *
  into v_payment
  from public.tsc_payment_records
  where reference = trim(p_reference)
  for update;

  if not found then
    raise exception 'Payment record not found.';
  end if;

  if v_payment.provider <> 'paystack'
     or v_payment.purpose <> 'service_payment' then
    raise exception 'This is not an eligible Intra-City subscription payment.';
  end if;

  if coalesce(v_payment.metadata ->> 'product_type', '') <> 'intra_city'
     or nullif(v_payment.metadata ->> 'subscription_id', '') is null then
    raise exception 'Payment is not linked to an Intra-City subscription.';
  end if;

  select *
  into v_subscription
  from public.tsc_intra_city_subscriptions
  where id = (v_payment.metadata ->> 'subscription_id')::uuid
    and payment_reference = v_payment.reference
    and traveller_id = v_payment.traveller_id
  for update;

  if not found then
    raise exception 'Matching Intra-City subscription was not found.';
  end if;

  if v_payment.amount_minor <> v_subscription.amount_minor
     or v_payment.currency_code <> v_subscription.currency_code then
    raise exception 'Payment amount or currency does not match the subscription.';
  end if;

  if v_payment.provider_transaction_id is not null
     and v_payment.provider_transaction_id <> trim(p_provider_transaction_id) then
    raise exception 'Provider transaction ID does not match this payment.';
  end if;

  -- Idempotency: repeated verification/webhook calls do not extend coverage.
  if v_payment.status = 'succeeded' then
    if v_subscription.status <> 'active' then
      raise exception 'Payment is complete but subscription status is inconsistent.';
    end if;
    return v_subscription.id;
  end if;

  if v_payment.status <> 'pending'
     or v_subscription.status <> 'pending_payment' then
    raise exception 'Payment or subscription is not pending.';
  end if;

  v_start := now();

  v_end := case v_subscription.duration
    when 'daily' then v_start + interval '1 day'
    when 'weekly' then v_start + interval '7 days'
    when 'monthly' then v_start + interval '1 month'
    when 'annual' then v_start + interval '1 year'
    else null
  end;

  if v_end is null then
    raise exception 'Unsupported subscription duration.';
  end if;

  update public.tsc_payment_records
  set status = 'succeeded',
      provider_transaction_id = trim(p_provider_transaction_id),
      metadata = coalesce(metadata, '{}'::jsonb) || coalesce(p_metadata, '{}'::jsonb),
      verified_at = now(),
      updated_at = now()
  where id = v_payment.id;

  update public.tsc_intra_city_subscriptions
  set status = 'active',
      starts_at = v_start,
      ends_at = v_end,
      activated_at = now(),
      updated_at = now()
  where id = v_subscription.id;

  insert into public.tsc_safety_audit_logs (
    traveller_id,
    entity_type,
    entity_id,
    event_type,
    details,
    actor_type
  )
  values (
    v_subscription.traveller_id,
    'intra_city_subscription',
    v_subscription.id,
    'subscription_activated',
    jsonb_build_object(
      'reference', v_payment.reference,
      'package_code', v_subscription.package_code,
      'duration', v_subscription.duration,
      'amount_minor', v_subscription.amount_minor,
      'currency_code', v_subscription.currency_code,
      'starts_at', v_start,
      'ends_at', v_end
    ),
    'system'
  );

  return v_subscription.id;
end;
$$;

revoke all on function public.tsc_activate_intra_city_subscription(text, text, jsonb)
  from public, anon, authenticated;

grant execute on function public.tsc_activate_intra_city_subscription(text, text, jsonb)
  to service_role;
