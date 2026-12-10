// Shared login / sign-up form logic.
function authForm(endpoint) {
  const form = document.getElementById("form");
  const errorBox = document.getElementById("error");
  const plan = new URLSearchParams(location.search).get("plan");
  // Already logged in? Go straight to the app.
  fetch("/api/me").then(r => r.ok ? r.json() : null).then(d => {
    if (d && d.user) location.href = "/app.html" + (plan ? "?upgrade=" + plan : "");
  }).catch(() => {});
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.hidden = true;
    const btn = form.querySelector("button");
    btn.disabled = true;
    const data = Object.fromEntries(new FormData(form));
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Something went wrong. Please try again.");
      location.href = "/app.html" + (plan ? "?upgrade=" + plan : "");
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.hidden = false;
      btn.disabled = false;
    }
  });
}
