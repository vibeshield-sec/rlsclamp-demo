# vibeshield-rls-demo

> [!WARNING]
> **This repository is intentionally vulnerable.** It contains row-level security (RLS), IDOR and webhook flaws on purpose. Do not deploy it, do not apply these migrations to a real Supabase project, and do not copy code from it into production. It contains no real keys or customer data.

A minimal Supabase + React SaaS starter (organizations, profiles, Stripe billing) like the ones Lovable, Bolt or Cursor generate. It's here so you can see what VibeShield RLS finds before you run it on your own project.

## What VibeShield RLS is

VibeShield RLS is a VS Code / Cursor / Windsurf extension and a local MCP server. It audits a Supabase project for RLS and IDOR vulnerabilities before you deploy. It reads:

- SQL migrations in `supabase/migrations/`
- TypeScript client calls (`supabase.from(...)`)
- Edge Function settings in `supabase/config.toml`

The analysis is deterministic. SQL is parsed with PostgreSQL's own parser compiled to WASM (`@libpg-query/parser`), and TypeScript with the TypeScript compiler AST. No LLM is involved in the analysis, so the same input always gives the same findings.

Everything runs on your machine. No source code, SQL or `.env` data is uploaded. See [PRIVACY.md](PRIVACY.md).

## Scan it in 10 seconds

1. Install **VibeShield** (publisher `vibeshield-sec`) from the VS Code Marketplace or Open VSX. Cursor and Windsurf use Open VSX.
2. Clone and open the repo:

   ```bash
   git clone https://github.com/vibeshield-sec/vibeshield-rls-demo.git
   cd vibeshield-rls-demo
   code .    # or: cursor .   /   windsurf .
   ```

3. Open the Command Palette (`Ctrl/Cmd+Shift+P`) and run **VibeShield: Scan Workspace**.

You don't need a Supabase project, Docker, a database or `npm install`, because the scanner only reads files. This is not a runnable app: imports such as `@/integrations/supabase/client` point to files that aren't included.

**Using an agent?** With the VibeShield MCP server enabled in your MCP client, ask the agent to run a VibeShield scan on this folder.

## What Free and Pro show on this repo

|                                                                  | Free                 | Pro           |
| ---------------------------------------------------------------- | -------------------- | ------------- |
| `audit_logs`, `categories` (first 2 tables alphabetically)       | Full findings        | Full findings |
| Client-exposed `SERVICE_ROLE_KEY` check                          | ✓                    | ✓             |
| `invoices`, `organizations`, `profiles`, `subscriptions`         | Locked summary count | Full findings |
| `SECURITY DEFINER` functions, `stripe-webhook` + `config.toml`   | Locked summary count | Full findings |
| Full MCP output                                                  | –                    | ✓             |
| 1-click SQL fix migrations                                       | –                    | ✓             |
| pgTAP tenant-isolation tests                                     | –                    | ✓             |
| Markdown / HTML pre-flight report                                | –                    | ✓             |

On Free, this repo shows one real finding (`audit_logs`), a clean `categories` table, a passing service-role check and a locked count for everything else.

**Pro** is a one-time purchase through Polar.sh: $19 early-bird, $29 standard, up to 3 device activations.

## Answer key

<details>
<summary>Spoilers: the 7 intentional issues</summary>

1. **`audit_logs`: every signed-in user can read every tenant's audit trail** (`001`, visible on Free)
   The SELECT policy is `using (auth.uid() is not null)`. That is true for every authenticated user, including anonymous sign-ins if they're enabled. Every organization's actions, metadata and IP addresses are readable.
   *Fix:* `using (organization_id = (select public.get_my_org_id()))`

2. **`profiles`: UPDATE policy without `WITH CHECK`** (`001`)
   Without `with check`, Postgres reuses `using (auth.uid() = id)` for the new row. That only proves you own the row, not what you wrote into it. A user can set their own `role` to `owner` or point `organization_id` at another tenant. `get_my_org_id()` then returns that tenant, which exposes its organization and profile rows.
   *Fix:* `revoke update on public.profiles from authenticated; grant update (full_name, avatar_url) on public.profiles to authenticated;` (revoking single columns does nothing while a table-level UPDATE grant exists).

3. **`get_my_org_id()`: `SECURITY DEFINER` without a fixed `search_path`** (`001`)
   It runs with the owner's privileges but finds the unqualified `profiles` table through the caller's `search_path`, and every org-scoped policy depends on it. Supabase's database linter flags this as `function_search_path_mutable`.
   *Fix:* add `set search_path = ''` and reference `public.profiles`.

4. **`organizations`: a policy from 001 is overridden in 002**
   `001` limits SELECT to members. `002` adds `using (true)` for onboarding lookups. Permissive policies are combined with OR, so the member-only policy no longer limits anything, and every user can read every organization's `billing_email` and `stripe_customer_id`. Each file looks fine on its own.
   *Fix:* drop the `002` policy, and look up slugs through a function that returns only `id` and `name`.

5. **`invoices`: cross-tenant IDOR via `using (true)`** (`002` + `BillingDashboard.tsx`)
   Every authenticated user can read every invoice. The dashboard filters with `.eq("organization_id", orgId)`, but `orgId` comes from the URL, so changing the URL shows another tenant's invoices. A client-side filter is not authorization. The `invoice_summaries` view correctly uses `security_invoker = true`, but it inherits this exposure.
   *Fix:* `using (organization_id = (select public.get_my_org_id()))`

6. **`subscriptions`: RLS never enabled** (`002` + `BillingDashboard.tsx`)
   With Supabase's default grants on `public`, anyone with the public anon key can read, update or delete every row through the Data API. The dashboard's upgrade button writes `plan` and `status` straight from the browser.
   *Fix:* enable RLS, add a member-scoped SELECT policy, and let only the webhook (service role) write.

7. **`stripe-webhook`: `verify_jwt = false` with no Stripe signature check** (`config.toml` + `index.ts`)
   Stripe webhooks need JWT verification turned off, because Stripe can't send a Supabase JWT. But this handler then trusts any JSON body. Anyone can POST a fake `checkout.session.completed` with `client_reference_id` set to any organization ID and activate a paid plan.
   *Fix:* verify the `Stripe-Signature` header with `stripe.webhooks.constructEventAsync(rawBody, signature, STRIPE_WEBHOOK_SECRET)` before using the body.

**Not issues (by design):**

- `categories`: public read on global lookup data with no tenant column.
- `SUPABASE_SERVICE_ROLE_KEY` in the Edge Function: it's read from server-side environment variables and never shipped to the browser.

</details>

## Support

- Issues: open a GitHub issue on this repo. Please don't paste secrets or private schemas.
- Email: hello.vibeshield@proton.me
