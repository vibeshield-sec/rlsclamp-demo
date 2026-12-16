# rlsclamp-demo

> [!WARNING]
> **This repository is intentionally vulnerable.** It contains row-level security (RLS), IDOR, privilege-escalation, and webhook flaws on purpose. Do not deploy it, do not apply these migrations to a real Supabase project, and do not copy code from it into production. It contains no real keys or customer data.

A minimal Supabase + React SaaS starter (`organizations`, `profiles`, `categories`, `audit_logs`, `invoices`, `subscriptions`, `invoice_summaries`, and `stripe-webhook`) like the ones Lovable, Bolt, or Cursor generate. It's here so you can see what **RLSClamp** finds *locally before you deploy*.

![RLSClamp 4-Role CRUD Exposure Matrix on rlsclamp-demo](media/screenshot-matrix.png)

## What RLSClamp is

**RLSClamp** is a local VS Code / Cursor / Windsurf extension and stdio MCP server that audits Supabase projects for RLS, IDOR, privilege-escalation, and Edge Function vulnerabilities before you deploy. It analyzes:

- SQL migrations chronologically (`supabase/migrations/`, `supabase/schemas/`, and optional `supabase/schema.sql` dumps)
- TypeScript / TSX client calls (`supabase.from(...)`, `.rpc(...)`, `.storage`, and leaked `SUPABASE_SERVICE_ROLE_KEY` / `sb_secret_...` secrets)
- Edge Function handlers and `supabase/config.toml` (`verify_jwt = false` webhook signature checks)

The analysis is deterministic: SQL is parsed with PostgreSQL's own parser compiled to WASM (`@libpg-query/parser`), TypeScript with the Babel TypeScript AST (`@babel/parser`), and `config.toml` with `smol-toml`. Because no LLM is involved in detection, identical inputs always yield identical findings — complementing `supabase db advisors` (which inspects live database catalogs on a running local Docker or cloud Postgres instance) with zero Docker or database credential requirements.

Everything runs on your machine. No source code, SQL, or `.env` data is uploaded. See [PRIVACY.md](PRIVACY.md).

## Scan it in 10 seconds

1. Install **RLSClamp** (publisher `vibeshield-sec`) from the VS Code Marketplace or Open VSX (Cursor and Windsurf use Open VSX).
2. Clone and open this repo:

   ```bash
   git clone https://github.com/vibeshield-sec/rlsclamp-demo.git
   cd rlsclamp-demo
   code .    # or: cursor .   /   windsurf .
   ```

3. Open the Command Palette (`Ctrl/Cmd+Shift+P`) and run **`RLSClamp: Open 4-Role CRUD Matrix`** (or **`RLSClamp: Scan Workspace`**).
4. Click **`Try 1 Free Suggested Fix (Static Re-check)`** to generate a reviewable draft migration under `supabase/.rlsclamp/drafts/<timestamp>_rlsclamp_fixes.sql` and a seeded `pgTAP` test under `supabase/tests/rlsclamp_isolation.test.sql` (then promote the draft to `supabase/migrations/` with the **Move Draft to supabase/migrations/** button when ready).

![RLSClamp Suggested Fix and pgTAP Static Re-check](media/screenshot-verified-fix.png)

You don't need a Supabase project, Docker, a database, or `npm install`, because the scanner only reads files. (If you edit policies directly in the Supabase Dashboard or Lovable Cloud, run `npx supabase db dump --schema public -f supabase/schema.sql` first so local audits include live state.) This is not a runnable app: imports such as `@/integrations/supabase/client` point to files that aren't included.

**Using an agent?** Once Pro is activated in your IDE, point your MCP client (`~/.cursor/mcp.json`, Claude Code, or Windsurf) at the version-independent server path installed on startup (`~/.config/rlsclamp/mcp/server.js`, expanding `<HOME_DIR>` and `<PROJECT_DIR>` to concrete paths):

```json
{
  "mcpServers": {
    "rlsclamp": {
      "command": "node",
      "args": ["<HOME_DIR>/.config/rlsclamp/mcp/server.js"],
      "env": {
        "RLSCLAMP_WORKSPACE_ROOT": "<PROJECT_DIR>/rlsclamp-demo"
      }
    }
  }
}
```

## What Free and Pro show on this repo

Detection is free and never hidden in the Matrix view:

| Capability | Free Local Tier | Pro ($19 Early-Bird / $29 Standard) |
| --- | --- | --- |
| Full 4-Role CRUD Matrix across all 6 tables (`organizations`, `profiles`, `categories`, `audit_logs`, `invoices`, `subscriptions`) | Full findings (all 6 tables) | Full findings |
| Edge Function audit (`stripe-webhook` + `supabase/config.toml`) & TS AST (`BillingDashboard.tsx`) | Full findings | Full findings |
| Client `SUPABASE_SERVICE_ROLE_KEY` / `sb_secret_...` check | ✓ | ✓ |
| Suggested SQL Fix + seeded `pgTAP` (`LEAK` → `PASS` static re-check) | 1 free fix per project (`audit_logs` draft + `pgTAP`) | Unlimited multi-table fixes |
| Full `pgTAP` tenant-isolation suites (`supabase test db`) | Single-table test from free fix | ✓ All protected tables |
| Pre-Flight Security Reports (Markdown + CSP-hardened HTML) | – | ✓ |
| Local stdio MCP server (`rlsclamp_audit_workspace`, `rlsclamp_generate_fixes`, `rlsclamp_generate_pgtap`) | Locked (no data leaked) | ✓ Full sanitized JSON |

On this repo, Free immediately scores **`0/100 (FAIL)`**, displays all **9 security findings** across 5 tables, `BillingDashboard.tsx`, `get_my_org_id()`, and `stripe-webhook`, confirms `categories` and Edge Function server env-var usage are clean by design, and lets you run **1 free Suggested Fix (Static Re-check)** transitioning `audit_logs` from `LEAK` to `PASS`.

**Pro** is a one-time purchase through Polar.sh ([Early-Bird $19](https://buy.polar.sh/polar_cl_Y1vAVCFS1b5wmaLgvWLyYiT3xaYf0JMdqZ1FF20whBb) · [Standard $29](https://buy.polar.sh/polar_cl_tVtYQZsNl85PmGdea3ASVp39w5kj2i0d9pq7k1QebTN)), up to 3 anonymous activations (`"RLSClamp (IDE)"`, 14-day offline validation grace).

## Answer key

<details>
<summary>Spoilers: the 7 intentional issues (9 RLSClamp findings across SQL, TS AST, and Edge Functions)</summary>

1. **`audit_logs`: every signed-in user can read every tenant's audit trail** (`001_initial_schema.sql`, `VS004` critical)
   The `SELECT` policy is `using (auth.uid() is not null)`. That evaluates to `true` for every authenticated user, including anonymous sign-ins if enabled. Every organization's actions, metadata, and IP addresses are exposed. Clicking **`Try 1 Free Suggested Fix (Static Re-check)`** targets `audit_logs` first (`LEAK` → `PASS`) and hardens `get_my_org_id()` (`SET search_path`).
   *Fix:* `using ("organization_id" = (select public."get_my_org_id"()))`

2. **`profiles`: `UPDATE` policy without `WITH CHECK`** (`001_initial_schema.sql`, `VS003` high)
   Without `with check`, Postgres reuses `using (auth.uid() = id)` for the new row. That only checks ownership of the old row, not what was written into it. A user can set their own `role` to `'owner'` or point `organization_id` at another tenant; `get_my_org_id()` then resolves to that tenant and exposes its rows.
   *Fix:* `revoke update on public.profiles from authenticated; grant update (email, full_name, avatar_url) on public.profiles to authenticated;` (revoking single columns does nothing while a table-level `UPDATE` grant exists).

3. **`get_my_org_id()`: `SECURITY DEFINER` without a fixed `search_path`** (`001_initial_schema.sql`, `VS008` high)
   It runs with definer privileges while resolving the unqualified `profiles` table via the caller's `search_path`, and every org-scoped policy depends on it (`function_search_path_mutable`).
   *Fix:* `alter function public."get_my_org_id"() set search_path = public, extensions, pg_temp;` (or `''` with schema-qualified `public.profiles`).

4. **`organizations`: a policy from `001` is overridden in `002`** (`002_billing_and_views.sql`, `VS002` critical)
   `001` limits `SELECT` to members. `002` adds `using (true)` for onboarding lookups. Permissive policies combine with `OR`, so the member-only policy no longer restricts anything and every user can read every organization's `billing_email` and `stripe_customer_id`. Each migration looks safe in isolation.
   *Fix:* Drop the permissive `002` policy, and expose only `{ id, name }` through a dedicated scoped onboarding function if needed.

5. **`invoices`: cross-tenant IDOR via `using (true)` + `BillingDashboard.tsx`** (`002_billing_and_views.sql`, `VS002` critical + `VS007` high)
   Every authenticated user can read every invoice. The dashboard filters with `.eq("organization_id", orgId)`, but `orgId` comes from the URL (`useParams`), so changing the URL shows another tenant's invoices — a client filter is not authorization. The `invoice_summaries` view correctly sets `security_invoker = true`, so it inherits `invoices`'s exposure until `invoices` is locked down.
   *Fix:* `using ("organization_id" = (select public."get_my_org_id"()))`

6. **`subscriptions`: RLS never enabled** (`002_billing_and_views.sql` + `BillingDashboard.tsx`, `VS001` critical + `VS007` high)
   With Supabase's default grants on `public`, anyone with the public anon key can read, insert, update, or delete every row through the Data API, and `BillingDashboard.tsx` writes `plan` and `status` directly from the browser.
   *Fix:* Enable RLS, add member-scoped `SELECT` / allowed write policies (or move billing state transitions strictly into the verified webhook).

7. **`stripe-webhook`: `verify_jwt = false` with no Stripe signature check** (`supabase/config.toml` + `supabase/functions/stripe-webhook/index.ts`, `VS011` critical)
   Stripe webhooks must turn off JWT verification because Stripe does not send a Supabase user JWT, but this handler parses `await req.json()` without verifying `Stripe-Signature`. Anyone can POST a forged `checkout.session.completed` payload with any `client_reference_id` (or `metadata.organization_id`) and activate a paid plan.
   *Fix:* Verify `Stripe-Signature` using `stripe.webhooks.constructEventAsync(rawBody, signature, STRIPE_WEBHOOK_SECRET)` before processing the event.

**Not issues (intentional allowlists by design):**

- `categories`: public read on global lookup data (`FOR SELECT TO anon, authenticated USING (true)` with no tenant column) — reported as `ALLOW`.
- `Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")` inside `supabase/functions/stripe-webhook/index.ts`: server-side Edge Function secret lookup, never shipped to browser bundles.

</details>

## Support

- Issues: open a GitHub issue on this repo. Please don't paste secrets or private schemas.
- Email: [hello.vibeshield@proton.me](mailto:hello.vibeshield@proton.me)
