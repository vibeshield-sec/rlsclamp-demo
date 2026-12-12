import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

type Plan = "free" | "pro" | "team";

// deno-lint-ignore no-explicit-any
type StripeEvent = { id: string; type: string; data: { object: any } };

function planFromPrice(priceId: string | undefined): Plan {
  if (!priceId) return "free";
  if (priceId === Deno.env.get("STRIPE_PRICE_PRO")) return "pro";
  if (priceId === Deno.env.get("STRIPE_PRICE_TEAM")) return "team";
  return "free";
}

const toIso = (unixSeconds?: number | null) =>
  unixSeconds ? new Date(unixSeconds * 1000).toISOString() : null;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  let event: StripeEvent;
  try {
    event = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        const organizationId =
          session.client_reference_id ?? session.metadata?.organization_id;
        if (!organizationId) break;

        await supabase
          .from("organizations")
          .update({ stripe_customer_id: session.customer })
          .eq("id", organizationId);

        await supabase.from("subscriptions").upsert(
          {
            organization_id: organizationId,
            stripe_subscription_id: session.subscription,
            plan: (session.metadata?.plan as Plan) ?? "pro",
            status: "active",
            updated_at: new Date().toISOString(),
          },
          { onConflict: "organization_id" },
        );
        break;
      }

      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object;
        const item = sub.items?.data?.[0];
        const deleted = event.type === "customer.subscription.deleted";

        await supabase
          .from("subscriptions")
          .update({
            plan: deleted ? "free" : planFromPrice(item?.price?.id),
            status: deleted ? "canceled" : sub.status,
            stripe_price_id: item?.price?.id ?? null,
            seats: item?.quantity ?? 1,
            current_period_end: toIso(item?.current_period_end ?? sub.current_period_end),
            cancel_at_period_end: sub.cancel_at_period_end ?? false,
            updated_at: new Date().toISOString(),
          })
          .eq("stripe_subscription_id", sub.id);
        break;
      }

      case "invoice.paid":
      case "invoice.payment_failed": {
        const invoice = event.data.object;

        const { data: org } = await supabase
          .from("organizations")
          .select("id")
          .eq("stripe_customer_id", invoice.customer)
          .maybeSingle();
        if (!org) break;

        await supabase.from("invoices").upsert(
          {
            organization_id: org.id,
            stripe_invoice_id: invoice.id,
            number: invoice.number,
            amount_due: invoice.amount_due,
            amount_paid: invoice.amount_paid,
            currency: invoice.currency,
            status: invoice.status,
            hosted_invoice_url: invoice.hosted_invoice_url,
            issued_at: toIso(invoice.created),
            paid_at: event.type === "invoice.paid" ? new Date().toISOString() : null,
          },
          { onConflict: "stripe_invoice_id" },
        );
        break;
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }
  } catch (err) {
    console.error("stripe-webhook error", err);
    return json({ error: "Webhook handler failed" }, 500);
  }

  return json({ received: true });
});
