import { apiFetch, esc, fmtDate, renderPagination, showToast, withSubmit } from "/assets/shared.js";

export function mount(main) {
  const $ = id => main.querySelector("#" + id);
  const form = $("userForm");
  const modal = $("userModal");
  const balanceModal = $("balanceModal");
  const tbody = $("usersTbody");
  const cards = [...main.querySelectorAll("[data-category]")];
  const statusFilter = { activo: "paid", vencido: "expired", gratis: "free" };
  let page = 1, category = "total", sort = "updatedAt", dir = "desc";
  let version = 0, searchTimer, lastPagination, activeRequest;
  let visible = [], edit, adjustment;

  function updateRows(rows) {
    // Conserva las filas y el foco mientras los datos visibles sigan iguales.
    for (let index = 0; index < rows.length; index++) {
      const user = rows[index];
      const signature = JSON.stringify(user);
      const status = user.days > 0 ? "Activo" : user.daysExpiresAt ? "Vencido" : "Gratuito";
      const access = status === "Gratuito" ? "Gratis" : "Pago";
      const current = tbody.children[index];
      if (current?.dataset.signature === signature && current.firstElementChild.textContent === String((page - 1) * 10 + index + 1)) continue;
      const row = document.createElement("tr");
      row.dataset.signature = signature;
      row.innerHTML = `
        <td>${(page - 1) * 10 + index + 1}</td><td class="mono">${esc(user.telegramId)}</td>
        <td>${user.username ? "@" + esc(user.username.replace(/^@/, "")) : "—"}</td>
        <td>${access}</td><td><strong>${user.days}</strong></td><td>${user.credits}</td>
        <td><span class="pill-status ${status === "Activo" ? "st-activo" : status === "Vencido" ? "st-vencido" : ""}">${status}</span></td>
        <td class="mono">${esc(fmtDate(user.createdAt))}</td>
        <td><div class="row-actions">
          <button type="button" class="btn-edit-row" data-action="edit">Editar</button>
          <button type="button" class="btn-edit-row" data-action="plus" aria-label="Sumar saldo">+</button>
          <button type="button" class="btn-edit-row" data-action="minus" aria-label="Descontar saldo">−</button>
        </div></td>`;
      const action = current?.contains(document.activeElement) ? document.activeElement.dataset.action : undefined;
      if (current) current.replaceWith(row);
      else tbody.append(row);
      if (action) row.querySelector(`[data-action="${action}"]`)?.focus({ preventScroll: true });
    }
    while (tbody.children.length > rows.length) tbody.lastElementChild.remove();
    if (!rows.length) tbody.innerHTML = '<tr><td colspan="9" class="table-message">No se encontraron usuarios.</td></tr>';
  }

  function load(force = false) {
    const params = new URLSearchParams({
      page, category, sort, dir, q: $("searchUser").value,
      version: $("filterVersion").value, status: statusFilter[$("filterStatus").value] || ""
    });
    const request = params.toString();
    if (!force && activeRequest?.request === request) return activeRequest.promise;
    const revision = ++version;
    activeRequest?.controller.abort();
    const controller = new AbortController();
    const promise = (async () => {
      try {
        const result = await apiFetch("/api/users?" + request, { signal: controller.signal });
        if (revision !== version) return;
        const pages = Math.max(1, Math.ceil(result.total / 10));
        if (page > pages) { page = pages; return load(); }
        visible = result.users;
        updateRows(visible);
        cards.forEach(card => { card.querySelector("strong").textContent = result.stats[card.dataset.category]; });
        $("usersSummary").textContent = `Mostrando ${visible.length} de ${result.total} usuarios`;
        if (lastPagination !== `${page}:${pages}`) {
          lastPagination = `${page}:${pages}`;
          renderPagination($("usersPag"), page, pages, next => { page = next; load(); });
        }
      } catch (error) {
        if (revision !== version || error.name === "AbortError") return;
        visible = [];
        cards.forEach(card => { card.querySelector("strong").textContent = "—"; });
        tbody.innerHTML = `<tr><td colspan="9" class="table-message">${esc(error.message)}</td></tr>`;
        $("usersSummary").textContent = "Datos no disponibles";
        $("usersPag").replaceChildren();
        lastPagination = undefined;
      } finally {
        if (revision === version) activeRequest = undefined;
      }
    })();
    activeRequest = { controller, request, promise };
    return promise;
  }

  function select(next) {
    category = next;
    cards.forEach(card => card.setAttribute("aria-pressed", String(card.dataset.category === category)));
    $("filterVersion").value = $("filterStatus").value = "all";
    if (next === "total") $("searchUser").value = "";
    page = 1;
    load();
  }
  cards.forEach(card => { card.onclick = () => select(card.dataset.category); });
  $("clearUser").onclick = () => select("total");
  $("refreshUser").onclick = () => load();
  $("searchUser").oninput = () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { page = 1; load(); }, 250);
  };
  for (const id of ["filterVersion", "filterStatus"]) {
    $(id).onchange = () => { page = 1; load(); };
  }
  main.querySelectorAll("[data-sort]").forEach(button => {
    button.onclick = () => {
      dir = sort === button.dataset.sort && dir === "desc" ? "asc" : "desc";
      sort = button.dataset.sort;
      main.querySelectorAll("th[aria-sort]").forEach(th => th.removeAttribute("aria-sort"));
      button.closest("th").setAttribute("aria-sort", dir === "asc" ? "ascending" : "descending");
      page = 1;
      load();
    };
  });

  function openEditor(user) {
    edit = user;
    $("userModalTitle").textContent = user ? `Editar usuario · ${user.telegramId}` : "Nuevo usuario";
    $("fTelegramId").readOnly = Boolean(user);
    $("fTelegramId").value = user?.telegramId ?? "";
    $("fUsername").value = user?.username ?? "";
    $("fDays").value = user?.days ?? 30;
    $("fCredits").value = user?.credits ?? 0;
    modal.showModal();
  }
  $("btnNewUser").onclick = () => openEditor();
  tbody.onclick = event => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const user = visible[button.closest("tr").sectionRowIndex];
    if (!user) return;
    if (button.dataset.action === "edit") {
      openEditor(user);
      return;
    }
    const add = button.dataset.action === "plus";
    adjustment = { telegramId: user.telegramId, add, key: crypto.randomUUID(), fingerprint: "" };
    $("balanceTitle").textContent = `${add ? "Sumar" : "Descontar"} saldo · ${user.telegramId}`;
    $("saveBalance").textContent = add ? "Sumar" : "Descontar";
    $("balanceAmount").value = 10;
    balanceModal.showModal();
  };
  $("btnCloseModal").onclick = $("btnCancelModal").onclick = () => modal.close();
  $("cancelBalance").onclick = () => balanceModal.close();
  main.querySelectorAll("[data-add-days]").forEach(button => { button.onclick = () => { $("fDays").value = Number($("fDays").value) + Number(button.dataset.addDays); }; });
  main.querySelectorAll("[data-set-days]").forEach(button => { button.onclick = () => { $("fDays").value = button.dataset.setDays; }; });
  main.querySelectorAll("[data-add-cred]").forEach(button => { button.onclick = () => { $("fCredits").value = Number($("fCredits").value) + Number(button.dataset.addCred); }; });

  withSubmit(form, async () => {
    const payload = {
      telegramId: $("fTelegramId").value.trim(), username: $("fUsername").value.trim().replace(/^@/, ""),
      days: Number($("fDays").value), credits: Number($("fCredits").value)
    };
    if (edit) {
      payload.patch = true;
      payload.expected = { credits: edit.credits, daysExpiresAt: edit.daysExpiresAt, username: edit.username };
      for (const key of ["days", "credits", "username"]) {
        if (payload[key] === edit[key]) delete payload[key];
      }
    }
    await apiFetch("/api/add_user", { method: "POST", body: JSON.stringify(payload) });
    modal.close();
    showToast("Usuario guardado");
    await load(true);
  });

  withSubmit($("balanceForm"), async () => {
    const { telegramId, add } = adjustment;
    const type = $("balanceType").value;
    const amount = Number($("balanceAmount").value);
    const fingerprint = type + ":" + amount;
    if (adjustment.fingerprint && adjustment.fingerprint !== fingerprint) adjustment.key = crypto.randomUUID();
    adjustment.fingerprint = fingerprint;
    const endpoint = add ? "/api/increment" : "/api/deduct_" + type;
    await apiFetch(endpoint, {
      method: "POST", body: JSON.stringify({ telegramId, amount, type }),
      headers: add ? {} : { "Idempotency-Key": adjustment.key }
    });
    balanceModal.close();
    showToast(add ? "Saldo agregado" : "Saldo descontado");
    await load(true);
  });
  return load;
}
