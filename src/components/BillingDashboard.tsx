import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

type Invoice = {
  id: string;
  organization_id: string;
  number: string | null;
  amount_due: number;
  amount_paid: number;
  currency: string;
  status: "draft" | "open" | "paid" | "void" | "uncollectible";
  hosted_invoice_url: string | null;
  issued_at: string | null;
};

type Subscription = {
  id: string;
  organization_id: string;
  plan: "free" | "pro" | "team";
  status: "trialing" | "active" | "past_due" | "canceled" | "inactive";
  seats: number;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
};

const formatMoney = (cents: number, currency: string) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);

export default function BillingDashboard() {
  const { orgId } = useParams<{ orgId: string }>();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orgId) return;

    const loadBilling = async () => {
      setLoading(true);
      setError(null);

      const { data: invoiceRows, error: invoiceError } = await supabase
        .from("invoices")
        .select("*")
        .eq("organization_id", orgId)
        .order("issued_at", { ascending: false });

      const { data: subRow, error: subError } = await supabase
        .from("subscriptions")
        .select("*")
        .eq("organization_id", orgId)
        .maybeSingle();

      if (invoiceError || subError) {
        setError((invoiceError ?? subError)?.message ?? "Failed to load billing data");
      }

      setInvoices((invoiceRows as Invoice[]) ?? []);
      setSubscription((subRow as Subscription) ?? null);
      setLoading(false);
    };

    loadBilling();
  }, [orgId]);

  const upgrade = async (plan: "pro" | "team") => {
    if (!orgId) return;
    setSaving(true);
    setError(null);

    const { error: updateError } = await supabase
      .from("subscriptions")
      .update({
        plan,
        status: "active",
        updated_at: new Date().toISOString(),
      })
      .eq("organization_id", orgId);

    setSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setSubscription((prev) => (prev ? { ...prev, plan, status: "active" } : prev));
    window.location.href = `/checkout?plan=${plan}&org=${orgId}`;
  };

  const cancelAtPeriodEnd = async () => {
    if (!orgId) return;
    setSaving(true);
    setError(null);

    const { error: updateError } = await supabase
      .from("subscriptions")
      .update({ cancel_at_period_end: true, updated_at: new Date().toISOString() })
      .eq("organization_id", orgId);

    setSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setSubscription((prev) => (prev ? { ...prev, cancel_at_period_end: true } : prev));
  };

  if (loading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading billing…</div>;
  }

  const plan = subscription?.plan ?? "free";

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6">
      <header>
        <h1 className="text-2xl font-semibold">Billing</h1>
        <p className="text-sm text-muted-foreground">Manage your plan and download invoices.</p>
      </header>

      {error && (
        <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="rounded-lg border p-5">
        <h2 className="text-lg font-medium">Current plan</h2>
        <p className="mt-1 text-sm">
          <span className="font-semibold capitalize">{plan}</span>
          {" · "}
          <span className="capitalize">{subscription?.status ?? "inactive"}</span>
          {subscription?.current_period_end && (
            <>
              {" · "}
              {subscription.cancel_at_period_end ? "ends" : "renews"}{" "}
              {new Date(subscription.current_period_end).toLocaleDateString()}
            </>
          )}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {plan !== "pro" && (
            <button
              className="rounded-md bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
              disabled={saving}
              onClick={() => upgrade("pro")}
            >
              Upgrade to Pro
            </button>
          )}
          {plan !== "team" && (
            <button
              className="rounded-md border px-4 py-2 text-sm disabled:opacity-50"
              disabled={saving}
              onClick={() => upgrade("team")}
            >
              Upgrade to Team
            </button>
          )}
          {plan !== "free" && !subscription?.cancel_at_period_end && (
            <button
              className="rounded-md px-4 py-2 text-sm text-red-600 disabled:opacity-50"
              disabled={saving}
              onClick={cancelAtPeriodEnd}
            >
              Cancel at period end
            </button>
          )}
        </div>
      </section>

      <section className="rounded-lg border">
        <h2 className="border-b p-5 text-lg font-medium">Invoices</h2>
        {invoices.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No invoices yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="px-5 py-2 font-normal">Number</th>
                <th className="px-5 py-2 font-normal">Date</th>
                <th className="px-5 py-2 font-normal">Amount</th>
                <th className="px-5 py-2 font-normal">Status</th>
                <th className="px-5 py-2" />
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} className="border-t">
                  <td className="px-5 py-3">{inv.number ?? "—"}</td>
                  <td className="px-5 py-3">
                    {inv.issued_at ? new Date(inv.issued_at).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-5 py-3">{formatMoney(inv.amount_due, inv.currency)}</td>
                  <td className="px-5 py-3 capitalize">{inv.status}</td>
                  <td className="px-5 py-3 text-right">
                    {inv.hosted_invoice_url && (
                      <a
                        href={inv.hosted_invoice_url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        View
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
