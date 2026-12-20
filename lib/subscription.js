export const DAY_MS = 86_400_000;
export const MAX_DAYS = 1_000_000;

export function remainingDays(user, now = new Date()) {
  const expiry = user?.daysExpiresAt == null ? NaN : new Date(user.daysExpiresAt).getTime();
  return Number.isFinite(expiry)
    ? Math.max(0, Math.ceil((expiry - now.getTime()) / DAY_MS))
    : Math.max(0, Number(user?.days) || 0);
}

export function calculatedUser(user, now = new Date()) {
  if (!user) return user;
  const { days, daysExpiresAt } = user;
  const parsed = daysExpiresAt == null ? NaN : new Date(daysExpiresAt).getTime();
  const legacyDays = Math.min(MAX_DAYS, Math.max(0, Number(days) || 0));
  const expiry = Number.isFinite(parsed) ? new Date(parsed) :
    legacyDays > 0 ? new Date(now.getTime() + legacyDays * DAY_MS) : null;
  return { ...user, daysExpiresAt: expiry, days: remainingDays({ daysExpiresAt: expiry }, now) };
}

export async function syncUserDays(users, user, now = new Date()) {
  if (!user) return user;
  const calculated = calculatedUser(user, now);
  const expiry = user.daysExpiresAt == null ? NaN : new Date(user.daysExpiresAt).getTime();
  if (Number.isFinite(expiry) || !calculated.daysExpiresAt) return calculated;
  const { matchedCount } = await users.updateOne({
    _id: user._id, days: user.days, daysExpiresAt: user.daysExpiresAt ?? null
  }, { $set: { daysExpiresAt: calculated.daysExpiresAt } });
  if (matchedCount) return calculated;
  return syncUserDays(users, await users.findOne({ _id: user._id }), now);
}

export const expiryExpression = { $convert: { input: "$daysExpiresAt", to: "date", onError: null, onNull: null } };
export function effectiveExpiry(now) {
  return { $ifNull: [expiryExpression, {
    $cond: [
      { $gt: [numeric("$days"), 0] },
      { $add: [now, { $multiply: [{ $min: [MAX_DAYS, numeric("$days")] }, DAY_MS] }] },
      null
    ]
  }] };
}

export function numeric(field) {
  return { $convert: { input: field, to: "double", onError: 0, onNull: 0 } };
}

export function daysExpression(expiry, now) {
  return { $max: [0, { $ceil: { $divide: [{ $subtract: [expiry, now] }, DAY_MS] } }] };
}

export function dayUpdate(expiry, now) {
  return [
    { $set: { daysExpiresAt: expiry, updatedAt: now } },
    { $set: { days: daysExpression("$daysExpiresAt", now) } }
  ];
}

export async function addSubscriptionDays(users, telegramId, amount, now = new Date()) {
  const expiry = { $add: [{ $max: [now, effectiveExpiry(now)] }, amount * DAY_MS] };
  return users.findOneAndUpdate({ telegramId }, [
    ...dayUpdate(expiry, now),
    { $set: {
      username: { $ifNull: ["$username", ""] },
      credits: { $ifNull: ["$credits", 0] },
      createdAt: { $ifNull: ["$createdAt", now] }
    } }
  ], { upsert: true, returnDocument: "after" });
}

export async function setSubscriptionDays(users, telegramId, amount, now = new Date()) {
  const daysExpiresAt = amount > 0 ? new Date(now.getTime() + amount * DAY_MS) : null;
  return users.findOneAndUpdate({ telegramId }, {
    $setOnInsert: { username: "", credits: 0, createdAt: now },
    $set: { days: amount, daysExpiresAt, updatedAt: now }
  }, { upsert: true, returnDocument: "after" });
}
