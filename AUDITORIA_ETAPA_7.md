# Contractor ERP · Auditoría técnica de la etapa 7

**15 de diciembre de 2026 · America/Santiago · Revisión local**

## Dictamen

**Recomiendo aplazar la puesta en producción.** La aplicación completó el flujo comercial y se pudo restaurar con sus documentos. El principal bloqueo es la integridad de las escrituras simultáneas. En PostgreSQL quedó una factura pagada con una nota de crédito después de que la API aceptara tanto el pago como la anulación. También se duplicaron gastos y se perdieron cambios de presupuesto. Basta con dos ventanas de un mismo administrador.

1. Proteger en NestJS las transiciones de factura, las ediciones de colecciones completas y la unicidad de las obligaciones. Revisar los registros incompatibles antes de agregar restricciones.
2. Acordar el tratamiento de los documentos sin SII, las correcciones históricas, la identificación de servicios y la conservación de adjuntos. El informe incluye preguntas al final.
3. Asegurar persistencia documental y transporte cifrado, automatizar respaldos y repetir la restauración en el alojamiento elegido. La copia local de ensayo funcionó.
4. Mantener las correcciones de React comprobadas aquí. La lectura previa de un registro reduce el riesgo de confirmar datos antiguos. Solo el servidor puede garantizar que dos escrituras incompatibles no prosperen.

**Rectificación sobre JWT.** El aviso inicial sobre renovación después de cambiar contraseña correspondía a la revisión anterior `e3e48fa`. **Queda resuelto en `9a0b878`** con la tercera migración. Probé el token original y dos renovaciones anteriores al cambio. Los tres recibieron 401 tanto al consultar clientes como en `/auth/check-status`. No se emitió otro token a partir del revocado. Se conservó el acceso al iniciar sesión con la nueva clave. No se necesita otra implementación de revocación por cambio de contraseña.

## Alcance y método

| Identificador | Fuente examinada | Alcance |
|---|---|---|
| FE | `contractor-erp-frontend`, base `f8e99a8` y árbol local | React, Vite, TypeScript estricto, Axios, TanStack Query, rutas, formularios, estilos, pruebas, manifiesto y lockfile. Se conservaron los cambios previos del propietario en `context/AuthContext.tsx` y `context/auth-context.ts` sobre cierre y cambio de contraseña. |
| API | `../contractor-erp-api`, revisión local `9a0b878`, rama main | NestJS, controladores, servicios, DTO, entidades, TypeORM, tres migraciones, configuración, Docker, README, dependencias y suites. Se trabajó con una copia aislada del código actual. Sin cambios en el repositorio del backend. |
| Prototipo | `../contractor-erp-react/src/pages` | Referencia de composición y controles de las siete pantallas. Comparación del código con la aplicación real en Edge. Sin modificaciones. |

Las ubicaciones se expresan respecto del proyecto indicado. Las líneas corresponden a esta revisión. **Reproducido** significa que se observó el resultado en el ensayo. **Simulado** identifica una respuesta o retraso introducido deliberadamente. **Inspección** identifica un hecho del código y distingue sus consecuencias potenciales. **Decisión** señala cuándo la valoración depende del propietario. Las medidas propuestas para API, PostgreSQL o infraestructura siguen pendientes.

Usé datos ficticios, cuentas generadas, NestJS real y PostgreSQL 16 efímero. Las pruebas del navegador usaron la compilación de producción, con el tráfico de API redirigido localmente al servidor de ensayo. Las comprobaciones de cabeceras y CORS se hicieron directamente contra NestJS. Se construyó la imagen local, sin publicarla. No se consultó la base de la empresa, no se usaron credenciales reales y no se eliminaron documentos ajenos al ensayo.

## Hallazgos de integridad y concurrencia

### C1 · Crítico · Pago y anulación incompatibles aceptados

**Reproducido en API.** `src/invoices/invoices.service.ts:185-293,339-363`, `src/reports/reports.service.ts:234-301,309-365`. Sobre una pendiente se enviaron a la vez un pago y una anulación con nota válida, alternando el orden en tres facturas. Los tres pares respondieron 200 y 200. En un caso quedó `PAID` con `paid_at` y nota 8302. Las otras dos quedaron anuladas con pago previo. La combinación pagada con nota contradice la propia validación. El cobro cuenta y la nota no se descuenta al depender de `CANCELLED`.

**Solución mínima para ambos.** Leer, validar y actualizar la misma fila en una transacción, exigiendo una versión esperada en la escritura. Rechazar el cambio desactualizado con 409 y pedir recarga. Si se usa bloqueo de fila, releer el estado bajo el bloqueo y comprobar también la versión que vio el usuario. Una transacción sin esa condición aún puede aceptar una anulación posterior al pago. Auditar primero las notas incompatibles, sin corregirlas automáticamente. **Decisión** independiente para anular un pago ya registrado, pregunta 2. Impedir estados contradictorios es técnico.

### C2 · Crítico · Pérdida de partidas y asignaciones

**Reproducido en API y FE.** `src/projects/projects.service.ts:136-204`, `src/materials/materials.service.ts:148-225`. Abrir dos editores, cambiar la misma descripción o título y guardar ambos. Dos PATCH recibieron 200 y quedó solo un título. En tres pares de sustituciones de partidas se conservó únicamente una de las dos versiones. La compra compartida también terminó con un solo juego de asignaciones tras dos éxitos. El reemplazo de partidas por sí solo dejó intacto `projects.updated_at`.

**Solución mínima para ambos.** La ficha de React ya comprueba los datos originales antes de guardar. En el servidor, condicionar la escritura del padre a su versión e incrementarla también al sustituir los hijos, dentro de la misma transacción. Aplicar primero a presupuestos y compras. Devolver 409 antes de borrar partidas ajenas al cambio. **Decisión** técnica. No se precisa combinar automáticamente dos ediciones.

### C3 · Crítico · Doble contabilización de una obligación

**Reproducido en API.** `src/debts/debts.service.ts:27-62,110-164` y `src/database/migrations/1797278184130-InitialSchema.ts`, tabla `debts`. Enviar dos altas simultáneas de LUZ con igual cuenta, período y proveedor. En cinco pares con cuentas distintas por par se obtuvieron diez respuestas 201. La consulta previa admite carreras. En secuencia, el duplicado devuelve 409. Un gasto repetido infla el pendiente y podría pagarse dos veces.

**Solución mínima para API y BD.** Acordar la clave con el propietario, listar colisiones para revisión y aplicar un índice único parcial, excluyendo `OTRO` si se conserva su excepción. Normalizar vacíos y considerar iguales los nulos cuando corresponda. Traducir la violación de unicidad a 409 tanto al crear como al editar. PostgreSQL 16 admite índices parciales y `NULLS NOT DISTINCT`, según [CREATE INDEX](https://www.postgresql.org/docs/16/sql-createindex.html). **Decisión** sobre la clave, pregunta 3. No fusionar ni eliminar datos automáticamente.

### Hallazgos adicionales de negocio y cálculo

| ID y gravedad | Ubicación | Reproducción y consecuencia | Solución mínima, capa y decisión |
|---|---|---|---|
| A1 · Alto | API `src/debts/debts.service.ts:31-44,115-142` | **Reproducido.** Cambiar de proveedor manteniendo LUZ, período y cuenta devuelve 409. Con dos cuentas vacías ocurre lo mismo. Un PATCH que coincide también da 409. Dos altas `OTRO` dan 201. Bloquea dos obligaciones legítimas cuando los proveedores comparten numeración o ninguno informa cuenta. | API, BD y texto de conflicto de FE. Si se aprueba, incluir proveedor normalizado en la comparación y en el índice de C3, incluso al cambiar solo el proveedor. Decisión 3. |
| A2 · Alto | API `src/debts/debts.service.ts:47-59,144-159`, FE `components/debts/model.ts:48` | **Reproducido.** POST con `is_paid=false` y fecha conserva la fecha. PATCH solo a falso mantiene la anterior. Al pagar después sin fecha se reutilizó el 05-11 en vez del 15-12. Enviar falso y `paid_at=null` sí limpia. El reporte usa el booleano, pero el historial resulta contradictorio. | API y BD. Forzar nulo cuando quede pendiente, usar la fecha anterior solo si ya estaba pagada y, al pasar a pagada, usar la informada o el día de Santiago. Tras revisar filas existentes, agregar un CHECK de equivalencia. Técnica. |
| A3 · Alto, condicionado | API `src/invoices/invoices.service.ts:185-233,268-293` y `src/reports/reports.service.ts:234-365` | **Reproducido.** Editar una factura pagada cambió emisión, IVA y pago de meses anteriores. Refechar la nota de una anulada devolvió 200 y desplazó la deducción. Ver cifras más abajo. Si un informe se trata como cierre, ya no es reproducible. | Ambos. Decisión 2. Si se necesitan cifras cerradas, restringir campos sensibles y registrar motivo y fecha de corrección. Si se desea historia recalculada, avisarlo de forma explícita. |
| A4 · Alto, condicionado | API `src/reports/reports.service.ts:57-110,128-171,176-210,234-365` y `src/invoices/invoices.service.ts:37-104,296-314` | **Reproducido.** Omitir SII no excluye el documento de emisión, cartera, cobro ni IVA. Si es borrador, se sobreestiman saldos. | Ambos. Decisión 1. Si es borrador, diferenciarlo expresamente y aplicar el mismo criterio en los reportes, cobro y transición. No deducir su significado solo por ausencia de número. |
| M1 · Medio | API `src/materials/materials.service.ts:244-264` y `src/database/migrations/1797280876087-AuditHardening.ts:15` | **Reproducido.** Dos compras idénticas sin RUT dieron 201 y 201. Con RUT la repetición dio 409. Posible duplicación de costo e IVA. | Ambos. Decisión 4. Advertir coincidencias sin RUT o exigirlo en las clases de documento acordadas. Evitar identificar a todos los proveedores desconocidos como uno solo. |
| M2 · Medio | FE `components/projects/budget.ts:61-72`, API `src/projects/projects.service.ts:220-236` | **Reproducido.** `0,29 × $50` equivale exactamente a $14,50. El producto binario queda por debajo de la mitad. Se mostró/calculó $14, la API aceptó $14 con 201 y rechazó $15 con 400. | Ambos en la misma entrega. Operar con cantidad en centésimas y redondear pesos al final con aritmética entera segura. Añadir pruebas de mitades y límites. Técnica para mantener redondeo al peso más cercano. Cambiar solo React rompería el contrato. |
| M3 · Medio | API `src/projects/dto/create-project.dto.ts:42-44`, `src/invoices/dto/create-invoice.dto.ts:39-51`, `src/debts/dto/create-debt.dto.ts:34-41` | **Reproducido.** Al enviar el 30-02-2026 como fecha de proyecto, emisión o vencimiento de deuda se obtuvieron tres altas 201 fechadas el 02-03. Puede cambiar el mes del reporte. | API. Validar la fecha civil original antes de convertir a Date, incluidos PATCH y fechas opcionales. Extender la prueba a compra y nota, que no se ensayaron directamente con ese día inválido. Técnica. |
| M4 · Medio, condicionado | API `src/invoices/invoices.service.ts:215-231,268-275,319-333` | **Reproducido.** Factura emitida el 01-12 aceptó pago el 23-11 con 200. El cobro figura antes de emitir. | Ambos. Decisión 2. Aceptar anticipos expresamente o rechazar la fecha anterior a la emisión. |

### Cómo cambian los informes

Ensayo independiente con una cuota sin número SII. Se muestran las contribuciones de esa factura, en CLP. Los totales de otras facturas del ensayo se mantuvieron separados.

| Operación | Emitido en octubre | IVA débito de octubre | Cobrado en noviembre | Efecto adicional |
|---|---:|---:|---:|---|
| Pendiente del 01-10 por $100.000 netos | $119.000 | $19.000 | $0 | $119.000 vencidos, incluidos en el total por cobrar y en la ficha del proyecto |
| Pago del 11-11 | $119.000 | $19.000 | $119.000 | Sale de pendientes |
| Corrección posterior a $200.000 netos | $238.000 | $38.000 | $238.000 | Reescribe los importes consultados de octubre y noviembre |
| Anulación con nota de diciembre | $0 | $38.000 | $0 | Conserva `paid_at`, descuenta $38.000 de IVA en diciembre |
| Trasladar la nota al 06-11 | $0 | $38.000 | $0 | La deducción pasó de diciembre a noviembre |

El dashboard excluye anuladas al calcular emitido y suma solo `PAID` por fecha de pago. El informe tributario toma las emisiones del mes, incluidas las posteriormente anuladas, y descuenta notas en su propia fecha. Las compras solo aportan IVA crédito si son de tipo factura. El saldo es una estimación administrativa. Una nota no registra por sí sola una devolución de efectivo. Los informes reconstruyen el pasado desde el estado actual. Esa limitación requiere acuerdo administrativo. El redondeo M2 y los estados incompatibles C1 y A2 son defectos técnicos independientes.

## Documentos, seguridad y configuración

| ID y gravedad | Ubicación | Evidencia, reproducción y consecuencia | Medida mínima, capa y decisión |
|---|---|---|---|
| A5 · Alto | API `src/files/files.service.ts:27,40-118`, `src/files/files.controller.ts:56-81`, `Dockerfile:14-28` | **Inspección.** Los bytes se escriben en `/app/static/uploads` dentro del contenedor. Conservar PostgreSQL y sustituir un contenedor sin disco persistente dejaría rutas sin documentos. El impacto depende del alojamiento. No se provocó una pérdida en un servicio remoto. | API e infraestructura. Volumen persistente respaldado o almacenamiento privado de objetos antes de alojar datos reales. Decisión 5 sobre conservación y presupuesto. |
| A6 · Alto | API `src/app.module.ts:24-36`, `src/config/typeorm.config.ts:7-17`, `src/config/env.validation.ts:23-43`, `src/main.ts:14-49` | **Inspección.** La conexión de ejecución y la de migración carecen de configuración explícita de TLS para PostgreSQL. Nest escucha HTTP. HSTS estuvo presente, pero el ensayo fue en loopback. Un traslado directo a una red pública no garantiza el cifrado. | Infraestructura y API. Terminar HTTPS con certificado válido, limitar el acceso a la base y proporcionar CA y verificación del servidor a ambos clientes de PostgreSQL. Probar conexión correcta y rechazo de un certificado no confiable. [Configuración SSL de node-postgres](https://node-postgres.com/features/ssl). Técnica. |
| A7 · Alto | API `src/config/env.validation.ts:13-21,33-37`, `src/auth/auth.service.ts:37-62`, `src/auth/dto/login-user.dto.ts:8-12` | **Reproducido dos veces en la imagen.** Base vacía con clave inicial sintética de 58 caracteres. Arranque exitoso, login 400 por máximo de 50. Una nueva base con 32 caracteres dio 201. Cambiar la variable al reiniciar no actualiza una cuenta ya creada. | API. Aplicar el mismo límite en configuración antes de sembrar el administrador. Hasta entonces usar una clave aleatoria robusta de 8 a 50 caracteres compatible con el DTO. Técnica. |
| M5 · Medio | API `src/projects/projects.service.ts:207`, `src/materials/materials.service.ts:231`, `src/invoices/invoices.service.ts:296`, `src/debts/debts.service.ts:173`, `src/files/files.service.ts:76-118,197-215` | **Reproducido.** Tras adjuntar y eliminar cada tipo de registro, consulta del registro 404 y descarga con JWT 200. El documento retenido sigue disponible para quien tenga la ruta y una cuenta válida. El reemplazo simultáneo también puede dejar archivos sin referencia. | API. Comprobar referencia vigente o permiso de archivo histórico al descargar. Inventariar sin borrar, controlar la versión al reemplazar y registrar limpiezas fallidas. Decisión 5. |
| M6 · Medio, condicionado | API `src/auth/auth.controller.ts:18-46`, `src/reports/reports.controller.ts:13`, `src/files/files.controller.ts:34` y controladores de negocio `:25-26` | **Reproducido.** Una segunda cuenta USER obtuvo 200 en clientes, proyectos, materiales, facturas, deudas, tres reportes y un PDF de la primera. Al registrar otra cuenta recibió 403. Quien tenga cuenta activa puede consultar información financiera global. | API. Mientras opere un único administrador, limitar altas. Si USER no debe ver todo, restringir solo las rutas sensibles con los roles existentes. Decisión 6. |
| M7 · Medio | FE `api/erpApi.ts:5-35` y `context/AuthContext.tsx:42-57,77-128`, API `src/auth/auth.module.ts:17-23`, `src/auth/auth.service.ts:155-188` | **Inspección y prueba.** El JWT dura 86.400 segundos. El cierre elimina la copia local. La comprobación con un token aún válido permite renovarlo. Si se copiara el token antes del cierre podría seguir usándose. El almacenamiento local es legible por scripts del mismo origen. No se demostró extracción ni XSS. | Ambos. Mantener política de contenido estricta y no registrar tokens. Si se requiere revocación al salir de todos los dispositivos, reutilizar `session_version` y explicitar el alcance. Valorar caducidad máxima si la renovación continua no es deseada. Decisión 6. [Gestión de sesiones de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). |
| B1 · Bajo | API `src/auth/auth.service.ts:62,192-200`, `src/files/files.service.ts:205-215` | **Reproducido e inspeccionado.** El registro duplicado por un administrador devuelve 400 con el detalle de PostgreSQL y el correo. El arranque anota el correo inicial y un fallo de limpieza puede dejar una ruta completa en logs. | API. Devolver un mensaje de dominio estable, usar identificadores en los logs y evitar datos personales o rutas internas cuando no sean necesarios. Técnica. |
| B2 · Bajo | FE `.env`, `.gitignore:10-14`, `.env.template`, `README.md` y `src/App.tsx:19-26` | **Inspección.** Git sigue el archivo de entorno de FE. Solo se identificó la clave pública `VITE_API_URL`. El README del frontend sigue siendo genérico. Las rutas directas `/materials` y `/tax` muestran un aviso pendiente. Compras e IVA funcionan desde ficha y dashboard. | FE. Documentar variables, rutas y ejecución. Dejar versionado el ejemplo y gestionar la configuración por entorno al preparar el despliegue. No incluir secretos en variables VITE. [Entorno y modos de Vite](https://vite.dev/guide/env-and-mode). Decidir si se mantienen los accesos directos. |
| B3 · Bajo | API `package-lock.json`, cadenas de Jest, ts-jest y CLI de Nest | **Reproducido.** `npm audit --include=dev` devuelve código 1. Hay 19 entradas moderadas y una baja por dependencias de desarrollo. El árbol de ejecución dio cero. | API. Actualizar las cadenas de desarrollo de forma compatible y repetir build, auditoría y suites. No se justifica un cambio mayor forzado. Técnica. |

### Verificaciones de seguridad que sí pasaron

- Las rutas de negocio tienen `@Auth()`. Se obtuvo 401 sin sesión en diez comprobaciones de lectura, incluidas `check-status` y descarga. También 401 en carga sin sesión y con JWT vencido al consultar deudas. El alta de usuarios exige ADMIN. No se detectó un hash en las respuestas inspeccionadas.
- `src/auth/auth.service.ts:125-188` bloquea la fila durante el cambio de clave e incrementa la versión. `src/auth/strategies/jwt.strategy.ts:23-42` valida actividad y versión. La migración `1797304599986-AddUserSessionVersion.ts:6-8` inicializa las cuentas existentes. Los JWT sin versión requieren nuevo inicio de sesión. El frontend ya tenía una función de cambio de clave en el contexto local, sin pantalla enlazada. Se ensayó el endpoint, sin añadir una pantalla.
- `src/config/api.config.ts:4-13` transforma y rechaza propiedades fuera del DTO. Asignar directamente una ruta de recibo fue rechazado con 400. `src/app.module.ts:23,48` configura el guard global de 100 solicitudes por minuto y `src/auth/auth.controller.ts:18-19` limita login a cinco por minuto. Verificar el origen de IP al instalar un proxy. La configuración de producción exige secretos, descarta ejemplos conocidos y exige al menos 32 caracteres para JWT.
- En proceso nuevo con `NODE_ENV=production`, Swagger desactivado por defecto devolvió 404. Helmet entregó CSP, HSTS y `nosniff`. El origen permitido recibió su cabecera CORS y el ajeno no la recibió. La lista predeterminada contiene orígenes locales. Reemplazarla expresamente para producción. Proteger también el hosting de React, que sirve un origen propio.
- Se revisaron filtros TypeORM, parámetros, enrutamiento de documentos, renderizado React y elaboración de enlaces y recordatorios. No se identificó interpolación directa de entradas en SQL ejecutable ni inserción de HTML crudo en la interfaz revisada. El comodín de búsqueda de clientes produce falsos positivos. No demuestra inyección SQL. Este resultado no certifica ausencia de vulnerabilidades.
- Archivos con sesión, carpeta enumerada, UUID de registro, nombre generado, `basename`, un archivo de hasta 10 MiB, MIME y firma de PDF, JPG, PNG o WEBP. El servidor transmite por flujo con `private, no-store` y `nosniff`. La firma identifica formato y no garantiza inocuidad. Para documentos no confiables, valorar descarga como adjunto y mantener almacenamiento privado según la [guía de carga de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

### Evidencia de conservación y reemplazo

| Registro eliminado en el ensayo | Consulta del registro | Archivo con sesión | Archivo sin sesión |
|---|---:|---:|---:|
| Proyecto sin relaciones bloqueantes | 404 | 200 | 401 |
| Documento de compra | 404 | 200 | 401 |
| Factura pendiente sin SII | 404 | 200 | 401 |
| Obligación de gasto o servicio | 404 | 200 | 401 |

Un PDF rechazado por firma dio 400 y el anterior siguió disponible. En un reemplazo válido individual, el anterior dio 404 y el nuevo 200. En cargas simultáneas ambas solicitudes pudieron terminar correctamente. Se observaron ejecuciones con una sola referencia y dos archivos accesibles, y otra con limpieza del anterior. El resultado depende del orden. La ruta se actualiza antes de la limpieza. No se simuló un disco lleno ni un corte de energía.

### Dependencias

| Ejecución | FE | API |
|---|---:|---:|
| `npm audit --omit=dev` | 0 | 0 |
| `npm audit --include=dev` | 0 | 20 |

Las 20 entradas incluyen dependientes de cinco avisos en el árbol de herramientas. Dos afectan a glob, por [cancelación](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) y [exclusiones](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g). Tres afectan a minimatch, por [caché](https://github.com/advisories/GHSA-3924-r96c-gp9w), [escape](https://github.com/advisories/GHSA-c859-jr93-m5j4) y [amplificación de patrones](https://github.com/advisories/GHSA-g3hv-75wg-m249). Cada uno queda fuera del árbol instalado por `npm ci --omit=dev` del contenedor final. La fase de construcción y las pruebas sí utilizan herramientas de desarrollo. Esta medición cubre los avisos conocidos por npm durante la revisión. No cubre paquetes del sistema operativo. No se ejecutó `audit fix`.

## Correcciones realizadas en el frontend

Se mantuvieron el diseño, los contratos y las reglas de negocio. Los cambios de esta sección son técnicos. Las medidas de API que completarían la protección de concurrencia están indicadas en C1 a C3.

| ID y gravedad original | Archivos y líneas de FE | Prueba anterior y efecto | Corrección y repetición |
|---|---|---|---|
| F1 · Alto | `api/erpApi.ts:12-35` y `context/AuthContext.tsx:43-57,98-128` | **Reproducido con retraso simulado.** Guardar un gasto con PDF, retener la respuesta 201, cambiar de cuenta en otra pestaña y liberar la respuesta. Se adjuntó el archivo tras el cambio de sesión. Un login tardío también podía imponer la sesión anterior. | Cancelación de peticiones sin señal propia, descarte de respuestas de otro token y control de sesión al resolver login. En la repetición hubo cero cargas posteriores y prevaleció la última cuenta. Cancelar en el navegador no revierte un POST ya confirmado en la base. Verificar el registro antes de repetirlo. |
| F2 · Medio | `context/AuthContext.tsx:60-115` y `context/sessionDraft.ts:5-33` | **Reproducido.** Escribir un proveedor sin guardar y abrir otra pestaña de la misma cuenta después de que cambie la hora de emisión del JWT. El refresco desmontaba el formulario y se perdía el texto. | Recuperación en memoria vinculada a la identidad verificada. Se recuperó el mismo texto para la misma cuenta y la segunda cuenta no vio el borrador. El cierre explícito lo descarta. Un 401 simulado al adjuntar permitió reintentar solo la carga tras volver a entrar. |
| F3 · Alto | `api/invoices.ts:38-50`, `components/finance/FinanceDialog.tsx:100-137`, `components/invoices/InvoiceDialogs.tsx:56-73,216-239,263-281`, `types/finance.types.ts` | **Reproducido.** En la ficha abrir pago por $119.000 y cambiar la factura a $238.000 en otra sesión. Se registraban $238.000 aunque se confirmaron $119.000. Cobranzas ya hacía su propia comparación. | Volver a leer y comprobar versión, proyecto, estado e importe antes de actuar. Pagar exige comprobación desde ambas entradas. También se protege edición, anulación, reversión y eliminación. La repetición dejó `PENDING`, cero PATCH y aviso. Al abrir de nuevo, un pago vigente funcionó. |
| F4 · Alto | `api/projects.ts:25-44`, `pages/CreateProjectPage.tsx:56-78`, `api/materials.ts:31-50`, `components/materials/PurchaseDialog.tsx:32-48`, `components/finance/FinanceDialog.tsx:72-81` | **Reproducido.** Abrir un folio o una compra, cambiar el título o las asignaciones por otra sesión y guardar localmente. El diálogo se cerraba y sobrescribía la edición externa. | Comparar el presupuesto normalizado, incluidas las partidas. Para compras comprobar versión e identificadores de asignación sin depender del orden. Se conservaron los cambios externos, se mostró el aviso y las ediciones sin conflicto siguieron funcionando. |
| F5 · Medio | `api/clients.ts:19-45`, `components/clients/ClientList.tsx:18-67` | **Simulado.** Entregar una página sin filas con `total=10` durante la búsqueda. El directorio anunciaba cero coincidencias. | Comprobar offset, total, progreso e identificadores repetidos. Se obtuvo aviso de directorio incompleto, botón de reintento y recuperación del cliente al repetir. Un directorio realmente vacío sigue mostrando cero. |
| F6 · Medio | `api/erpApi.ts:37-57,142-146`, `context/AuthContext.tsx`, función `changePassword` | **API real y prueba de interceptor.** Una contraseña actual incorrecta devuelve 401, que el cliente interpretaba como vencimiento. | Distinguir exclusivamente la respuesta de contraseña incorrecta en esa ruta. Se conserva la sesión y se informa en español. El rechazo de un JWT todavía cierra la sesión. No se añadió interfaz de contraseña. |
| F7 · Bajo | `components/ui/Dialog.tsx:12-19`, `src/App.css:76-80` | **Reproducido.** En Gastos, abrir Nueva cuenta fija y pulsar Escape dejaba el foco en BODY. Los bordes de campos blancos tenían una relación de 1,54 a 1 frente al fondo. | El diálogo se cierra antes de retirar el nodo. Escape devolvió el foco al botón. Se reforzó únicamente el borde de campos y su foco con colores existentes. Sobre blanco, el borde compuesto alcanza aproximadamente 3,69 a 1. [Contraste no textual de W3C](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html). |

**Límites de las correcciones.** Se incorpora un GET al confirmar las operaciones protegidas. Sigue existiendo un intervalo entre lectura y escritura. También hay rutas separadas, como cambios de estado en tarjetas o carga directa de documentos, que necesitan protección del servidor para garantizar exclusión. El cambio de sesión puede interrumpir una operación en curso. Los borradores son locales a la pestaña y se pierden al recargarla por completo. La cancelación protege la continuación en el cliente y no garantiza el resultado en NestJS.

`tests/audit.test.mjs` aporta cinco pruebas deterministas con adaptador local de Axios. Cubren cancelación y respuesta tardía, diferencia entre dos 401, páginas truncadas y repetidas, factura desactualizada y sustitución frente a reordenación de asignaciones. Las verificaciones reales de navegador y PostgreSQL se ejecutaron por separado.

### Experiencia de uso y revisión visual

Se contrastaron los componentes de `../contractor-erp-react/src/pages` con las páginas del mismo nombre en `pages`. Se probaron las ocho rutas, incluida Clientes, con Edge a 1440, 1280, 768, 390 y 320 px. Se usaron un nombre y título con secuencias de más de 90 caracteres, una factura de $2.142.000.000 y una obligación de hasta $2.147.483.647. No hubo desbordamiento horizontal de página, tarjetas, botones o diálogos en los estados muestreados. Esto no sustituye una revisión con lector de pantalla, otro motor de navegador o WebView2.

| Pantalla de referencia | Comparación con el frontend |
|---|---|
| `DashboardPage.tsx` | Mantiene selector mensual, tarjetas, resumen de obligaciones, cartera y proyectos. Los gráficos usan importes reales. Se distingue el período de los saldos actuales y se abre el detalle del IVA. |
| `ProjectsBoardPage.tsx` | Barra de acciones y columnas por estado. Cada columna carga su propia página. Los estados vacíos se leen por separado y los títulos largos se ajustan. |
| `CreateProjectPage.tsx` | Editor por pasos con cliente, obra, partidas, modalidad y revisión del adjunto. Los cambios sin guardar tienen confirmación. Se verificó el recorrido completo de edición. |
| `ProjectDetailPage.tsx` | Mantiene cabecera, resumen y pestañas. En tamaños pequeños hay etiquetas cortas con nombre accesible. Las acciones de compra y factura abren el documento completo. |
| `CollectionsPage.tsx` | Conserva resumen, morosidad, filtros, tabla y seguimiento. Los saldos vencidos ya forman parte del pendiente. El desglose por cliente es local. |
| `FixedExpensesPage.tsx` | Resumen mensual y obligaciones pendientes se consultan por separado. Se comprobaron alta, archivo, descarte, Escape y recuperación tras 401. |
| `RecurringServicesPage.tsx` | Resumen y listado derivados de las obligaciones reales, con formulario de registro. La historia se agrupa en el cliente. No se encontraron plantillas ficticias activas. |

Se mantuvieron Hanken Grotesk, JetBrains Mono, tarjetas blancas, verde `#246347`, secundario `#34795A`, fondo `#F7F8F5` y menú `#EEF2ED`. En `src/index.css:21-36` los contrastes calculados sobre blanco son 7,12 a 1 para el verde principal, 5,21 para el secundario y 6,67 para texto secundario. Rojo y ámbar sobre sus fondos dan 5,06 y 5,58. Los botones e iconos habituales son de 32 px y los campos comunes de 36 px, adecuados para el uso de escritorio previsto. Se comprobó un foco verde de 2 px en búsqueda.

La revisión de `src/App.tsx`, `src/main.tsx`, `components/finance/RecordDialog.tsx`, `components/ui/useFormGuard.ts` y `api/files.ts:33-48` encontró rutas protegidas, bloqueo de envíos durante guardado, confirmación ante descartar, invalidación de consultas y liberación de URLs Blob tras la descarga. `components/finance/actions.ts:16-26` invalida fichas y reportes, incluidas compras compartidas. Los clientes editados invalidan proyectos y reportes. Se usan claves de consulta por filtro y período y señales de cancelación. No se detectaron datos de demostración en los indicadores ni errores de página en los recorridos completados. No se hizo un perfil de memoria de varias horas ni una prueba exhaustiva de todos los dobles clics.

## Rendimiento y escala prevista

| Medición | Resultado | Interpretación |
|---|---|---|
| Entrada de producción antes y después | JS 484,43 → 485,41 kB. Gzip 153,74 → 154,05 kB. CSS final 43,13 kB, gzip 8,42 kB. Dos fuentes de 34,70 y 40,40 kB. | Los recursos iniciales referenciados y las dos fuentes sumaron 602.803 → 603.657 bytes. Gzip local por recurso 235.813 → 236.095 bytes, sin HTML, cabeceras ni API. |
| División de rutas en `src/App.tsx` | Ficha 32,37 kB, cobranzas 29,54, editor 19,53, gastos 7,38 y servicios 5,00 más fragmentos compartidos. | Mantener carga diferida. No se identificó una dependencia de ejecución claramente eliminable. No hubo evidencia suficiente para memorizar componentes de forma general. |
| Carga directa autenticada | Una comprobación de sesión por recarga. Además, dashboard 1 GET, tablero 3, editor nuevo 4, ficha 3, cobranzas 1, gastos 2, servicios 1 y clientes 1. | El tablero consulta tres estados distintos. El editor se monta sobre él. Gastos separa mes y pendientes. No se observaron duplicaciones idénticas en la carga medida. |
| Dashboard de NestJS | 8 sentencias con autenticación, 7 conexiones abiertas durante el ensayo y máximo de pool observado de 10. | Comprobar el cupo remoto. Si es menor, fijar un máximo compatible dejando margen para migraciones. La concurrencia de consultas puede obligar a esperar. |
| Memoria e imagen | 90,77 MiB en `docker stats` tras login y dashboard vacío con Node 22.24.0. Imagen local de 653.583.375 bytes. El proceso combinado de Nest y herramientas rondó 231–234 MiB. | Mediciones puntuales. La segunda incluye el banco de pruebas. Medir picos con datos representativos antes de elegir plan. |

| ID y gravedad | Evidencia y reproducción | Consecuencia y propuesta mínima |
|---|---|---|
| M8 · Medio | API `src/clients/clients.service.ts:42-56`, `src/common/utils/rut.util.ts:1-6` y FE `components/clients/ClientList.tsx:18-49`. **Reproducido.** Con dos clientes, buscar `zzzzz` devolvió ambos porque el RUT vacío genera `ILIKE '%%'`. Buscar `7600` devolvió cero para un RUT que comienza por 7600 al introducirse un guion prematuro. | Ambos. Añadir la condición de RUT solo si hay dígitos y formato plausible, comparar ambos lados sin separadores con parámetros y tratar comodines literales en nombre. Conservar por ahora el filtro local paginado en lotes de 100. Después retirar la descarga completa y usar búsqueda paginada del servidor. Técnica. |
| M9 · Medio | API `src/clients/clients.service.ts:55`, `src/projects/projects.service.ts:85`, `src/materials/materials.service.ts:106`, `src/invoices/invoices.service.ts:129` y `src/debts/debts.service.ts:78`. **Inspección.** Las páginas se ordenan por una sola fecha susceptible de empate. | Se podrían repetir u omitir filas entre páginas. Añadir `id` como desempate estable en el mismo orden. La pérdida por empate no fue reproducida. [Paginación en PostgreSQL](https://www.postgresql.org/docs/16/queries-limit.html). API, técnica. |
| B4 · Bajo | API `src/materials/materials.service.ts:266-279`, `src/projects/projects.service.ts:98-109`. **Medido.** Registrar una compra con 1, 2 y 10 asignaciones produjo 10, 12 y 28 sentencias, incluidas autenticación y transacción. Las diez imputaciones usaban solo dos proyectos y generaron veinte consultas sobre proyectos. | Patrón N+1. Una consulta por lote con los UUID distintos y validación de todos antes de guardar reduciría viajes a la base remota. API, técnica. |
| B5 · Bajo | API `src/projects/projects.service.ts:111-125`, `src/reports/reports.service.ts:56-65` y FE `pages/ProjectDetailPage.tsx:199-208`. **Inspección y medición.** La ficha y su informe vuelven a leer el proyecto. Se cargan partidas, materiales y facturas conjuntamente. El informe produjo tres sentencias con autenticación. | Los joins pueden multiplicar filas al crecer las colecciones. Para el reporte seleccionar solo los campos necesarios y evitar cargar partidas sin uso. Priorizar tras medir una ficha grande. API, técnica. |
| O1 · Opcional | FE `pages/RecurringServicesPage.tsx:80`, `api/debts.ts:23-76`, `pages/FixedExpensesPage.tsx:238-239` y `pages/CollectionsPage.tsx:198-202`. **Inspección.** Servicios agota las páginas, gastos carga mes y todos los pendientes, cartera carga todos los saldos y pagina en memoria. | Necesario para agrupaciones y totales con el contrato actual. Medir crecimiento. Si se vuelve lento, ofrecer agregados y paginación del servidor sin calcular totales desde una página incompleta. Ambos, sin decisión administrativa. |

La migración inicial aporta unicidad de usuario, RUT, folio, SII y cuota activa por proyecto, además de claves foráneas. La segunda aporta cantidad `numeric(10,2)` y unicidad parcial de compra con RUT. La tercera añade versión de sesión. Fuera del índice que exige C3, medir con datos representativos antes de agregar índices para estado, vencimientos o períodos. El beneficio principal hoy sería reducir viajes a PostgreSQL remoto.

## Pruebas y resultados

Entorno de trabajo con Node 24.21, npm 11.19 y PostgreSQL 16 en contenedores de prueba. Se separó el proceso NestJS de producción del proceso que preparaba la base. Los resultados del backend corresponden a la copia de la revisión vigente. Los recorridos adicionales son ensayos locales y no aumentan los conteos automáticos de Jest.

| Verificación | Resultado |
|---|---|
| FE `npm run build` | Correcto, `tsc -b` y Vite 8.4.3 |
| FE `npm run lint` | ESLint correcto |
| FE `npm test` | 33/33 antes de las correcciones y 38/38 después |
| API `npm run build` y `npm run lint` | Compilación NestJS correcta y Oxlint con tipos correcto. El backend configura Oxlint. No hay script de ESLint en este repositorio. |
| API `npm test -- --runInBand` | 82/82 unitarias en 11 suites |
| API `npm run test:e2e -- --runInBand` | 46/46 en dos suites con PostgreSQL aislado, incluidas sesiones |
| Migraciones sobre base vacía | 3 aplicadas, `InitialSchema`, `AuditHardening` y `AddUserSessionVersion`. Se verificó también `npm run migration:run:prod` desde la imagen final. |
| Dockerfile real | Build multietapa correcto. Se verificaron `dist/main.js`, tres migraciones compiladas, usuario `node` con UID 1000 y permiso de escritura sobre adjuntos. Con clave compatible, login 201, dashboard anónimo 401 y autenticado 200. |
| Navegador Edge | Rutas protegidas, salida, botón Atrás, estados vacíos, formularios, teclado, pestañas, comprobaciones antes y después y recuperación del adjunto comprobados. Un 503 simulado durante restauración conservó el token para reintentar. Un 503 de dashboard permitió recuperar el contenido. |
| Copia y restauración | `pg_dump -Fc` y `pg_restore --exit-on-error` en otra base del contenedor. Copia independiente de adjuntos. Inicio en otro proceso y comparación de dos dashboards y cuatro archivos correctos. |

### Flujo empresarial integrado

1. Se inició sesión, se creó un cliente ficticio y se registraron los folios 701 y 702. Cada presupuesto incluyó 2,25 × $42.000 y una partida de $5.500. Costo $100.000, gastos generales $10.000 y utilidad presupuestada $20.000, con total neto $130.000. La suma de partidas es independiente del desglose contractual del neto.
2. Se adjuntaron documentos de prueba a proyecto, compra, factura y obligación. Una compra compartida de $100.000 netos, $19.000 de IVA y $119.000 totales asignó $60.000 y $40.000 a los respectivos proyectos. El dashboard registró un documento y $19.000 de crédito una sola vez.
3. Se registraron dos facturas de $119.000 emitidas el 01-11, con número de orden de compra y cuota. Se verificó la orden al leer la factura. La cartera fue de $238.000 con $119.000 vencidos. El vencimiento por defecto fue el 01-12. El documento con vencimiento el 15-12 tuvo cero días de mora ese día.
4. Se pagó una factura el 15-12 y se anuló la otra con nota de crédito de diciembre. La cartera quedó en cero. En un ensayo separado se revirtió la pagada, se limpió `paid_at` y el cobro volvió a cero. Registrar el pago el 25-11 lo trasladó a noviembre.
5. Se registró y pagó en diciembre una obligación de noviembre por $51.300. En noviembre aparece como pagada por ese importe y en diciembre como $0 por ese concepto. El dashboard agrupa deudas por período de obligación.
6. Se consultaron dashboard, detalle de proyecto, IVA y cobranzas. Noviembre quedó con $119.000 emitidos, $0 cobrados y $38.000 de IVA débito. Diciembre mostró $0 emitidos, $119.000 cobrados, −$19.000 de débito por la nota, $19.000 de crédito de la compra y $38.000 de remanente estimado. No se interpreta la diferencia entre emisión y compras como utilidad.
7. Se verificó cierre en navegador y ausencia de acceso tras volver atrás. El ensayo de restauración descartó el token, comprobó 401 y reinició con nueva autenticación. En la base restaurada se contaron 1 cliente, 2 proyectos, 4 partidas, 2 asignaciones, 2 facturas, 1 deuda y 3 migraciones. Los cuatro PDF coincidieron byte a byte.

**Controles negativos.** Se obtuvieron 409 para compra repetida con RUT, SII duplicado y cuota activa repetida. Al competir por una cuota activa se obtuvo 201 y 409. Se obtuvo 400 con asignaciones descuadradas, anulación sin nota, cuota inválida, ruta de recibo enviada en el DTO, eliminación de pagada con SII y eliminación de proyecto con relaciones. Los resultados inesperados de concurrencia, fechas y pagos se describen arriba.

**Fallos y límites del ensayo.** En una primera prueba de restauración el mismo proceso conservó la configuración anterior. Se descartó esa ejecución y se repitió con otro proceso y otra base. La primera petición de login de la imagen falló por la longitud de la clave inicial, luego se aisló la causa en A7. Un primer ensayo de redondeo omitió el título obligatorio del proyecto. Se repitió con todos los campos válidos y se comprobó el mensaje específico para $15. Queda pendiente el código 1 de la auditoría de herramientas de API. No hubo fallos finales de compilación, lint, pruebas unitarias ni E2E. No se ensayaron un proveedor remoto, suspensión real, certificados remotos, varios GB de documentos, recuperación regional ni una aplicación Tauri instalada.

## Preparación de producción y etapa 8

### Despliegue posterior

- **Web estática.** Publicar `dist` con HTTPS, política de contenido que limite conexiones al origen de la API y redirección de enlaces internos a `index.html` para BrowserRouter. Configurar `VITE_API_URL` en compilación con la base HTTPS y `/api/v1`. No cachear respuestas autenticadas en el CDN. Versionar recursos estáticos por hash.
- **Aplicación NestJS.** Revisar `Dockerfile`, `.dockerignore` y `docker-compose.yml` al preparar el servicio. Compose aporta PostgreSQL de desarrollo. La imagen final instala solo ejecución y requiere migraciones separadas. Usar `NODE_ENV=production`, `PORT`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` si corresponde, `CORS_ORIGINS` explícito y `SWAGGER_ENABLED=false`. Mantener los secretos fuera del repositorio y de logs. Ejecutar las migraciones una vez, con respaldo previo y `synchronize=false`, antes de aceptar tráfico.
- **PostgreSQL.** Comprobar permisos para las funciones UUID usadas por el esquema y para migrar. Configurar TLS de A6 y el máximo de conexiones. Verificar una restauración en una base independiente con la misma versión de esquema antes de la puesta en marcha.
- **Archivos.** Mantener el contrato existente de `/api/v1/files/{folder}/{id}` para subir y `/api/v1/files/{folder}/{fileName}` para descargar. En Files separar escritura, lectura en flujo y eliminación mediante una interfaz mínima. Guardar claves estables por carpeta y UUID en un contenedor privado, sin enlaces públicos permanentes. Mantener autenticación, validación de la referencia, firma, MIME, tamaño y permisos. Conservar las rutas existentes como referencias lógicas.
- **Transición de almacenamiento.** Copiar documentos por lotes con inventario, tamaño y suma de comprobación. Validar descargas antes de cambiar la lectura. Para reemplazar, escribir el objeto nuevo, actualizar la referencia condicionalmente, comprobar el resultado y registrar pendientes de conciliación. Conservar la versión anterior según la política aprobada. Generar un informe de huérfanos antes de cualquier eliminación. Un volumen persistente con copias externas también puede servir para una instancia pequeña.
- **Respaldo.** Proponer una copia diaria cifrada de PostgreSQL y documentos en una misma ventana estable, con manifiesto y segunda ubicación. Restaurar de forma periódica en una base vacía, verificar conteos, saldos, referencias y bytes. Definir con el propietario la antigüedad máxima tolerable de la copia y el plazo de recuperación. El ensayo local demuestra el procedimiento, sin garantizar la durabilidad del futuro proveedor.
- **Inactividad y costos.** Medir el primer login y la primera lectura después de la suspensión. Axios espera 15 segundos. Permitir reintentar lecturas y verificar la persistencia antes de repetir escrituras ambiguas. Comparar memoria, horas activas, almacenamiento de varios GB, salida, respaldos y políticas de inactividad. El costo cero queda condicionado a las cuotas reales y la durabilidad ofrecida. No se eligió proveedor ni se contrataron servicios.
- **Windows y Tauri 2.** Reutilizar la aplicación compilada. Verificar el origen efectivo de WebView2 y habilitarlo expresamente junto con el origen web en CORS. Restringir CSP, navegación y capacidades a lo necesario, verificar descarga y guardado de PDF, sesión, rutas, escalado y firma del instalador. Revisar [capacidades de Tauri 2](https://v2.tauri.app/security/capabilities/). No se instaló Tauri.

### Decisiones que debe tomar el propietario

1. ¿Una factura sin SII es un borrador, un anticipo o un documento administrativo válido? ¿Debe afectar emisión, IVA, cobro y cartera antes de recibir número?
2. ¿Se pueden corregir meses anteriores, cambiar fechas de notas y anular facturas ya cobradas? ¿Cómo se representa el dinero efectivamente recibido o devuelto? ¿Se aceptan pagos anticipados?
3. ¿Dos proveedores pueden compartir tipo, período y número de cuenta, incluso sin cuenta? ¿Se mantiene `OTRO` libre de esta restricción?
4. ¿Qué compras exigen RUT y en cuáles conviene solo advertir una coincidencia de proveedor, tipo y número?
5. ¿Qué documentos deben seguir consultables al eliminar o reemplazar un registro, durante cuánto tiempo y por quién? ¿Qué pérdida máxima de datos y tiempo de recuperación son aceptables?
6. ¿Toda cuenta activa puede ver y modificar toda la empresa? ¿Cerrar sesión debe afectar solo al dispositivo actual o invalidar también los demás?

### Orden de trabajo propuesto, pendiente de aprobación

1. Convertir C1–C3 en pruebas E2E de concurrencia repetibles. Revisar duplicados y estados incompatibles en modo lectura. Confirmar las claves y políticas antes de alterar datos o esquema.
2. Corregir escrituras condicionales, estados de deuda, fechas civiles y validación del administrador. Coordinar redondeo entre API y React. Repetir el flujo con datos de prueba y migración desde un esquema existente.
3. Aplicar las decisiones de historial y archivos, corregir la búsqueda y probar persistencia, HTTPS, TLS, CORS y restauración en el entorno acordado.
4. Solo después evaluar distribución para Windows. Para el volumen previsto se descartan por ahora Redis, colas, microservicios, Kubernetes, bloqueos distribuidos, OAuth, contabilidad completa y rediseño general. Se priorizan restricciones de PostgreSQL, transacciones breves y respaldos verificados.

**Fin de la etapa 7.** No se realizaron cambios en API ni en el prototipo, altas de servicios, despliegues, instalaciones de Tauri, commits o pushes.
