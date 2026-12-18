# Contractor ERP · Frontend

Aplicación React con TypeScript, Vite, React Router y TanStack Query. Se conecta a la API de Contractor ERP bajo `/api/v1`. Los folios reúnen el presupuesto, las compras, la facturación y los adjuntos. El dashboard incluye el detalle de IVA.

## Instalación

Se verificó con Node.js 24 y npm 11. Desde la raíz de este repositorio, instala las dependencias del archivo de bloqueo.

```sh
npm ci
```

## Configuración local

Copia `.env.template` a `.env.local` si aún no tienes configuración local. En PowerShell puedes usar `Copy-Item .env.template .env.local`. Configura el único valor público que requiere el cliente.

```dotenv
VITE_API_URL=http://localhost:3000/api/v1
```

La URL incluye el prefijo de la API. Usa el origen correcto para cada entorno y permite el origen del frontend en `CORS_ORIGINS` de NestJS. Vite incorpora las variables `VITE_*` al código que recibe el navegador. Mantén las claves JWT, contraseñas, credenciales de base de datos y demás secretos en el servidor.

## Ejecución

Con la API local disponible y actualizada al esquema 0.2.2, inicia el servidor de desarrollo.

```sh
npm run dev
```

Abre la dirección que indique Vite, normalmente `http://localhost:5173`. Utiliza una cuenta del entorno correspondiente. El cambio de contraseña se encuentra bajo el nombre de usuario y requiere volver a iniciar sesión.

## Pruebas y compilación

```sh
npm test
npm run lint
npm run build
npm run preview
```

- `npm test` ejecuta las pruebas unitarias con el ejecutor nativo de Node. Cubren validación, cálculos, formularios, solicitudes HTTP y sesiones.
- `npm run lint` ejecuta ESLint. La compilación comprueba TypeScript y genera los archivos estáticos en `dist/`.
- `npm run preview` sirve la compilación localmente, normalmente en `http://localhost:4173`. Autoriza ese origen en la API de prueba.
- Para comprobar la integración, utiliza una API local con PostgreSQL 16 aislado y datos ficticios. En dos ventanas, edita un mismo folio y verifica la revisión del conflicto. Prueba un borrador, el registro del SII, el pago, una compra compartida, un gasto y los indicadores. El cambio de contraseña invalida las sesiones de la cuenta de prueba.
- Para comprobar manualmente el cierre con ajuste y los folios relacionados, inicia una API local actualizada al esquema 0.2.2 y con almacenamiento local, y crea datos ficticios con facturas pagadas y PDFs locales. Prueba diferencias dentro y fuera del límite de $1.000 y crea un adicional desde la ficha del folio. El smoke del API valida aparte la migración en una base local temporal.

## Preparación de producción

Define `VITE_API_URL` con la URL HTTPS completa de la API en el entorno de compilación o en `.env.production.local`. Ejecuta de nuevo `npm run build` cuando cambie la URL. El alojamiento de `dist/` debe servir `index.html` para rutas de la aplicación como `/folios/detalle/:id`, respetando las rutas de archivos y de la API.

Las fechas comerciales usan el día de Santiago y los importes se expresan en pesos chilenos. Registrar un número SII incorpora la factura a los indicadores según sus fechas comerciales. La emisión electrónica se realiza fuera del ERP. Las correcciones pueden modificar reportes de meses anteriores.
