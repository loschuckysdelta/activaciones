# LosChuckys · Panel de Activaciones y API (MongoDB + Vercel)

Panel administrativo completo en modo oscuro/claro sin requerir API Key en el frontend (usa únicamente las variables de entorno `MONGODB_URI` y `MONGODB_DB` configuradas en Vercel).

## Variables de entorno en Vercel

```env
MONGODB_URI=mongodb+srv://USUARIO:CLAVE@cluster.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=telegram_bot
```

## Endpoints disponibles

- `GET /api/users` — Lista de usuarios (hasta 200 recientes) con días sincronizados y fecha de registro (`createdAt`).
- `GET /api/user?id=123456789` — Consulta un usuario específico por su ID de Telegram.
- `POST /api/register` — Registra o actualiza un usuario (`telegramId`, `username`).
- `POST /api/add_user` — Crea o actualiza un usuario con saldo inicial (`telegramId`, `username`, `credits`, `days`).
- `POST /api/add_credits` — Suma créditos (`telegramId`, `amount`).
- `POST /api/deduct_credits` — Descuenta créditos de forma atómica (`telegramId`, `amount`).
- `POST /api/add_days` — Suma días de suscripción (`telegramId`, `amount`).
- `POST /api/deduct_days` — Descuenta días de suscripción (`telegramId`, `amount`).
- `POST /api/increment` — Suma `credits` o `days` (`telegramId`, `type`, `amount`).
- `POST /api/set` — Fija cantidad exacta de `credits` o `days` (`telegramId`, `type`, `amount`).
- `GET /api/sales` — Obtiene el historial de activaciones/ventas desde MongoDB (colección `sales`).
- `POST /api/sales` — Registra una nueva activación de licencia en el historial.
