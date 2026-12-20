# Panel de Bot de Activaciones

Panel de administración de usuarios, saldos y ventas para el bot existente. Usa las colecciones `users`, `sales` y `products` de MongoDB. Los descuentos con clave de idempotencia se registran en `balance_deductions`. La navegación conserva la sesión y la interfaz de Productos se retiró. Su API y los productos registrados siguen disponibles.

## Configuración

Requiere Node.js 24.x. Vercel usa esa versión mayor según el campo `engines.node`. En local, copia `.env.example` a `.env` y ejecuta `npm ci`, `npm run db:indexes` y `npm run dev`. El servidor local usa `http://127.0.0.1:3000` y admite las variables `HOST` y `PORT`. En Vercel, conserva las funciones del directorio `api` y define las variables en el entorno del proyecto.

| Variable | Uso |
| --- | --- |
| `MONGODB_URI` | Conexión a MongoDB. Los descuentos idempotentes requieren transacciones, disponibles en Atlas y conjuntos de réplicas. |
| `MONGODB_DB` | Base de datos existente. Valor predeterminado `telegram_bot`. |
| `PANEL_PASSWORD` | Contraseña administrativa aleatoria y exclusiva. La sesión vence después de ocho horas. |
| `BOT_API_TOKEN` | Token aleatorio e independiente para el bot. Se envía como `Authorization: Bearer <token>`. |
| `PANEL_ORIGIN` | Origen público exacto si un proxy cambia el encabezado Host. |

Configura el token en el bot antes de activar el nuevo panel. Se conservan las rutas y el formato de las solicitudes existentes. Para reintentos de consumos, el bot debe reutilizar el mismo `Idempotency-Key` de la operación. Usa el gestor de secretos del despliegue y HTTPS. Si el panel es público, aplica límites de frecuencia a los intentos de inicio de sesión en el proxy o en Vercel.

`npm run db:indexes` crea índices y comprueba IDs duplicados antes del índice único de Telegram. Ejecútalo antes de admitir tráfico. Si detecta duplicados, detiene la creación del índice y conserva todos los registros.

## Saldos

- Los créditos son independientes de los días. Cada descuento comprueba el importe y actualiza el saldo de forma atómica. La respuesta devuelve el saldo resultante.
- La fecha `daysExpiresAt` se guarda en MongoDB. Las APIs calculan los días restantes redondeando hacia arriba por intervalos de 24 horas. El saldo llega a cero al vencer y se conserva la fecha para distinguir los vencidos de los gratuitos. Toda integración que consulte directamente MongoDB debe usar esa fecha para calcular el saldo vigente.
- Para registros antiguos con días positivos y sin fecha válida, la primera consulta que los sincroniza establece una referencia persistente con los días registrados. Si la fecha histórica ya se perdió y el saldo es cero, la fecha de vencimiento original no puede recuperarse.
- Los cambios hechos desde el panel se consultan al terminar la operación. Mientras la pestaña de Usuarios o Inicio está visible, el panel consulta los cambios del bot cada 15 segundos. Ante errores, la tabla y los saldos dejan de mostrar valores anteriores. El indicador de conexión consulta el servidor cada 30 segundos y al volver a la pestaña.
- Las respuestas con datos administrativos llevan `Cache-Control: no-store`. Las vistas estáticas se reutilizan durante la navegación.

## Documentación y pruebas

- [Contrato de las APIs](API.md)
- [Resultados y alcance de las pruebas](INFORME.md)

La prueba de integración requiere el servidor apuntando a una instancia de pruebas con transacciones. Usa una base aislada llamada `activaciones_qa`, `activaciones_test` o uno de esos nombres seguido de un sufijo alfanumérico separado por un guion bajo. Configura `TEST_URL` si el servidor usa un puerto distinto de 3000 y ejecuta `npm test`. La prueba escribe registros aislados en esa base.
