import { apiFetch } from "/assets/shared.js";

export function mount(main) {
  const $ = id => main.querySelector("#" + id);
  const ids = { paid: "kpiPaid", free: "kpiFree", expired: "kpiExpired", total: "kpiTotal" };
  const groups = [["paid", "Pago activo"], ["free", "Gratuito"], ["expired", "Vencido"]];
  return async () => {
    const [users, sales] = await Promise.allSettled([
      apiFetch("/api/users?summary=1"), apiFetch("/api/sales?summary=1")
    ]);
    if (users.status === "fulfilled") {
      const { stats } = users.value;
      for (const [key, id] of Object.entries(ids)) $(id).textContent = stats[key];
      $("distribution").innerHTML = groups.map(([key]) =>
        `<span class="seg-${key}" style="width:${stats.total ? stats[key] / stats.total * 100 : 0}%"></span>`
      ).join("");
      $("distributionLegend").innerHTML = groups.map(([key, label]) =>
        `<div><span class="dot seg-${key}"></span>${label}<strong>${stats[key]} · ${stats.total ? Math.round(stats[key] / stats.total * 100) : 0}%</strong></div>`
      ).join("");
      $("sumCredits").textContent = stats.sumCredits;
      $("lastSync").textContent = new Date().toLocaleTimeString("es");
    } else {
      for (const id of Object.values(ids)) $(id).textContent = "—";
      $("distribution").replaceChildren();
      $("distributionLegend").textContent = "No se pudieron cargar los usuarios.";
      $("sumCredits").textContent = "—";
      $("lastSync").textContent = "—";
    }
    $("sumSales").textContent = sales.status === "fulfilled" ? sales.value.total : "No disponible";
  };
}
