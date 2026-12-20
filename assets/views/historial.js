import { apiFetch, esc, fmtDate, renderPagination, showToast, withSubmit } from "/assets/shared.js";

export function mount(main) {
  const $ = id => main.querySelector("#" + id);
  const modal = $("saleModal");
  let page = 1, dir = "desc", facets = true, searchTimer, controller;
  let lastTable, lastPagination;

  async function load() {
    controller?.abort();
    const current = new AbortController();
    controller = current;
    const query = new URLSearchParams({
      page, dir, q: $("searchSale").value, product: $("filterProd").value,
      period: $("period").value, facets: facets ? "1" : "0"
    });
    try {
      const result = await apiFetch("/api/sales?" + query, { signal: current.signal });
      if (controller !== current) return;
      const pages = Math.max(1, Math.ceil(result.total / 10));
      if (page > pages) { page = pages; return load(); }
      if (result.productOptions) {
        const select = $("filterProd");
        const selected = select.value;
        select.replaceChildren(new Option("Todos los productos", ""));
        for (const product of result.productOptions) select.add(new Option(product, product));
        select.value = result.productOptions.includes(selected) ? selected : "";
        facets = false;
      }
      const rows = result.sales;
      const signature = JSON.stringify([page, rows]);
      if (signature !== lastTable) {
        lastTable = signature;
        $("salesTbody").innerHTML = rows.length ? rows.map((sale, index) => `<tr>
          <td>${(page - 1) * 10 + index + 1}</td><td class="mono">${esc(sale.telegramId)}</td>
          <td>${sale.username ? "@" + esc(sale.username.replace(/^@/, "")) : "—"}</td>
          <td>${esc(sale.email)}</td>
          <td>${sale.products.map(product => `<span class="prod-chip">${esc(product)}</span>`).join("")}</td>
          <td>${sale.creditsUsed}</td><td>${sale.creditsRemaining}</td><td>${esc(fmtDate(sale.createdAt))}</td>
        </tr>`).join("") : '<tr><td colspan="8" class="table-message">No se encontraron ventas.</td></tr>';
      }
      $("salesSummary").textContent = `Mostrando ${rows.length} de ${result.total} ventas`;
      if (lastPagination !== `${page}:${pages}`) {
        lastPagination = `${page}:${pages}`;
        renderPagination($("salesPag"), page, pages, next => { page = next; load(); });
      }
    } catch (error) {
      if (error.name === "AbortError" || controller !== current) return;
      lastTable = lastPagination = undefined;
      $("salesTbody").innerHTML = `<tr><td colspan="8" class="table-message">${esc(error.message)}</td></tr>`;
      $("salesSummary").textContent = "Datos no disponibles";
      $("salesPag").replaceChildren();
    }
  }

  function resetPage() { page = 1; load(); }
  $("searchSale").oninput = () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(resetPage, 250);
  };
  $("filterProd").onchange = $("period").onchange = resetPage;
  $("refreshSales").onclick = () => { facets = true; load(); };
  $("sortSales").onclick = event => {
    dir = dir === "asc" ? "desc" : "asc";
    event.target.closest("th").setAttribute("aria-sort", dir === "asc" ? "ascending" : "descending");
    resetPage();
  };
  $("btnNewSale").onclick = () => modal.showModal();
  $("btnCloseSale").onclick = $("btnCancelSale").onclick = () => modal.close();
  withSubmit($("saleForm"), async () => {
    const payload = {
      telegramId: $("sfId").value.trim(), username: $("sfUser").value.trim().replace(/^@/, ""),
      email: $("sfEmail").value.trim(), products: $("sfProds").value.split(",").map(value => value.trim()).filter(Boolean),
      creditsUsed: Number($("sfUsed").value), creditsRemaining: Number($("sfRest").value)
    };
    await apiFetch("/api/sales", { method: "POST", body: JSON.stringify(payload) });
    modal.close();
    $("saleForm").reset();
    showToast("Venta guardada");
    facets = true;
    resetPage();
  });
  return load;
}
