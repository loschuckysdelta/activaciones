# LOS CHUCKYS DELTA · Panel Administrativo Modular (100% API MongoDB)

Panel administrativo con archivos HTML separados por sección, sin imágenes externas y sin datos falsos/quemados (todo se lee y guarda directamente en MongoDB mediante `/api/*`).

## Variables de entorno en Vercel
- `MONGODB_URI`
- `MONGODB_DB` (por defecto `telegram_bot`)

## Cambios v6
- Estados exclusivos: pago activo, gratuito y vencido. Los vencimientos se conservan para futuras consultas. Registros históricos cuya fecha ya fue eliminada no se pueden distinguir de gratuitos sin historial externo.
- Usuarios sin límite artificial de 200; para bases grandes conviene paginación del servidor.
- Inicio en la raíz, resumen visual y errores de ventas diferenciados de cero ventas.
- IMPORTANTE: la autenticación original es un stub que permite cualquier petición. No desplegar públicamente sin proteger el panel y las rutas API mediante autenticación real. No se modificó el contrato de autenticación existente.
