// Stripe payments. The key comes from the STRIPE_SECRET_KEY environment variable.
import Stripe from "stripe";

let stripe;
export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not set");
  if (!stripe) stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  return stripe;
}

export const PRICES = {
  basic: { name: "SkyTrail Basic", cents: 999, env: "STRIPE_PRICE_BASIC" },
  plus: { name: "SkyTrail Plus", cents: 1999, env: "STRIPE_PRICE_PLUS" },
};
