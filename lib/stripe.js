// Stripe payments. The key comes from the STRIPE_SECRET_KEY environment variable.
import Stripe from "stripe";

let stripe;
export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not set");
  if (!stripe) {
    // STRIPE_API_BASE is only for local testing against a mock server; leave it unset on Vercel.
    const base = process.env.STRIPE_API_BASE && new URL(process.env.STRIPE_API_BASE);
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY, base ? { host: base.hostname, port: base.port, protocol: base.protocol.replace(":", "") } : undefined);
  }
  return stripe;
}

export const PRICES = {
  basic: { name: "SkyTrail Basic", cents: 999, env: "STRIPE_PRICE_BASIC" },
  plus: { name: "SkyTrail Plus", cents: 1999, env: "STRIPE_PRICE_PLUS" },
  // One-time $1 payment: 7 days of Plus. Lets anyone try every feature for a dollar.
  pass: { name: "SkyTrail 7-Day Trail Pass", cents: 100, env: "STRIPE_PRICE_PASS", oneTime: true, days: 7 },
};
