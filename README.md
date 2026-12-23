# Contractor ERP frontend

React, TypeScript and Vite client for the Contractor ERP REST API. The same application runs in a browser and in the Windows Tauri shell. Keep Spanish user-facing text, Chilean business terms and the existing API property names.

## Development

Use Node.js 24 and npm 11. Run `npm ci` and `npm run dev`. The local API defaults to `http://localhost:3000/api/v1`. If necessary, copy `.env.template` to `.env.local` and set only a public API URL. Every `VITE_*` value is visible in the client.

For integrated Windows development, place this checkout next to `contractor-erp-api` and use the API's `Start-Local.ps1`. The combined launcher selects the local database and binds both servers to loopback. A standalone client build requires no release credentials.

- `api/` handles HTTP, cancellation, version checks and query keys. `context/` owns the session and in-memory form recovery.
- `pages/` composes routes. `components/` groups domain forms and presentation. Use the existing TanStack Query cache for server state.
- `types/` mirrors API payloads. `utils/` handles dates, document extraction and exports. Treat a civil date as a calendar day in Santiago. Store monetary amounts as integer CLP.
- `src-tauri/` handles native file saving and the signed updater. Windows builds need Rust, MSVC build tools and WebView2.

## Shared sessions

Use a migrated API and separate browser profiles for different accounts. Tabs in a single profile share authentication. The same account shares alert preferences across devices. The sidebar lists active and hidden alerts. The bell counts unseen alerts. Business reports remain independent of these preferences.

The client requests authenticated PostgreSQL revision counters every five seconds while active, then every 30 seconds after a minute without interaction. It pauses after five minutes or while hidden, minimized in Windows or offline. Focus, visibility, network recovery and renewed activity wake the same scheduler. Only changed query families refresh. A single active request per session works across API instances without holding a database connection.

Requests carry X-ERP-Client-Version from package.json. An HTTP 426 response with CLIENT_UPDATE_REQUIRED stops synchronization and offers a required update or a web reload. The updater checks its own manifest outside the authenticated API and permits installation on the login screen. Close business forms before installation. See the API repository's PUBLICACION.md for the 0.2.2 transition.

To check two computers, point both local clients at the same isolated test API. The development launcher binds to loopback. Use an existing private tunnel or a shared test environment on the second PC. Keep PostgreSQL private. Open the board and table in separate sessions, change a status, and compare after a reload. Edit the same record in both sessions to check version review. Hide an alert in one account, verify the other account still sees it, then sign in with the first account on both devices to verify reactivation.

## Tests and build

### Local integration with the sibling API

Build `contractor-erp-api` with `npm.cmd run build` first. Use the local PostgreSQL tools described in its README and an installed Edge. From this frontend directory in a separate PowerShell session run

```powershell
$env:ERP_ISOLATED_BUILD = '1'
$env:VITE_API_URL = 'http://127.0.0.1:3273/api/v1'
npm.cmd run build
if ($LASTEXITCODE -eq 0) { node tests/local-integration.mjs }
```

The test starts a disposable cluster, applies the API migrations and runs Nest and Vite preview on loopback ports 3273 and 4297. It generates synthetic documents in memory. Browser captures stay in the ignored `qa.local/etapa2` directory. Keep this build separate from publication. Browser tests do not cover the native Tauri host.

Commercial decisions and attachment recovery use the contracts in the API's `docs/ajustes-comerciales.md`. A lost creation response requires a lookup using the same operation key before continuing. Draft recovery stays in memory for the same account. After closing the application, check the folio and its documents before creating a new record. Shared invoice validation records no allocation.

Run `npm run lint`, `npm test` and `npm run build`. The build performs TypeScript checks and emits a Vite site with security headers. Run `npm run test:ui` against that local build with Edge installed. Keep `ERP_SAMPLE_DIR` unset for synthetic tests. The optional external PDF case will be skipped. Set `ERP_CAPTURES` only when local screenshots are required.

```powershell
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
```

## Release boundary

Use the backend publication coordinator from sibling checkouts. It supplies the API directory and checks the private deployment destination. The release scripts validate the previous installer, signed version, public assets, image layers and both source trees. The permanent signing key stays outside Git. Do not run the updater laboratory on an operator's computer.

Run `node scripts/release.mjs source` from this directory to compute the joint source fingerprint. Git checks out text as LF. Keep PowerShell files in UTF-8 with BOM. Generated directories, user documents, signed packages and local credentials must stay outside the source inventory.
