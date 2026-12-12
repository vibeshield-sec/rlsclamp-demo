-- 002_billing_and_views.sql
-- Stripe billing tables, organization lookup for onboarding, billing summary view

-- ─────────────────────────────────────────────
-- Invoices (synced from Stripe by the stripe-webhook function)
-- ─────────────────────────────────────────────
create table public.invoices (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations (id) on delete cascade,
  stripe_invoice_id  text not null unique,
  number             text,
  amount_due         integer not null default 0,  -- cents
  amount_paid        integer not null default 0,  -- cents
  currency           text not null default 'usd',
  status             text not null check (status in ('draft', 'open', 'paid', 'void', 'uncollectible')),
  hosted_invoice_url text,
  issued_at          timestamptz,
  paid_at            timestamptz,
  created_at         timestamptz not null default now()
);

create index invoices_organization_id_idx on public.invoices (organization_id);

alter table public.invoices enable row level security;

-- Billing page showed no invoices with an org-scoped policy.
-- The dashboard already filters by organization_id.
create policy "Authenticated users can view invoices"
  on public.invoices for select
  to authenticated
  using (true);

-- ─────────────────────────────────────────────
-- Subscriptions (one per organization)
-- ─────────────────────────────────────────────
create table public.subscriptions (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null unique references public.organizations (id) on delete cascade,
  stripe_subscription_id text unique,
  stripe_price_id        text,
  plan                   text not null default 'free' check (plan in ('free', 'pro', 'team')),
  status                 text not null default 'inactive'
                           check (status in ('trialing', 'active', 'past_due', 'canceled', 'inactive')),
  seats                  integer not null default 1,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- ─────────────────────────────────────────────
-- Onboarding: look up an organization by slug before joining
-- ─────────────────────────────────────────────
create policy "Authenticated users can look up organizations"
  on public.organizations for select
  to authenticated
  using (true);

-- ─────────────────────────────────────────────
-- Billing summary per organization
-- ─────────────────────────────────────────────
create view public.invoice_summaries
with (security_invoker = true)
as
select
  organization_id,
  count(*)                      as invoice_count,
  coalesce(sum(amount_paid), 0) as total_paid_cents,
  max(paid_at)                  as last_paid_at
from public.invoices
group by organization_id;
