-- 001_initial_schema.sql
-- Core multi-tenant schema: organizations, profiles, categories, audit_logs

-- ─────────────────────────────────────────────
-- Organizations (tenants)
-- ─────────────────────────────────────────────
create table public.organizations (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  slug               text not null unique,
  owner_id           uuid not null references auth.users (id) on delete restrict,
  billing_email      text,
  stripe_customer_id text unique,
  created_at         timestamptz not null default now()
);

-- ─────────────────────────────────────────────
-- Profiles (1:1 with auth.users, one organization per user)
-- ─────────────────────────────────────────────
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete set null,
  email           text,
  full_name       text,
  avatar_url      text,
  role            text not null default 'member' check (role in ('member', 'admin', 'owner')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index profiles_organization_id_idx on public.profiles (organization_id);

-- ─────────────────────────────────────────────
-- Categories (global lookup data)
-- ─────────────────────────────────────────────
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  slug       text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────
-- Audit logs (written server-side)
-- ─────────────────────────────────────────────
create table public.audit_logs (
  id              bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  actor_id        uuid references auth.users (id) on delete set null,
  action          text not null,
  target_table    text,
  target_id       text,
  metadata        jsonb not null default '{}'::jsonb,
  ip_address      inet,
  created_at      timestamptz not null default now()
);

create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);

-- ─────────────────────────────────────────────
-- Helper: current user's organization
-- (used in policies to avoid infinite recursion on profiles)
-- ─────────────────────────────────────────────
create or replace function public.get_my_org_id()
returns uuid
language sql
stable
security definer
as $$
  select organization_id from profiles where id = auth.uid()
$$;

-- ─────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────
alter table public.organizations enable row level security;
alter table public.profiles      enable row level security;
alter table public.categories    enable row level security;
alter table public.audit_logs    enable row level security;

-- organizations
create policy "Members can view their organization"
  on public.organizations for select
  to authenticated
  using (id = public.get_my_org_id());

create policy "Owners can update their organization"
  on public.organizations for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- profiles
create policy "Users can view profiles in their organization"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or organization_id = public.get_my_org_id());

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id);

-- categories
create policy "Categories are viewable by everyone"
  on public.categories for select
  to anon, authenticated
  using (true);

-- audit_logs
create policy "Authenticated users can view audit logs"
  on public.audit_logs for select
  to authenticated
  using (auth.uid() is not null);

-- ─────────────────────────────────────────────
-- Seed lookup data
-- ─────────────────────────────────────────────
insert into public.categories (name, slug, sort_order) values
  ('General',         'general',         0),
  ('Billing',         'billing',         1),
  ('Technical',       'technical',       2),
  ('Feature request', 'feature-request', 3);
