export const $ = id => document.getElementById(id);

export function esc(str) {
  return String(str ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[char]));
}

export function fmtDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("es", {
    dateStyle: "short", timeStyle: "short"
  });
}

export function showToast(message, isError = false) {
  const toast = $("toast");
  toast.textContent = message;
  toast.className = "toast show" + (isError ? " err" : "");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { toast.className = "toast"; }, 3200);
}

const pendingReads = new Map();

export function apiFetch(url, options = {}) {
  const read = (options.method ?? "GET") === "GET" && !options.signal && !options.headers;
  if (read && pendingReads.has(url)) return pendingReads.get(url);
  const request = (async () => {
    const response = await fetch(url, {
      ...options,
      cache: "no-store",
      headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && url !== "/api/session") window.dispatchEvent(new Event("sessionexpired"));
      throw Object.assign(new Error(data.message || `Error HTTP ${response.status}`), { status: response.status });
    }
    return data;
  })();
  if (!read) return request;
  const tracked = request.finally(() => pendingReads.delete(url));
  pendingReads.set(url, tracked);
  return tracked;
}

export function renderPagination(container, current, pages, onPage) {
  const first = Math.max(1, Math.min(current - 2, pages - 4));
  const visible = Array.from({ length: Math.min(pages, 5) }, (_, index) => first + index);
  const buttons = [
    ["«", 1, "Primera página", current <= 1], ["‹", current - 1, "Página anterior", current <= 1],
    ...visible.map(page => [page, page, `Página ${page}`, false]),
    ["›", current + 1, "Página siguiente", current >= pages], ["»", pages, "Última página", current >= pages]
  ];
  container.innerHTML = buttons.map(([label, page, name, disabled]) =>
    `<button type="button" class="pag-btn" aria-label="${name}" data-page="${page}" ${disabled ? "disabled" : ""}
      ${label === current ? 'aria-current="page"' : ""}>${label}</button>`
  ).join("");
  container.onclick = event => {
    const button = event.target.closest("button[data-page]");
    if (button && !button.disabled) onPage(Number(button.dataset.page));
  };
}

export function withSubmit(form, handler) {
  const errorMessage = document.createElement("p");
  errorMessage.className = "form-error";
  errorMessage.setAttribute("role", "alert");
  form.append(errorMessage);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    errorMessage.textContent = "";
    try { await handler(); }
    catch (error) { errorMessage.textContent = error.message; }
    finally { button.disabled = false; }
  });
}
