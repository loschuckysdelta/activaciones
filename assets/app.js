import { $, apiFetch, showToast } from "/assets/shared.js";

const brand = "Panel de Bot de Activaciones";
const routes = {
  index: ["Inicio", "/", '<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>'],
  usuarios: ["Usuarios", "/usuarios", '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v3M17 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 4v3"/>'],
  historial: ["Historial de ventas", "/historial", '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
  apis: ["APIs", "/apis", '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/>']
};
const icon = path => `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
const mark = icon('<rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 3v4M8 12h.01M16 12h.01m-7 4h6"/>');
const root = $("appLayout");
const mainWrap = root.querySelector(".main-wrap");
const initial = root.querySelector("main");
const views = new Map([[initial.dataset.view, { main: initial }]]);
let active = initial.dataset.view;
let navigation = 0;
let healthPending;
let refreshing;

root.insertAdjacentHTML("afterbegin", `
  <button class="sidebar-backdrop" id="sidebarBackdrop" type="button" aria-label="Cerrar menú"></button>
  <aside id="sidebar" class="sidebar">
    <a class="brand-box" href="/"><span class="brand-mark">${mark}</span><span>${brand}</span></a>
    <nav class="nav-list" aria-label="Navegación principal">
      ${Object.entries(routes).map(([key, [label, url, path]]) => `<a class="nav-link" data-route="${key}" href="${url}">${icon(path)}${label}</a>`).join("")}
    </nav>
  </aside>`);
mainWrap.insertAdjacentHTML("afterbegin", `
  <header class="topbar">
    <button id="menuToggle" class="icon-btn menu-toggle" type="button" aria-label="Abrir menú" aria-controls="sidebar" aria-expanded="false">${icon('<path d="M4 6h16M4 12h16M4 18h16"/>')}</button>
    <span id="locationName"></span>
    <div class="topbar-right">
      <button id="theme" class="icon-btn" type="button" aria-label="Cambiar tema">${icon('<path d="M20 15A8 8 0 0 1 9 4a8 8 0 1 0 11 11Z"/>')}</button>
      <span id="connection" class="conn-dot" role="img" aria-label="MongoDB desconectado"></span>
    </div>
  </header>`);
document.body.insertAdjacentHTML("beforeend", `
  <div class="toast" id="toast" role="status"></div>`);

function setMenu(open) {
  document.body.classList.toggle("sidebar-open", open);
  $("menuToggle").setAttribute("aria-expanded", String(open));
}
$("menuToggle").onclick = () => setMenu(!document.body.classList.contains("sidebar-open"));
$("sidebarBackdrop").onclick = () => setMenu(false);
document.addEventListener("keydown", event => { if (event.key === "Escape") setMenu(false); });

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("lc_delta_theme", theme); } catch {}
}
try { setTheme(localStorage.getItem("lc_delta_theme") === "light" ? "light" : "dark"); } catch {}
$("theme").onclick = () => setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");

function paintConnection(connected) {
  $("connection").classList.toggle("connected", connected);
  $("connection").setAttribute("aria-label", connected ? "MongoDB conectado" : "MongoDB desconectado");
}
function checkHealth() {
  if (document.hidden || healthPending) return;
  healthPending = apiFetch("/api/health").then(
    data => paintConnection(data.connected),
    () => paintConnection(false)
  ).finally(() => { healthPending = undefined; });
}

function routeFor(path) {
  const clean = path.replace(/\.html$/, "").replace(/\/$/, "");
  if (clean === "/panel") {
    const legacy = location.hash.slice(1);
    return Object.hasOwn(routes, legacy) ? legacy : "usuarios";
  }
  return Object.keys(routes).find(key => routes[key][1] === clean) || "index";
}

function refreshView() {
  if (document.hidden) return;
  const view = views.get(active);
  if (view?.refresh && refreshing !== view) {
    refreshing = view;
    Promise.resolve(view.refresh()).catch(error => showToast(error.message, true)).finally(() => {
      if (refreshing === view) refreshing = undefined;
    });
  }
}

async function navigate(key, push = false) {
  const version = ++navigation;
  const [label, path] = routes[key];
  let view = views.get(key);
  try {
    const module = import(`/assets/views/${key}.js`);
    if (!view) {
      const response = await fetch(path);
      if (!response.ok) throw new Error("No se pudo abrir la sección");
      const documentFragment = new DOMParser().parseFromString(await response.text(), "text/html");
      const main = documentFragment.querySelector("main[data-view]");
      if (!main || main.dataset.view !== key) throw new Error("Sección no disponible");
      view = { main };
    }
    const { mount } = await module;
    if (version !== navigation) return;
    const previous = mainWrap.querySelector("main");
    if (previous !== view.main) {
      previous.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
      previous.replaceWith(view.main);
    }
    if (!view.mounted) {
      view.refresh = mount(view.main);
      view.mounted = true;
    }
    views.set(key, view);
    if (push && location.pathname !== path) history.pushState({}, "", path);
    active = key;
    $("locationName").textContent = label;
    for (const link of root.querySelectorAll("[data-route]")) {
      if (link.dataset.route === key) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    document.title = `${label} · ${brand}`;
    setMenu(false);
    if (previous !== view.main || push) {
      view.main.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    refreshView();
  } catch (error) {
    if (version === navigation) showToast(error.message, true);
  }
}

root.addEventListener("click", event => {
  const link = event.target.closest("a[href]");
  if (!link || link.origin !== location.origin || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(routeFor(link.pathname), true);
});
window.addEventListener("popstate", () => navigate(routeFor(location.pathname)));
document.addEventListener("visibilitychange", () => { checkHealth(); refreshView(); });
setInterval(checkHealth, 30_000);
setInterval(() => {
  if (active === "usuarios" || active === "index") refreshView();
}, 15_000);

root.hidden = false;
await navigate(routeFor(location.pathname));
checkHealth();
