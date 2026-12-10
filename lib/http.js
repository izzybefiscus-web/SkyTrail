// Small helpers shared by the API functions.
export function allow(req, res, methods) {
  if (!methods.includes(req.method)) {
    res.setHeader("Allow", methods.join(", "));
    res.status(405).json({ error: "Method not allowed" });
    return false;
  }
  return true;
}

export function body(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try { return JSON.parse(req.body || "{}"); } catch { return {}; }
}

export function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.status(500).json({ error: friendly(err) });
    }
  };
}

function friendly(err) {
  const m = String(err && err.message || err);
  if (m.includes("DATABASE_URL")) return "The database is not connected yet (DATABASE_URL missing).";
  if (m.includes("ANTHROPIC_API_KEY")) return "The AI key is not set up yet (ANTHROPIC_API_KEY missing).";
  if (m.includes("STRIPE_SECRET_KEY")) return "Payments are not set up yet (STRIPE_SECRET_KEY missing).";
  return "Something went wrong on our side. Please try again.";
}

export function origin(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const proto = req.headers["x-forwarded-proto"] || "http";
  return `${proto}://${req.headers["x-forwarded-host"] || req.headers.host}`;
}
