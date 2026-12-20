import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";

// Ejecutar contra una base aislada y el servidor local configurado con esa misma base.
const { MONGODB_URI, MONGODB_DB, BOT_API_TOKEN, PANEL_PASSWORD } = process.env;
assert.match(MONGODB_DB ?? "", /^(activaciones_qa|activaciones_test)(_[a-z0-9]+)?$/);
for (const value of [MONGODB_URI, BOT_API_TOKEN, PANEL_PASSWORD]) assert.ok(value);
const base = process.env.TEST_URL || "http://127.0.0.1:3000";
const client = new MongoClient(MONGODB_URI);
const db = client.db(MONGODB_DB);
const users = db.collection("users");
const prefix = "qa-" + randomUUID().slice(0, 8);
const telegramId = prefix + "-account";
const bearer = { Authorization: "Bearer " + BOT_API_TOKEN };
const DAY = 86_400_000;

async function request(path, { method = "GET", body, headers = bearer } = {}, expected = 200) {
  const response = await fetch(base + "/api/" + path, {
    method, headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const json = await response.json();
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(json)}`);
  assert.match(response.headers.get("cache-control"), /no-store/);
  return { json, response };
}
const post = (path, body, expected, headers = bearer) => request(path, { method: "POST", body, headers }, expected);
try {
  await request("users", { headers: {} }, 401);
  await request("health");
  await post("session", { password: "incorrecta" }, 401, {});
  const login = await post("session", { password: PANEL_PASSWORD }, 200, {});
  assert.match(login.response.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  const cookieHeaders = { Cookie: login.response.headers.get("set-cookie").split(";")[0] };
  assert.equal((await request("session", { headers: cookieHeaders })).json.authenticated, true);
  await post("register", { telegramId }, 401, { Origin: "https://example.com", ...cookieHeaders });
  await request("session", { method: "DELETE", headers: cookieHeaders });

  await post("register", { telegramId, username: "@original" });
  await post("add_user", { telegramId, username: "ejemplo", credits: 20, days: 30 });
  await post("add_credits", { telegramId, amount: 5 });
  await post("increment", { telegramId, type: "credits", amount: 3 });
  assert.equal((await request("user?id=" + telegramId)).json.user.credits, 28);
  const key = randomUUID();
  const headers = { ...bearer, "Idempotency-Key": key };
  await Promise.all(Array.from({ length: 8 }, () => post("deduct_credits", { telegramId, amount: 6 }, 200, headers)));
  await post("deduct_credits", { telegramId, amount: 7 }, 409, headers);
  assert.equal((await request("user?id=" + telegramId)).json.user.credits, 22);
  await post("deduct_credits", { telegramId, amount: 100 }, 409);
  await post("deduct_credits", { telegramId, amount: -1 }, 400);
  await post("set", { telegramId, type: "credits", amount: 1 });
  const requests = await Promise.all(Array.from({ length: 6 }, () => fetch(base + "/api/deduct_credits", {
    method: "POST", headers: { ...bearer, "Content-Type": "application/json" },
    body: JSON.stringify({ telegramId, amount: 1 })
  })));
  assert.deepEqual(requests.map(item => item.status).sort(), [200, 409, 409, 409, 409, 409]);
  assert.equal((await request("user?id=" + telegramId)).json.user.credits, 0);

  await post("add_days", { telegramId, amount: 2 });
  await post("increment", { telegramId, type: "days", amount: 1 });
  const dayKey = { ...bearer, "Idempotency-Key": randomUUID() };
  await Promise.all(Array.from({ length: 5 }, () => post("deduct_days", { telegramId, amount: 2 }, 200, dayKey)));
  assert.equal((await request("user?id=" + telegramId)).json.user.days, 31);
  await post("set", { telegramId, type: "days", amount: 1 });
  const dayResults = await Promise.all(Array.from({ length: 4 }, () => fetch(base + "/api/deduct_days", {
    method: "POST", headers: { ...bearer, "Content-Type": "application/json" },
    body: JSON.stringify({ telegramId, amount: 1 })
  })));
  assert.deepEqual(dayResults.map(item => item.status).sort(), [200, 409, 409, 409]);
  assert.equal((await request("user?id=" + telegramId)).json.user.days, 0);
  for (const expected of [30, 29, 28, 27, 0]) {
    await users.updateOne({ telegramId }, { $set: { days: 123, daysExpiresAt: new Date(Date.now() + expected * DAY - 5000) } });
    assert.equal((await request("user?id=" + telegramId)).json.user.days, expected);
  }
  const legacyId = prefix + "-legacy";
  await users.insertOne({ telegramId: legacyId, username: "legacy", days: 3, credits: 1 });
  await request("users?page=1&category=days&q=" + legacyId);
  const legacy = await users.findOne({ telegramId: legacyId });
  assert.ok(legacy.daysExpiresAt instanceof Date);
  assert.equal((await request("user?id=" + legacyId)).json.user.days, 3);
  await post("add_user", { telegramId: legacyId, patch: true, username: "renombrado", expected: { username: "legacy" } });
  assert.equal((await users.findOne({ telegramId: legacyId })).daysExpiresAt.getTime(), legacy.daysExpiresAt.getTime());
  await post("add_user", { telegramId: legacyId, patch: true, credits: 8, expected: { credits: 0 } }, 409);
  assert.equal((await users.findOne({ telegramId: legacyId })).credits, 1);

  await users.insertMany(Array.from({ length: 23 }, (_, index) => ({
    telegramId: `${prefix}-page-${index}`, username: `${prefix}-page`, credits: index % 2, days: 0, createdAt: new Date()
  })));
  const paged = search => request("users?" + search).then(({ json }) => json);
  const first = await paged("page=1&category=total&q=" + prefix + "-page");
  const second = await paged("page=2&category=total&q=" + prefix + "-page");
  const third = await paged("page=3&category=total&q=" + prefix + "-page");
  assert.deepEqual([first.users.length, second.users.length, third.users.length], [10, 10, 3]);
  assert.equal(new Set([...first.users, ...second.users, ...third.users].map(user => user.telegramId)).size, 23);
  assert.equal((await paged("page=1&category=credits&q=" + prefix + "-page")).total, 11);
  assert.equal((await paged("page=1&category=free&q=" + prefix + "-page")).total, 23);
  assert.equal((await paged("page=1&category=expired&q=" + telegramId)).total, 1);
  assert.equal((await paged("page=1&category=paid&q=" + legacyId)).total, 1);
  assert.equal((await paged("page=1&category=days&q=" + legacyId)).total, 1);
  assert.equal(first.stats.total, first.stats.paid + first.stats.free + first.stats.expired);
  assert.ok((await request("users")).json.users.some(user => user.telegramId === legacyId));
  assert.equal((await paged("page=1&q=%5B")).total, 0);

  const product = (await post("products", { name: prefix, credits: 5 })).json.product;
  assert.ok((await request("products")).json.products.find(item => item.id === product.id));
  await post("sales", { telegramId, email: "test@example.com", products: [prefix], creditsUsed: 5, creditsRemaining: 0 });
  const sales = (await request("sales?page=1&facets=1&product=" + prefix)).json;
  assert.equal(sales.total, 1);
  assert.ok(sales.productOptions.includes(prefix));
  assert.ok((await request("sales")).json.sales.some(sale => sale.telegramId === telegramId));
  assert.ok((await request("sales?summary=1")).json.total >= 1);
  await request("products?id=" + product.id, { method: "DELETE" });
  assert.equal((await request("sales?page=1&product=" + prefix)).json.total, 1);
  await request("add_days", {}, 405);
  console.log("OK: contratos, autenticación, salud, concurrencia, idempotencia, vencimientos, filtros, paginación e historial.");
} finally {
  await client.close();
}
