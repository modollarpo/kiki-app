export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getUserFromRequest } from "@/lib/auth";
import { checkEnforcement } from "@/lib/tenant";
import { rateLimit, clientKey } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { eventBus } from "@/lib/events";
import { stripe, stripeEnabled, priceIdForPlan } from "@/lib/stripe";
import { PLAN_PRICING } from "@/lib/plans";

// Self-serve plans only. Enterprise and OaaS are sales-led (custom quote / performance fee).
const VALID_PLANS = ["starter", "growth"] as const;

export async function POST(req: NextRequest) {
  try {
    const user = getUserFromRequest(req);
    if (!user) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const rl = rateLimit(`change-plan:${clientKey(req)}`, 5, 60_000);
    if (!rl.ok) {
      return NextResponse.json({ ok: false, error: "Rate limit exceeded" }, { status: 429 });
    }

    const enf = await checkEnforcement(user.tenantId);
    if (!enf.allowed) return NextResponse.json({ ok: false, error: enf.reason || "Access denied" }, { status: 403 });

    const body = await req.json();
    const { plan } = body;

    if (!plan || !VALID_PLANS.includes(plan)) {
      return NextResponse.json(
        { ok: false, error: `Invalid plan. Valid options: ${VALID_PLANS.join(", ")}` },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Get current subscription (active or trialing).
    const sub = await db.prepare(`
      SELECT * FROM subscriptions
      WHERE tenant_id = ? AND status IN ('active', 'trialing')
      ORDER BY created_at DESC LIMIT 1
    `).get<{ id: string; stripe_subscription_id: string | null; stripe_subscription_item_id: string | null }>(user.tenantId);

    if (stripe && stripeEnabled) {
      const newPriceId = priceIdForPlan(plan);
      if (!newPriceId) {
        return NextResponse.json({ ok: false, error: `Stripe price not configured for ${plan}` }, { status: 503 });
      }

      if (sub?.stripe_subscription_id) {
        // Existing Stripe subscription: update the item price and sync the
        // subscription metadata (tenantId) so webhook upserts keep working.
        let itemId = sub.stripe_subscription_item_id;
        if (!itemId) {
          const retrieved = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
          itemId = retrieved.items.data[0]?.id || null;
          if (itemId) {
            await db.prepare("UPDATE subscriptions SET stripe_subscription_item_id = ? WHERE id = ?").run(itemId, sub.id);
          }
        }

        if (itemId) {
          await stripe.subscriptions.update(sub.stripe_subscription_id, {
            items: [{ id: itemId, price: newPriceId }],
            proration_behavior: "create_prorations",
            metadata: { tenantId: user.tenantId },
          });
          // The subscription already exists, so the plan change is immediate.
          await db.prepare("UPDATE subscriptions SET plan = ? WHERE id = ?").run(plan, sub.id);
          await db.prepare("UPDATE users SET plan = ? WHERE tenant_id = ?").run(plan, user.tenantId);
          return NextResponse.json({
            ok: true,
            data: {
              plan,
              stripeUpdated: true,
              message: `Plan changed to ${plan.charAt(0).toUpperCase() + plan.slice(1)}`,
              price: PLAN_PRICING[plan]?.monthlyPrice || 0,
            },
          });
        }
      }

      // No existing Stripe subscription: create a Checkout Session (mode:
      // "subscription") so the plan is only activated after payment. Do not
      // update local plan data yet.
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://keekii.net";
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ quantity: 1, price: newPriceId }],
        success_url: `${baseUrl}/dashboard/billing`,
        cancel_url: `${baseUrl}/dashboard/billing`,
        metadata: { tenantId: user.tenantId },
        subscription_data: { metadata: { tenantId: user.tenantId } },
      });
      if (!session.url) {
        throw new Error("Stripe did not return a checkout URL");
      }
      return NextResponse.json({
        ok: true,
        data: {
          checkoutUrl: session.url,
          plan,
          message: "Complete checkout to activate the plan",
        },
      });
    }

    if (process.env.NODE_ENV === "production" && plan !== "starter") {
      return NextResponse.json({ ok: false, error: "Billing provider not configured" }, { status: 503 });
    }

    // No Stripe checkout required (local/demo mode). Update local data now.
    if (sub) {
      await db.prepare("UPDATE subscriptions SET plan = ? WHERE id = ?").run(plan, sub.id);
    } else {
      const subId = `sub_${Date.now()}_sub`;
      const periodEnd = new Date();
      periodEnd.setMonth(periodEnd.getMonth() + 1);
      await db.prepare(`
        INSERT INTO subscriptions (id, tenant_id, plan, status, current_period_start, current_period_end, cancel_at_period_end, created_at)
        VALUES (?, ?, ?, 'active', datetime('now'), ?, 0, datetime('now'))
      `).run(subId, user.tenantId, plan, periodEnd.toISOString());
    }

    // Sync the tenant's users (by tenant_id, not by a single user id).
    await db.prepare("UPDATE users SET plan = ? WHERE tenant_id = ?").run(plan, user.tenantId);

    eventBus.emit("billing.plan_changed", {
      tenantId: user.tenantId,
      userId: user.id,
      previousPlan: user.plan,
      newPlan: plan,
      stripeUpdated: false,
    });

    return NextResponse.json({
      ok: true,
      data: {
        plan,
        stripeUpdated: false,
        message: `Plan changed to ${plan.charAt(0).toUpperCase() + plan.slice(1)}`,
        price: PLAN_PRICING[plan]?.monthlyPrice || 0,
      },
    });
  } catch (error) {
    logger.error("change-plan/POST failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { ok: false, error: String(error) },
      { status: 500 }
    );
  }
}
