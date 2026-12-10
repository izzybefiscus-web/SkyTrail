// Sign-in sessions: a signed token in an HttpOnly cookie.
import { SignJWT, jwtVerify } from "jose";
import { createHash } from "node:crypto";
import { query } from "./db.js";

const COOKIE = "skytrail_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secret() {
  // AUTH_SECRET is preferred. If it is missing, derive a stable secret from the
  // (already secret) database URL so the app still works with fewer env vars.
  const raw =
    process.env.AUTH_SECRET ||
    createHash("sha256").update("skytrail:" + (process.env.DATABASE_URL || process.env.POSTGRES_URL || "dev")).digest("hex");
  return new TextEncoder().encode(raw);
}

export async function setSession(res, userId) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  const secure = process.env.VERCEL ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`);
}

export function clearSession(res) {
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

export async function getUser(req) {
  const token = readCookie(req, COOKIE);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const { rows } = await query(
      "SELECT id, email, name, plan, plan_expires_at, email_verified, dashboard, created_at FROM users WHERE id = $1",
      [payload.uid]
    );
    const user = rows[0];
    if (!user) return null;
    // Accounts listed in the PLUS_EMAILS environment variable (comma-separated, set in Vercel,
    // not in this public code) always get full Plus access, like the demo account.
    if (complimentaryPlus(user.email) && (user.plan !== "plus" || user.plan_expires_at)) {
      await query("UPDATE users SET plan = 'plus', plan_expires_at = NULL, email_verified = TRUE WHERE id = $1", [user.id]);
      user.plan = "plus";
      user.plan_expires_at = null;
    }
    // A $1 Trail Pass gives Plus for 7 days; after that the account goes back to the free plan.
    if (user.plan_expires_at && new Date(user.plan_expires_at) < new Date()) {
      await query("UPDATE users SET plan = 'free', plan_expires_at = NULL WHERE id = $1", [user.id]);
      user.plan = "free";
      user.plan_expires_at = null;
    }
    return user;
  } catch {
    return null;
  }
}

// Forgiving parser: accepts commas, semicolons, spaces or new lines, and stray quotes.
export function plusEmailList() {
  return (process.env.PLUS_EMAILS || process.env.PLUS_EMAIL || "")
    .split(/[\s,;]+/)
    .map((e) => e.replace(/["'<>]/g, "").trim().toLowerCase())
    .filter((e) => e.includes("@"));
}

export function complimentaryPlus(email) {
  return plusEmailList().includes(String(email || "").trim().toLowerCase());
}

export async function requireUser(req, res) {
  const user = await getUser(req);
  if (!user) {
    res.status(401).json({ error: "Please log in." });
    return null;
  }
  return user;
}

export const PLANS = {
  free: { name: "Free trial", price: 0, cameras: 1, photoLimit: 10, report: false },
  basic: { name: "Basic", price: 999, cameras: 4, photoLimit: Infinity, report: false },
  plus: { name: "Plus", price: 1999, cameras: Infinity, photoLimit: Infinity, report: true },
};

export function publicUser(u) {
  const plan = PLANS[u.plan] || PLANS.free;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    plan: u.plan,
    planName: u.plan_expires_at ? `${plan.name} (Trail Pass)` : plan.name,
    planExpiresAt: u.plan_expires_at || null,
    cameraLimit: plan.cameras === Infinity ? null : plan.cameras,
    photoLimit: plan.photoLimit === Infinity ? null : plan.photoLimit,
    canReport: plan.report,
    dashboard: u.dashboard,
  };
}
