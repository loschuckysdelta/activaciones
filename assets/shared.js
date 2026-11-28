export const $ = (id) => document.getElementById(id);

export function esc(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[c]));
}

export function fmtDate(val) {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function showToast(msg, isErr = false) {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.className = "toast show" + (isErr ? " err" : "");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.className = "toast"; }, 3200);
}

export async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Error HTTP ${res.status}`);
  return data;
}

export function renderPagination(container, cur, totalPages, onPage) {
  let html = `<button type="button" class="pag-btn" ${cur <= 1 ? "disabled" : ""} data-p="1">«</button>`;
  html += `<button type="button" class="pag-btn" ${cur <= 1 ? "disabled" : ""} data-p="${cur - 1}">‹</button>`;
  const s = Math.max(1, cur - 2);
  const e = Math.min(totalPages, s + 4);
  for (let p = s; p <= e; p++) {
    html += `<button type="button" class="pag-btn ${p === cur ? "active" : ""}" data-p="${p}">${p}</button>`;
  }
  html += `<button type="button" class="pag-btn" ${cur >= totalPages ? "disabled" : ""} data-p="${cur + 1}">›</button>`;
  html += `<button type="button" class="pag-btn" ${cur >= totalPages ? "disabled" : ""} data-p="${totalPages}">»</button>`;
  container.innerHTML = html;
  container.querySelectorAll(".pag-btn").forEach((b) => {
    b.addEventListener("click", () => { if (!b.disabled) onPage(Number(b.dataset.p)); });
  });
}

export function initLayout(activePage) {
  const layoutRoot = $("appLayout");
  if (!layoutRoot) return;

  const navItems = [
    { key: "index", href: "/index.html", label: "Inicio", icon: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>' },
    { key: "usuarios", href: "/usuarios.html", label: "Usuarios", icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
    { key: "historial", href: "/historial.html", label: "Historial de ventas", icon: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>' },
    { key: "productos", href: "/productos.html", label: "Productos", icon: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>' },
    { key: "apis", href: "/apis.html", label: "APIs", icon: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>' }
  ];

  const sidebarHTML = `
    <div class="sidebar-backdrop" id="sidebarBackdrop"></div>
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-top">
        <div class="brand-box">
          <div class="brand-crown">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M2 4l3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/>
            </svg>
          </div>
          <div class="brand-title">LOS CHUCKYS<br>DELTA</div>
          <div class="brand-sub">Panel Administrativo</div>
        </div>
        <nav class="nav-list">
          ${navItems.map((it) => `
            <a href="${it.href}" class="nav-link ${it.key === activePage ? "active" : ""}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${it.icon}</svg>
              ${it.label}
            </a>
          `).join("")}
        </nav>
      </div>
      <div class="sidebar-footer">
        <div class="sidebar-footer-badge">LOS CHUCKYS DELTA</div>
        <div class="sidebar-footer-sub">MongoDB · Vercel API</div>
      </div>
    </aside>
  `;

  const topbarHTML = `
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="icon-btn" id="btnToggleMenu" aria-label="Menú">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
        <div class="conn-badge" id="connBadge">
          <span class="conn-dot"></span>
          <span id="connLabel">Conectando...</span>
        </div>
      </div>
      <div class="topbar-right">
        <button type="button" class="icon-btn" id="btnTheme" title="Cambiar tema">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        </button>
        <div class="admin-chip">
          <div class="admin-avatar">LC</div>
          <div class="admin-info">
            <div class="admin-name">LosChuckys Delta</div>
            <div class="admin-role">Administrador</div>
          </div>
        </div>
      </div>
    </header>
  `;

  layoutRoot.insertAdjacentHTML("afterbegin", sidebarHTML);
  const mainWrap = layoutRoot.querySelector(".main-wrap");
  mainWrap.insertAdjacentHTML("afterbegin", topbarHTML);
  document.body.insertAdjacentHTML("beforeend", `<div class="toast" id="toast"></div>`);

  $("btnToggleMenu").addEventListener("click", () => document.body.classList.toggle("sidebar-open"));
  $("sidebarBackdrop").addEventListener("click", () => document.body.classList.remove("sidebar-open"));

  const applyTheme = (t) => {
    const mode = t === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", mode);
    try { localStorage.setItem("lc_delta_theme", mode); } catch (_) {}
  };
  applyTheme(localStorage.getItem("lc_delta_theme") || "dark");
  $("btnTheme").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
  });
}

export function setConnectionStatus(online, text) {
  const badge = $("connBadge");
  const label = $("connLabel");
  if (!badge || !label) return;
  badge.className = "conn-badge " + (online ? "online" : "offline");
  label.textContent = text;
}

export function userStatus(u, now = Date.now()) {
  const expiry = u.daysExpiresAt ? Date.parse(u.daysExpiresAt) : NaN;
  if (Number.isFinite(expiry)) return expiry > now ? 'paid' : 'expired';
  return Number(u.days) > 0 ? 'paid' : 'free';
}
export function userStats(users) {
  const counts = { paid: 0, free: 0, expired: 0, total: users.length };
  for (const u of users) counts[userStatus(u)]++;
  return counts;
}
