import { query } from "../lib/db.js";
import { handle } from "../lib/http.js";
import { getStripe } from "../lib/stripe.js";

// Stripe sends the customer here after paying. We ask Stripe directly whether the
// session was paid (so the URL cannot be faked), then upgrade the account.
export default handle(async (req, res) => {
  const id = String(req.query.session_id || "");
  const go = (q) => { res.statusCode = 302; res.setHeader("Location", `/app.html?checkout=${q}`); res.end(); };
  if (!id.startsWith("cs_")) return go("error");
  const session = await getStripe().checkout.sessions.retrieve(id);
  const userId = Number(session.metadata?.user_id || session.client_reference_id);
  const plan = session.metadata?.plan === "basic" ? "basic" : "plus";
  const paid = session.status === "complete" && (session.payment_status === "paid" || session.payment_status === "no_payment_required");
  if (!paid || !userId) return go("pending");
  await query("UPDATE users SET plan = $1, stripe_customer_id = $2 WHERE id = $3", [plan, session.customer || null, userId]);
  await query(
    `INSERT INTO payments (user_id, stripe_session_id, plan, amount_cents, status) VALUES ($1,$2,$3,$4,'paid')
     ON CONFLICT (stripe_session_id) DO UPDATE SET status = 'paid', amount_cents = EXCLUDED.amount_cents`,
    [userId, id, plan, session.amount_total]
  );
  go("success");
});
