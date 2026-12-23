// Run after an isolated frontend build and an API build. Only synthetic data and loopback.
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { pdf, syntheticPdfs } from './synthetic-pdf.mjs';

const front = resolve(import.meta.dirname, '..');
const dest = join(front, 'qa.local', 'etapa2');
const api = createRequire(resolve(front, '../contractor-erp-api/package.json'));
const { withCluster } = api('./test/disposable.cjs');
const web = 'http://127.0.0.1:4297',
  url = 'http://127.0.0.1:3273/api/v1/';
const csp = readFileSync(join(front, 'dist', '_headers'), 'utf8').match(
  /Content-Security-Policy: (.+)/,
)[1];
assert.ok(csp.includes('http://127.0.0.1:3273'));
mkdirSync(dest, { recursive: true });
await withCluster(async (env) => {
  for (const k in process.env)
    if (/^(DB_|B2_|PG|ERP_|TAURI_SIGNING_|TELEGRAM_|DATABASE_URL|JWT_|ADMIN_|VITE_)/i.test(k))
      delete process.env[k];
  Object.assign(process.env, env, { ERP_ISOLATED_BUILD: '1', VITE_API_URL: url.slice(0, -1) });
  assert.equal(env.DB_HOST, '127.0.0.1');
  process.chdir(mkdtempSync(join(tmpdir(), 'erp-integration-')));
  const db = api('./dist/config/typeorm.config').default;
  let app, server, browser, page;
  try {
    await db.initialize();
    await db.runMigrations();
    app = await api('@nestjs/core').NestFactory.create(api('./dist/app.module').AppModule, {
      logger: false,
      abortOnError: false,
    });
    api('./dist/config/api.config').configureApi(app);
    app.enableCors({ origin: web, exposedHeaders: ['X-Request-Id'], credentials: true });
    await app.listen(3273, '127.0.0.1');
    let token;
    const call = async (route, body, method = body ? 'POST' : 'GET') => {
      const res = await fetch(url + route, {
        method,
        headers: {
          ...(token ? { authorization: 'Bearer ' + token } : {}),
          ...(!(body instanceof FormData) && { 'Content-Type': 'application/json' }),
        },
        body: body instanceof FormData ? body : JSON.stringify(body),
      });
      assert.ok(res.ok, route + ' returned ' + res.status);
      return res.json();
    };
    token = (await call('auth/login', { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD }))
      .token;
    const client = await call('clients', { name: 'Cliente Prueba', rut: '12345678-5' });
    const make = (sheet) =>
      call('projects', {
        client_id: client.id,
        sheet,
        date: '2026-11-02',
        title: 'Mantención de luminarias',
        work_place: 'Edificio de prueba',
        status: 'COMPLETED',
        total_net: 198000,
        utilities: 33000,
        markup_bps: 2000,
        requires_order: false,
        details: [
          {
            description: 'Montaje',
            item_number: '1',
            quantity: 1,
            unit_price: 165000,
            total: 165000,
          },
        ],
      });
    const p = await make(4517);
    await make(4596);
    await make(4597);
    const i = await call('invoices', {
      project_id: p.id,
      sii_number: 501,
      issue_date: '2026-11-04',
      paid_at: '2026-11-05',
      net_amount: 165000,
      iva_amount: 31350,
      total_amount: 196350,
      status: 'PAID',
    });
    const form = new FormData();
    form.append(
      'file',
      new Blob([pdf([['Factura ficticia']])], { type: 'application/pdf' }),
      'test.pdf',
    );
    await call('files/invoices/' + i.id + '?expected_version=1', form);
    process.chdir(front);
    server = await preview({
      preview: {
        host: '127.0.0.1',
        port: 4297,
        strictPort: true,
        headers: { 'Content-Security-Policy': csp },
      },
    });
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
      serviceWorkers: 'block',
      locale: 'es-CL',
    });
    page.setDefaultTimeout(7000);
    await page.addInitScript((t) => localStorage.setItem('erp_token', t), token);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.route('**/*', (route) => {
      const href = route.request().url();
      return href.startsWith(web + '/') || href.startsWith(url) ? route.continue() : route.abort();
    });
    const shot = async (name, locator = page) =>
      locator.screenshot({ path: join(dest, name + '.local.png'), animations: 'disabled' });
    const btn = (name) => page.getByRole('button', { name, exact: true });
    const field = (name) => page.getByLabel(name, { exact: true });
    const go = (term) => page.goto(web + '/folios/detalle/' + term);
    const agreement = page.locator('#acuerdo');
    const confirm = agreement.getByRole('checkbox');
    const save = btn('Guardar decisión');
    const after = async (fn) => {
      const [r] = await Promise.all([
        page.waitForResponse(
          (r) => r.url().endsWith('commercial-decisions') && r.request().method() === 'POST',
        ),
        fn(),
      ]);
      assert.equal(r.status(), 201);
      await agreement.getByText(/Decisión guardada/).waitFor();
      return r.json();
    };
    await go(4517);
    await btn('Cobrar diferencia después').click();
    await field('Justificación').fill('Se facturará el saldo después');
    await confirm.check();
    const a = await after(() => save.dblclick());
    assert.equal(a.progress.pending_invoice, 39270);
    assert.equal(a.progress.can_close, false);
    await btn('Aceptar rebaja').click();
    await field('Nuevo precio final con IVA').fill('210000');
    await page.getByLabel('Tipo de acuerdo').selectOption('VERBAL');
    assert.ok(await save.isDisabled());
    await field('Justificación').fill('Rebaja parcial acordada con el cliente');
    await confirm.check();
    await btn('Documentación').click();
    await btn('Resumen').click();
    assert.equal(
      await agreement.locator('textarea').inputValue(),
      'Rebaja parcial acordada con el cliente',
    );
    token = (await call('auth/login', { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD }))
      .token;
    await call(
      'projects/' + p.id,
      { expected_version: a.version, title: 'Mantención revisada' },
      'PATCH',
    );
    await save.click();
    await btn('Revisé los importes actuales').waitFor();
    await page.waitForFunction(() => document.body.innerText.includes('Mantención revisada'));
    assert.equal(
      await agreement.locator('textarea').inputValue(),
      'Rebaja parcial acordada con el cliente',
    );
    assert.equal(await confirm.count(), 0);
    await btn('Revisé los importes actuales').click();
    assert.ok(!(await confirm.isChecked()));
    await confirm.check();
    await shot('01-rebaja', agreement);
    const c = await after(() => save.click());
    assert.equal(c.progress.pending_invoice, 13650);
    await btn('Aceptar rebaja').click();
    await field('Nuevo precio final con IVA').fill('196349');
    await page.getByLabel('Tipo de acuerdo').selectOption('VERBAL');
    await field('Justificación').fill('Precio base confirmado verbalmente');
    assert.ok(await confirm.isDisabled());
    await field('Nuevo precio final con IVA').fill('196350');
    await confirm.check();
    const b = await after(() => save.click());
    assert.equal(b.progress.pending_invoice, 0);
    assert.ok(b.progress.can_close);
    await btn('Cerrar como pagado').click();
    const [closed] = await Promise.all([
      page.waitForResponse(
        (r) => r.request().method() === 'PATCH' && r.url() === url + 'projects/' + p.id,
      ),
      btn('Cerrar folio').click(),
    ]);
    assert.equal(closed.status(), 200);
    assert.equal((await call('projects/4517')).status, 'PAID');
    console.log('A C B and exact closure OK');
    await go(4596);
    await btn('Registrar factura').first().click();
    await btn('Registrar manualmente').click();
    const siiField = field('Número SII');
    for (const action of ['Guardar factura', 'Guardar y agregar otra factura']) {
      await btn(action).click();
      await page.getByText('Ingresa el número SII de la factura.').waitFor();
      assert.ok(await siiField.evaluate((el) => el.required && document.activeElement === el));
    }
    await btn('Cancelar').click();
    await btn('Facturación y cuotas').click();
    await page.getByText(/Factura compartida · Solo/).click();
    await field('SII compartido').fill('294');
    await field('Total compartido con IVA').fill('1185240');
    await field('Asignación 1').fill('785400');
    await field('Folio 2').fill('4597');
    await field('Asignación 2').fill('399841');
    await btn('Validar distribución').click();
    await page.getByText(/La suma no coincide/).waitFor();
    await field('Asignación 2').fill('399840');
    await btn('Validar distribución').click();
    await page.getByText(/Distribución válida/).waitFor();
    await shot('02-distribucion', page.locator('details').filter({ hasText: 'Solo validación' }));
    assert.equal((await db.query('select count(*)::int n from invoices'))[0].n, 1);
    await btn('Documentación').click();
    await btn('Agregar HES o informe').click();
    await field('Referencia del respaldo').fill('1000115679');
    await field('PDF de respaldo').setInputFiles({
      name: 'respaldo.pdf',
      mimeType: 'application/pdf',
      buffer: pdf([['Respaldo sintetico']]),
    });
    await btn('Guardar respaldo').click();
    await page.getByText(/guardado con PDF/).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(
      '03-hes-movil',
      page.locator('section').filter({ hasText: 'HES e informes de cierre' }).last(),
    );
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    console.log('Shared invoice and HES mobile OK');
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto(web + '/folios');
    const fresh = async () => {
      await page.locator('main').getByRole('link', { name: 'Nuevo folio', exact: true }).click();
    };
    const upload = (buffer) =>
      field('Importar presupuesto PDF').setInputFiles({
        name: 'presupuesto.pdf',
        mimeType: 'application/pdf',
        buffer,
      });
    await fresh();
    await upload(pdf([[]]));
    await page.getByText(/no contiene texto seleccionable/).waitFor();
    await btn('Cancelar').click();
    await fresh();
    await field('Importar presupuesto PDF').evaluate(
      (el, pdfs) => {
        for (const bytes of pdfs) {
          const transfer = new DataTransfer();
          transfer.items.add(
            new File([Uint8Array.from(bytes)], 'presupuesto.pdf', { type: 'application/pdf' }),
          );
          el.files = transfer.files;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      },
      syntheticPdfs.slice(0, 2).map((x) => [...x]),
    );
    await btn('Seleccionar').first().click();
    await btn('Siguiente').click();
    await shot('04-presupuesto');
    await btn('Siguiente').click();
    await btn('Siguiente').click();
    const keys = [];
    await page.route(url + 'projects', async (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      keys.push(r.request().headers()['idempotency-key']);
      if (keys.length === 1) return r.abort();
      if (keys.length === 2) {
        const response = await r.fetch();
        assert.equal(response.status(), 201);
        return r.abort();
      }
      return r.continue();
    });
    await btn('Crear folio').click();
    await page.getByText(/No se encontró el registro solicitado/).waitFor();
    await btn('Crear folio').click();
    await page.getByText(/Registro guardado con documentación pendiente/).waitFor();
    await shot('05-recuperacion');
    await btn('Retomar adjunto').click();
    await page.waitForURL(/folios\/detalle/);
    const result = await call('projects/4717');
    assert.equal(result.version, 2);
    assert.ok(result.pdf_path);
    assert.equal(result.total_net, 600000);
    assert.equal(keys.length, 2);
    assert.ok(keys[0] && keys.every((k) => k === keys[0]));
    assert.equal((await db.query('select count(*)::int n from projects where sheet=4717'))[0].n, 1);
    console.log('Empty PDF, pre/post commit retry, same key, one upload OK');
    await page.unroute(url + 'projects');
    await page.goto(web + '/folios');
    await fresh();
    const row = (...values) => values.map((v, i) => [[32, 86, 315, 380, 447, 520][i], v]);
    await upload(
      pdf([
        [
          'Folio 8275',
          'Fecha: 02-10-2026',
          'Proyecto: Ensayo de revisión',
          row('ITEM', 'Descripción', 'UNIDAD', 'CANTIDAD', 'Precio', 'TOTAL'),
          row('1', 'Tela', 'M2', '1,125', '8.000', '9.000'),
          'TOTAL ITEM $9.000',
          'GASTO GENERALES 0% $0',
          'UTILIDAD 0% $0',
          'TOTAL NETO $9.000',
        ],
      ]),
    );
    await btn('Seleccionar').first().click();
    await btn('Siguiente').click();
    const qty = field('Cantidad 1');
    assert.equal(await qty.inputValue(), '1,125');
    const checked = page.getByLabel(/Revisé las diferencias con el PDF/);
    assert.ok(await checked.isDisabled());
    await btn('Siguiente').click();
    assert.equal((await db.query('select count(*)::int n from projects where sheet=8275'))[0].n, 0);
    await qty.fill('1,12');
    await qty.press('Tab');
    await checked.check();
    await field('Descripción 1').fill('Tela corregida manualmente');
    assert.ok(!(await checked.isChecked()));
    await checked.check();
    await btn('Atrás').click();
    await btn('Siguiente').click();
    assert.equal(await qty.inputValue(), '1,12');
    assert.equal(await field('Descripción 1').inputValue(), 'Tela corregida manualmente');
    await btn('Siguiente').click();
    await btn('Siguiente').click();
    await btn('Crear folio').click();
    await page.waitForURL(/folios\/detalle/);
    const fixed = await call('projects/8275');
    assert.equal(fixed.total_net, 8960);
    assert.equal(Number(fixed.details[0].quantity), 1.12);
    assert.equal(fixed.details[0].description, 'Tela corregida manualmente');
    assert.ok(fixed.pdf_path);
    const collision = await call('projects/review', {
      folio: '8275',
      project_net: 9000,
      title: 'Alcance distinto',
    });
    assert.equal(collision.state, 'CONFLICT');
    assert.equal((await call('projects/8275')).total_net, 8960);
    console.log(
      'Reviewed decimal correction retained, exact read-back and conflicting scope blocked',
    );
    const target = await call('projects', {
      client_id: client.id,
      sheet: 4454,
      date: '2026-08-01',
      title: 'Trabajo en tres cuotas',
      status: 'COMPLETED',
      total_net: 2013600,
      requires_order: true,
      details: [
        { description: 'Obra', item_number: '1', quantity: 3, unit_price: 671200, total: 2013600 },
      ],
      payment_modality: 'INSTALLMENTS',
      payment_plan: [1, 2, 3].map(() => ({ amount: 798728, expected_date: null })),
    });
    await go(4454);
    await btn('Documentación').click();
    await btn('Agregar orden').click();
    await field('Número de orden').fill('210402');
    await field('Fecha de orden').fill('2026-08-02');
    await page.getByLabel(/PDF de la orden/).setInputFiles({
      name: 'orden.pdf',
      mimeType: 'application/pdf',
      buffer: pdf([['Orden de prueba']]),
    });
    await btn('Guardar orden').click();
    await page.getByText(/Orden de compra guardada/).waitFor();
    assert.equal((await call('projects/4454')).orders[0].number, '210402');
    await go(4717);
    await btn('Registrar factura').first().click();
    await field('Importar factura PDF').setInputFiles({
      name: 'factura.pdf',
      mimeType: 'application/pdf',
      buffer: syntheticPdfs[2],
    });
    await page.getByText(/El folio seleccionado no coincide/).waitFor();
    await page.getByText(/Confirmar sugerencia #4454/).click();
    await page.getByLabel(/Plazo desde emisión/).selectOption('90');
    let posts = 0;
    await page.route(url + 'invoices', async (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      posts++;
      const response = await r.fetch();
      assert.equal(response.status(), 201);
      return r.abort();
    });
    await btn('Guardar factura').click();
    await btn('Continuar con el registro').evaluate((el) => {
      el.click();
      el.click();
    });
    await page.getByText(/Factura guardada/).waitFor();
    assert.equal(posts, 1);
    const issued = await call('invoices/181');
    assert.equal(issued.project.id, target.id);
    assert.ok(issued.pdf_path);
    assert.equal(issued.status, 'PENDING');
    assert.equal(
      (await db.query('SELECT count(*)::int AS n FROM invoices WHERE sii_number=181'))[0].n,
      1,
    );
    for (const record of [result, fixed, issued]) {
      const [counts] = await db.query(
        'SELECT (SELECT count(*)::int FROM creation_receipts WHERE record_id=$1) receipts, (SELECT count(*)::int FROM retired_documents WHERE source_id=$1) retired',
        [record.id],
      );
      assert.deepEqual(counts, { receipts: 1, retired: 0 });
    }
    assert.equal(issued.total_amount, 798728);
    assert.equal(issued.purchase_order_number, '210402');
    assert.equal(issued.installment_number, 1);
    assert.equal((await call('projects/4717')).invoices.length, 0);
    console.log('Invoice 181 to 4454, OC, one POST, PDF confirmed OK');
    const accented = await call('clients', { name: 'CÓRDOVA', rut: '22222222-2' });
    const job = await call('projects', {
      client_id: accented.id,
      sheet: 8830,
      date: '2026-11-03',
      title: 'Instalación eléctrica',
      work_place: 'Ñuñoa Águila',
      total_net: 100,
      details: [
        { item_number: '1', description: 'Prueba', quantity: 1, unit_price: 100, total: 100 },
      ],
    });
    await page.goto(web + '/folios');
    const search = page.getByRole('searchbox', { name: /Buscar por folio/ });
    for (const term of [
      'CÓRDOVA',
      'CORDOVA',
      'cordova',
      'Córdova',
      'cordov',
      'instalacion electrica',
      'nunoa',
      'águila ñuñoa cordov',
    ]) {
      const response = page.waitForResponse((r) => {
        const u = new URL(r.url());
        return u.pathname === '/api/v1/projects' && u.searchParams.get('search') === term;
      });
      await search.fill(term);
      const rows = (await (await response).json()).data;
      assert.deepEqual(
        rows.map((r) => r.id),
        term === 'nunoa' ? [] : [job.id],
      );
      if (rows.length) {
        await page.getByText('CÓRDOVA', { exact: true }).first().waitFor();
        await page.getByText('Instalación eléctrica', { exact: true }).first().waitFor();
      }
    }
    console.log('Edge Folios search, accents, partial terms, ñ and original names OK');
    assert.deepEqual(errors, []);
  } catch (e) {
    if (page) {
      await page.screenshot({ path: join(dest, 'debug.local.png') }).catch(() => {});
      console.log((await page.locator('body').innerText()).slice(-540));
    }
    throw e;
  } finally {
    await browser?.close();
    await server?.close();
    await app?.close();
    if (db.isInitialized) await db.destroy();
    process.chdir(front);
  }
});
