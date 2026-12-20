import { apiFetch, esc, showToast } from "/assets/shared.js";

const profile = { telegramId: "<ID>", username: "<usuario>", credits: 15, days: 0, daysExpiresAt: null };
const success = data => ({ success: true, ...data });
const amount = { telegramId: "<ID>", amount: 5 };
const sale = {
  telegramId: "<ID>", email: "cliente@example.com", products: ["<producto>"], creditsUsed: 5, creditsRemaining: 15
};
const product = { name: "<producto>", category: "", credits: 5, duration: "", description: "" };
const endpoints = [
  ["GET", "/api/users", "Lista de usuarios. Con page, devuelve 10 registros, el total y los contadores.", {}, success({ users: [profile] })],
  ["GET", "/api/user", "Busca por ID de Telegram.", { id: "<ID>" }, success({ user: profile })],
  ["POST", "/api/register", "Registra al usuario o actualiza su nombre.", { telegramId: "<ID>", username: "<usuario>" }, success({ user: profile })],
  ["POST", "/api/add_user", "Registra o actualiza el perfil y sus saldos.", profile, success({ user: profile })],
  ["POST", "/api/add_credits", "Suma créditos.", amount, success({ user: profile })],
  ["POST", "/api/deduct_credits", "Descuenta créditos si hay saldo suficiente.", amount, success({ deducted: 5, user: profile })],
  ["POST", "/api/add_days", "Amplía la suscripción.", amount, success({ user: { ...profile, days: 5 } })],
  ["POST", "/api/deduct_days", "Descuenta días si hay saldo suficiente.", amount, success({ deducted: 5, user: profile })],
  ["POST", "/api/increment", "Suma credits o days.", { ...amount, type: "credits" }, success({ user: profile })],
  ["POST", "/api/set", "Fija el saldo de credits o days.", { ...amount, type: "days", amount: 0 }, success({ user: profile })],
  ["GET", "/api/sales", "Lista las ventas. Con page, devuelve 10 registros y el total filtrado.", {}, success({ total: 1, sales: [sale] })],
  ["POST", "/api/sales", "Registra una venta. El saldo se descuenta con la API de consumo.", sale, success({ sale })],
  ["GET", "/api/products", "Consulta el catálogo mediante la API existente.", {}, success({ products: [{ id: "<ObjectId>", ...product }] })],
  ["POST", "/api/products", "Crea un producto mediante la API existente.", product, success({ product })],
  ["DELETE", "/api/products", "Elimina el producto indicado mediante la API existente.", { id: "<ObjectId>" }, success({ message: "Producto eliminado" })],
  ["GET", "/api/health", "Comprueba la conexión a MongoDB.", {}, { connected: true }],
  ["GET", "/api/session", "Comprueba la sesión administrativa.", {}, { authenticated: true }],
  ["POST", "/api/session", "Inicia la sesión administrativa y establece una cookie.", { password: "<contraseña>" }, success({})],
  ["DELETE", "/api/session", "Cierra la sesión administrativa.", {}, success({})]
];

export function mount(main) {
  const $ = id => main.querySelector("#" + id);
  const json = value => JSON.stringify(value, null, 2);
  const canRun = (method, path) => path !== "/api/session" && !(method === "DELETE" && path === "/api/products");
  $("apiList").innerHTML = endpoints.map(([method, path, description, body, example], index) => `
    <article class="ep-card">
      <div class="ep-top">
        <span><span class="badge-m ${method === "GET" ? "m-get" : "m-post"}">${method}</span> <code>${path}</code></span>
        ${canRun(method, path) ? `<button type="button" class="btn-ghost" data-pick="${index}">Cargar</button>` : ""}
      </div>
      <p>${esc(description)}</p>
      <details><summary>Ejemplos</summary>
        <pre>${esc(method + " " + path + (method === "GET" ? Object.keys(body).length ? "?" + new URLSearchParams(body) : "" : "\n" + json(body)))}</pre>
        <pre>${esc(json(example))}</pre>
      </details>
    </article>`).join("");
  endpoints.forEach(([method, path], index) => {
    if (canRun(method, path)) $("apiSel").add(new Option(`${method} · ${path}`, index));
  });
  let previousKey, fingerprint;
  function pick(index) {
    $("apiSel").value = index;
    $("apiBody").value = json(endpoints[index][3]);
  }
  $("apiList").onclick = event => {
    if (event.target.dataset.pick !== undefined) pick(event.target.dataset.pick);
  };
  $("apiSel").onchange = () => pick($("apiSel").value);
  pick(0);
  function payload() {
    const parsed = JSON.parse($("apiBody").value || "{}");
    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") throw new Error("Introduce un objeto JSON");
    return parsed;
  }
  $("btnFmt").onclick = () => {
    try { $("apiBody").value = json(payload()); }
    catch { showToast("JSON inválido", true); }
  };
  $("btnSend").onclick = async () => {
    const button = $("btnSend");
    if (button.disabled) return;
    button.disabled = true;
    try {
      let [method, path] = endpoints[$("apiSel").value];
      const body = payload();
      const options = { method };
      if (method === "GET") {
        const query = new URLSearchParams(body).toString();
        if (query) path += "?" + query;
      } else {
        options.body = JSON.stringify(body);
        if (path.startsWith("/api/deduct_")) {
          const next = path + options.body;
          if (next !== fingerprint || !previousKey) previousKey = crypto.randomUUID();
          fingerprint = next;
          options.headers = { "Idempotency-Key": previousKey };
        }
      }
      $("apiOut").textContent = "Ejecutando…";
      $("apiOut").textContent = json(await apiFetch(path, options));
      previousKey = undefined;
    } catch (error) {
      $("apiOut").textContent = json({ success: false, message: error.message });
    } finally { button.disabled = false; }
  };
}
