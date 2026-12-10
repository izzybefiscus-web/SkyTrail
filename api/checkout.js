import { query } from "../lib/db.js";
import { requireUser } from "../lib/auth.js";
import { allow, body, handle, origin } from "../lib/http.js";
import { getStripe, PRICES } from "../lib/stripe.js";

// POST { plan: "basic" | "plus" } -> a Stripe Checkout page URL.
export default handle(async (req, res) => {
  if (!allow(req, res, ["POST"])) return;
  const user = await requireUser(req, res);
  if (!user) return;
  const plan = body(req).plan === "basic" ? "basic" : "plus";
  const p = PRICES[plan];
  const stripe = getStripe();
  const base = origin(req);

  // Use a Price created in the Stripe dashboard if one is configured, otherwise define it inline.
  const priceId = process.env[p.env];
  const lineItem = priceId
    ? { price: priceId, quantity: 1 }
    : {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: p.cents,
          recurring: { interval: "month" },
          product_data: { name: p.name, description: "AI trail camera analytics" },
        },
      };

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [lineItem],
    customer_email: user.email,
    client_reference_id: String(user.id),
    metadata: { user_id: String(user.id), plan },
    subscription_data: { metadata: { user_id: String(user.id), plan } },
    success_url: `${base}/api/checkout-confirm?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/app.html?checkout=cancelled`,
  });
  await query(
    "INSERT INTO payments (user_id, stripe_session_id, plan, amount_cents, status) VALUES ($1,$2,$3,$4,'created') ON CONFLICT DO NOTHING",
    [user.id, session.id, plan, p.cents]
  );
  res.json({ url: session.url });
});
