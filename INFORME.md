# Informe de entrega

## Cambios

- Se actualizó la identidad del panel, el acceso administrativo, el menú, las tarjetas, los controles, las tablas y los diálogos. El menú y el punto de estado son compartidos por Inicio, Usuarios, Historial y APIs.
- Usuarios tiene seis contadores interactivos de MongoDB, búsqueda, ordenación, paginación de diez, edición y ajustes de días o créditos. El Historial mantiene búsqueda, filtros, ordenación y registro de ventas. La interfaz de Productos se retiró y sus rutas API y datos históricos se conservaron.
- La API usa un cliente MongoDB reutilizable, resúmenes y paginación desde el servidor. Los descuentos son atómicos. Las solicitudes de consumo que incluyen `Idempotency-Key` conservan un comprobante para reintentos. Los días se calculan a partir de una fecha de vencimiento persistente.
- Se añadió autenticación para el panel y el bot. Se actualizó el driver a MongoDB 7.10.1 y la auditoría de npm terminó con cero vulnerabilidades reportadas.

## Pruebas

- Pruebas de integración HTTP con MongoDB 7.0.28 en un conjunto de réplicas local, con una base aislada. Se comprobaron las rutas originales y las de sesión y salud, los seis filtros, la paginación, la conservación del historial, los descuentos concurrentes y los reintentos con una misma clave.
- Para simular el transcurso del tiempo se variaron las fechas en la base aislada. Las APIs devolvieron 30, 29, 28, 27 y cero días. También se verificó la inicialización persistente de registros sin fecha y la protección de ediciones concurrentes.
- Chromium a escala 100 % en escritorio, tableta y móvil. Se revisaron las cuatro secciones en 1440 × 900, 1024 × 768, 768 × 1024, 390 × 844 y 320 × 700. Se comprobó el desplazamiento de tablas dentro de su contenedor, el acceso, los formularios, el botón Atrás, la navegación sin recarga y la actualización de un saldo después de un consumo externo.
- Se reinició MongoDB en la instancia de pruebas. El endpoint de salud devolvió 503 durante la caída y 200 tras la recuperación. La fecha de vencimiento, el saldo y el comprobante idempotente se conservaron.
- Se revisó la sintaxis de los módulos JavaScript y la integridad del ZIP.

## Rendimiento

Misma base local con 10 000 usuarios y 5000 ventas. Veinte muestras HTTP calientes por versión, alternando el ZIP original y el panel actualizado. Se midió el tiempo hasta recibir el cuerpo completo de las solicitudes iniciales de cada sección. Las cifras corresponden a la API local.

| Sección | Mediana antes → después | P95 antes → después | Bytes antes → después |
| --- | ---: | ---: | ---: |
| Usuarios | 61,10 → 30,46 ms | 145,60 → 36,01 ms | 1 857 901 → 1 955 |
| Inicio | 61,48 → 21,00 ms | 75,55 → 31,25 ms | 1 922 900 → 155 |
| Historial | 3,96 → 4,53 ms | 5,43 → 5,47 ms | 64 999 → 2 342 |

Historial devuelve diez registros iniciales y las opciones de filtro obtenidas de la colección. El ZIP original devolvía hasta 300 registros en la carga inicial.

## Pendientes de producción

El ZIP incluía el código y no contenía las capturas mencionadas. El diseño se basó en la estructura existente y los requisitos del encargo. Las verificaciones se ejecutaron en Cloud con una base aislada. Quedan por validar el despliegue en Vercel, el MongoDB de producción y el bot real. La puesta en servicio requiere configurar las variables, preparar los índices y añadir el encabezado Bearer al bot. Para que sus reintentos sean idempotentes, el bot debe enviar la misma clave por cada operación lógica. Consulta [la configuración](README.md) y [los contratos](API.md).
