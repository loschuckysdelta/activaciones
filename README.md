# Panel de Bot de Activaciones

Panel de administración de usuarios, saldos y ventas para el bot existente. Usa las colecciones `users`, `sales` y `products` de MongoDB. Los descuentos con clave de idempotencia se registran en `balance_deductions`. La navegación entre secciones es dinámica. La interfaz de Productos se retiró. Su API y los productos registrados siguen disponibles.

## Configuración

Requiere Node.js 24.x. Vercel usa esa versión mayor según el campo `engines.node`. En local, copia `.env.example` a `.env` y ejecuta `npm ci`, `npm run db:indexes` y `npm run dev`. El servidor local usa `http://127.0.0.1:3000` y admite las variables `HOST` y `PORT`. En Vercel, conserva las funciones del directorio `api` y define las variables en el entorno del proyecto.

| Variable | Uso |
| --- | --- |
| `MONGODB_URI` | Conexión a MongoDB. Los descuentos idempotentes requieren transacciones, disponibles en Atlas y conjuntos de réplicas. |
| `MONGODB_DB` | Base de datos existente. Valor predeterminado `telegram_bot`. |

Solo `MONGODB_URI` es obligatoria. El panel y las APIs aceptan acceso directo. En un despliegue público, cualquiera con la URL podrá consultar usuarios y modificar saldos. Para reintentos de consumos, el bot puede reutilizar el mismo `Idempotency-Key` por operación.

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
