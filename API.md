# API del Panel de Bot de Activaciones

Las rutas existentes conservan sus métodos y campos. Las peticiones del bot usan `Authorization: Bearer <token>`. Las operaciones con cuerpo usan `Content-Type: application/json`. La pestaña **APIs** incluye un probador autenticado y ejemplos.

## Solicitudes y respuestas

Los ejemplos usan valores de plantilla. La respuesta real puede incluir campos adicionales como `message`, `createdAt` o `updatedAt`.

| Método y ruta | Consulta o cuerpo de ejemplo | Respuesta abreviada |
| --- | --- | --- |
| `GET /api/users` | Sin parámetros | `{"success":true,"users":[{"telegramId":"<ID>","credits":15,"days":0}]}` |
| `GET /api/users?page=1` | `category=credits&q=<usuario>&sort=credits&dir=desc` | `{"success":true,"users":[],"total":0,"stats":{"total":0,"paid":0,"free":0,"expired":0,"credits":0,"days":0,"sumCredits":0}}` |
| `GET /api/users?summary=1` | Sin cuerpo | `{"success":true,"stats":{"total":0,"paid":0,"free":0,"expired":0,"credits":0,"days":0,"sumCredits":0}}` |
| `GET /api/user?id=<ID>` | ID de Telegram | `{"success":true,"user":{"telegramId":"<ID>","credits":15,"days":0,"daysExpiresAt":null}}` |
| `POST /api/register` | `{"telegramId":"<ID>","username":"<usuario>"}` | `{"success":true,"user":{"telegramId":"<ID>","username":"<usuario>","credits":0,"days":0}}` |
| `POST /api/add_user` | `{"telegramId":"<ID>","username":"<usuario>","credits":15,"days":30}` | `{"success":true,"user":{"telegramId":"<ID>","credits":15,"days":30}}` |
| `POST /api/add_credits` | `{"telegramId":"<ID>","amount":5}` | `{"success":true,"user":{"credits":20}}` |
| `POST /api/deduct_credits` | `{"telegramId":"<ID>","amount":5}` | `{"success":true,"deducted":5,"user":{"credits":15}}` |
| `POST /api/add_days` | `{"telegramId":"<ID>","amount":7}` | `{"success":true,"user":{"days":37}}` |
| `POST /api/deduct_days` | `{"telegramId":"<ID>","amount":5}` | `{"success":true,"deducted":5,"user":{"days":32}}` |
| `POST /api/increment` | `{"telegramId":"<ID>","type":"credits","amount":5}` | `{"success":true,"user":{"credits":20}}` |
| `POST /api/set` | `{"telegramId":"<ID>","type":"days","amount":0}` | `{"success":true,"user":{"days":0,"daysExpiresAt":null}}` |
| `GET /api/sales` | Opcionales `page=1&product=<producto>&period=7&dir=desc&facets=1` | `{"success":true,"total":0,"sales":[]}` |
| `GET /api/sales?summary=1` | Sin cuerpo | `{"success":true,"total":0}` |
| `POST /api/sales` | `{"telegramId":"<ID>","email":"cliente@example.com","products":["<producto>"],"creditsUsed":5,"creditsRemaining":15}` | `{"success":true,"sale":{"id":"<ObjectId>","products":["<producto>"]}}` |
| `GET /api/products` | Sin cuerpo | `{"success":true,"products":[{"id":"<ObjectId>","name":"<producto>","credits":5}]}` |
| `POST /api/products` | `{"name":"<producto>","category":"","credits":5,"duration":"","description":""}` | `{"success":true,"product":{"id":"<ObjectId>","name":"<producto>"}}` |
| `DELETE /api/products?id=<ObjectId>` | ID de producto | `{"success":true,"message":"Producto eliminado"}` |
| `GET /api/health` | Sin cuerpo | `{"connected":true}`. Devuelve 503 con `connected:false` si MongoDB no responde. |
| `GET /api/session` | Cookie administrativa si existe | `{"authenticated":true}` |
| `POST /api/session` | `{"password":"<contraseña>"}` | `{"success":true}` y encabezado `Set-Cookie`. |
| `DELETE /api/session` | Cookie administrativa | `{"success":true}` y expiración de la cookie. |

`GET /api/users` sin parámetros conserva la lista completa y `GET /api/sales` sin parámetros conserva el límite de 300 del contrato original. Con `page`, cada ruta devuelve hasta 10 resultados. Las categorías de usuarios son `total`, `paid`, `free`, `expired`, `credits` y `days`. `stats` es global. `total` de la página refleja los filtros. Los filtros opcionales de la vista Usuarios incluyen `version=pago|gratis` y `status=paid|free|expired`. Las ventas admiten `q`, `period=1|7|30` y `facets=1` para obtener `productOptions`.

`add_user` admite `patch:true` para cambiar solo los campos presentes y `expected` para comprobar los valores previos de esos campos. Para los días, la comprobación usa `expected.daysExpiresAt`. Un cambio concurrente devuelve 409.

## Consumos con reintentos

```bash
curl -X POST "$PANEL_URL/api/deduct_credits" \
  -H "Authorization: Bearer $BOT_API_TOKEN" \
  -H "Idempotency-Key: $ID_OPERACION" \
  -H "Content-Type: application/json" \
  -d '{"telegramId":"<ID>","amount":5}'
```

Reutiliza una clave estable de 1 a 128 caracteres por operación lógica al reintentar cualquiera de los dos descuentos. Si el primer descuento tuvo éxito, el servidor devuelve el comprobante original y no vuelve a descontar. Consulta `GET /api/user` para obtener el saldo actual después de un reintento. Reutilizar una clave para el mismo usuario y tipo de saldo con otro importe devuelve 409. Los clientes antiguos pueden omitir la clave y conservan el descuento atómico, pero dos solicitudes equivalentes sin clave se procesan como dos operaciones independientes.

Los errores comunes son 400 para argumentos inválidos, 401 para credenciales inválidas, 404 para usuario inexistente, 405 para método incorrecto, 409 para saldo insuficiente o conflicto, y 500 para un error interno. El historial registra ventas. El descuento se ejecuta mediante la ruta de consumo correspondiente.
