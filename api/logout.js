import { clearSession } from "../lib/auth.js";

export default function handler(req, res) {
  clearSession(res);
  if (req.method === "GET") {
    res.statusCode = 302;
    res.setHeader("Location", "/");
    return res.end();
  }
  res.json({ ok: true });
}
