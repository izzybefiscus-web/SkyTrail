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
      "SELECT id, email, name, plan, email_verified, dashboard, created_at FROM users WHERE id = $1",
      [payload.uid]
    );
    return rows[0] || null;
  } catch {
    return null;
  }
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
    planName: plan.name,
    cameraLimit: plan.cameras === Infinity ? null : plan.cameras,
    photoLimit: plan.photoLimit === Infinity ? null : plan.photoLimit,
    canReport: plan.report,
    dashboard: u.dashboard,
  };
}
