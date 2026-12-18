import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { preview } from 'vite';
import { chromium } from '@playwright/test';
import { santiagoToday } from '../utils/values.ts';
import { dueFrom } from '../components/finance/forms.ts';

test(
  'Edge dashboard, navigation, filters, collections, closure and viewport sizes with synthetic data',
  { timeout: 90000 },
  async () => {
    const csp = readFileSync(join(process.env.ERP_BUILD_DIR ?? 'dist', '_headers'), 'utf8').match(
      /Content-Security-Policy: (.+)/,
    )[1];
    const server = await preview({
      preview: {
        host: '127.0.0.1',
        port: 4289,
        strictPort: true,
        headers: { 'Content-Security-Policy': csp },
      },
    });
    let browser;
    try {
      browser = await chromium.launch({ channel: 'msedge', headless: true });
      const page = await browser.newPage({
        viewport: { width: 1366, height: 768 },
        serviceWorkers: 'block',
        locale: 'es-CL',
        timezoneId: 'America/Santiago',
      });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('dialog', (dialog) => void dialog.accept());
      const base = 'http://127.0.0.1:4289';
      const session = crypto.randomUUID();
      await page.addInitScript((v) => localStorage.setItem('erp_token', v), session);
      const today = santiagoToday();
      const account = {
        id: 'internet',
        service_type: 'INTERNET',
        recurrence: 'MONTHLY',
        provider: 'Internet Sur',
        account_number: '0007',
        amount: 60000,
        period: today.slice(0, 7),
        due_date: today,
        is_paid: false,
        paid_at: null,
        receipt_path: null,
        created_at: today,
        updated_at: today,
      };
      const previous = dueFrom(today.slice(0, 7) + '-01', -1).slice(0, 7);
      const old = {
        ...account,
        id: 'agua',
        service_type: 'AGUA',
        provider: 'Agua Sur',
        period: previous,
        is_paid: true,
        paid_at: today,
      };
      const client = {
        id: 'client',
        name: 'Talleres del Valle SpA',
        rut: '123456785',
        email: 'contacto@example.org',
      };
      const work = {
        id: 'demo',
        version: 1,
        sheet: 1045,
        title: 'Renovación de oficinas',
        client,
        date: today,
        status: 'COMPLETED',
        work_place: 'Santiago',
        payment_modality: 'SINGLE_PAYMENT',
        payment_plan: [{ amount: 1142400, expected_date: today }],
        total_cost: 800000,
        general_expenses: 160000,
        utilities: 0,
        total_net: 960000,
        assignee: 'Andrea Silva',
        markup_bps: 2000,
      };
      const projects = [
        work,
        {
          ...work,
          sheet: 1046,
          commercial_sheet: '1046',
          total_cost: 600000,
          general_expenses: 120000,
          payment_plan: [{ amount: 856800, expected_date: today }],
          id: 'b',
          title: 'Montaje de luminarias',
          status: 'PENDING',
          total_net: 720000,
        },
        { ...work, id: 'c', sheet: 1044, title: 'Mantención de cubierta', total_net: 400000 },
        {
          ...work,
          id: 'd',
          sheet: 1043,
          title: 'Pintura de recepción',
          status: 'PAID',
          total_net: 300000,
        },
        {
          ...work,
          id: 'e',
          sheet: 1042,
          title: 'Reparación de portón',
          status: 'CANCELLED',
          total_net: 80000,
        },
      ];
      const invoice = {
        id: 'inv',
        sii_number: 731,
        version: 1,
        is_draft: false,
        status: 'PENDING',
        issue_date: dueFrom(today, -30),
        due_date: today,
        paid_at: null,
        net_amount: 960000,
        iva_amount: 182400,
        total_amount: 1142400,
        installment_number: 1,
        project: work,
        purchase_order_number: null,
        payment_method: 'Crédito',
        pdf_path: '/api/v1/files/invoices/demo.pdf',
      };
      let alerts = 0,
        detailReads = 0,
        fail = true,
        closes = 0,
        payments = 0;
      let difference = 0;
      let lastClosure;
      const closed = () => work.status === 'PAID';
      const paid = () => invoice.status === 'PAID';
      const body = () => ({
        ...work,
        invoices: [invoice],
        orders: [],
        details: [],
        progress: {
          gross: 1142400,
          issued: 1,
          invoiced: 1142400,
          paid: paid() ? 1142400 : 0,
          pending_invoice: 0,
          pending_payment: paid() ? 0 : 1142400,
          missing: 0,
          settled: paid(),
          difference,
          can_close: paid() && !difference,
          can_close_with_adjustment: paid() && !!difference && Math.abs(difference) <= 1000,
        },
      });
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin === base) return route.continue();
        if (!['http://localhost:3000', 'http://127.0.0.1:3273'].includes(url.origin))
          return route.abort();
        const path = url.pathname.slice('/api/v1/'.length),
          params = url.searchParams,
          status = params.get('status');
        const send = (json, code = 200) => route.fulfill({ json, status: code });
        const list = (data) => send({ meta: { offset: 0, limit: 10, total: data.length }, data });
        const summary = {
          pending_count: paid() ? 0 : 1,
          overdue_count: 0,
          total_receivable: paid() ? 0 : 1142400,
          total_receivable_net: paid() ? 0 : 960000,
          total_receivable_iva: paid() ? 0 : 182400,
          total_overdue: 0,
          total_overdue_net: 0,
          total_overdue_iva: 0,
        };
        if (path === 'auth/check-status')
          return send({
            id: 'demo',
            full_name: 'Elena Pérez',
            email: 'elena@example.org',
            roles: [],
            is_active: true,
            token: session,
          });
        if (path === 'debts')
          return list([
            account,
            old,
            {
              ...account,
              id: 'unique',
              recurrence: 'ONE_TIME',
              service_type: 'OTRO',
              provider: 'Flete',
              amount: 156000,
              due_date: dueFrom(today, 10),
            },
            { ...old, id: 'old-once', recurrence: 'ONE_TIME', provider: 'Compra anterior' },
          ]);
        if (path === 'reports/notifications') {
          alerts++;
          return send([
            { id: 'c', sheet: 1044, kind: 'unbilled' },
            { id: account.id, kind: 'account_today', account, days: 0 },
            { id: old.id, kind: 'account_missing', account: old, days: null },
            ...(closed()
              ? []
              : [
                  {
                    id: 'demo',
                    sheet: 1045,
                    kind: paid() ? 'settled' : 'today',
                    days: 0,
                    sii_number: paid() ? null : 731,
                    invoice_id: paid() ? null : 'inv',
                  },
                ]),
          ]);
        }
        if (path === 'reports/dashboard') {
          if (fail) {
            fail = false;
            await new Promise((r) => setTimeout(r, 350));
            return send({}, 503);
          }
          return send({
            period: params.get('period'),
            projects: {
              PENDING: 1,
              COMPLETED: closed() ? 1 : 2,
              PAID: closed() ? 2 : 1,
              CANCELLED: 1,
            },
            budgets: {
              registered_net: 2460000,
              registered_count: 5,
              pending_net: 720000,
              unbilled_count: 1,
              remaining_count: 1,
              remaining_total: 476000,
            },
            outstanding: { count: 3, amount: 216000, overdue_count: 0, today_count: 1 },
            collections: summary,
            billing: {
              issued_net: 300000,
              issued_total: 357000,
              paid_net: paid() ? 1260000 : 300000,
              paid_total: paid() ? 1499400 : 357000,
            },
            purchases: {
              documents_count: 1,
              credit_invoices_count: 1,
              net_amount: 160000,
              iva_credit: 30400,
              total_amount: 190400,
            },
            debts: { paid_count: 1, paid_amount: 60000, pending_count: 3, pending_amount: 216000 },
            tax_balance: { estimated_iva_to_pay: 26600, estimated_iva_remaining_credit: 0 },
          });
        }
        if (path === 'projects' && params.has('order'))
          return list(
            projects
              .filter((p) => !status || p.status === status)
              .map((p) => ({
                ...p,
                billing: {
                  gross: Math.round(p.total_net * 1.19),
                  invoiced: 0,
                  paid: 0,
                  numbers: [],
                },
              })),
          );
        if (path === 'projects')
          return list(
            projects.filter(
              (p) =>
                (!status || p.status === status) &&
                (!params.has('search') || String(p.sheet) === params.get('search')),
            ),
          );
        if (path === 'clients') return list([client]);
        if (path === 'reports/collections')
          return send({
            summary,
            items: paid()
              ? []
              : [{ ...invoice, client, invoice_id: 'inv', is_overdue: false, days_overdue: 0 }],
          });
        if (path === 'invoices') return list(status && status !== invoice.status ? [] : [invoice]);
        if (path === 'invoices/inv') {
          if (req.method() === 'PATCH') {
            const input = req.postDataJSON();
            if (input.expected_version !== 1 || input.status !== 'PAID') return send({}, 409);
            payments++;
            Object.assign(invoice, { version: 2, status: 'PAID', paid_at: input.paid_at });
          }
          return send(invoice);
        }
        if (path === 'projects/b') {
          const p = projects[1];
          if (req.method() === 'PATCH') {
            const input = req.postDataJSON();
            if (input.expected_version !== p.version) return send({}, 409);
            Object.assign(p, { status: input.status, version: p.version + 1 });
          }
          return send({
            ...p,
            details: [],
            orders: [],
            invoices: [],
            progress: {
              gross: 856800,
              invoiced: 0,
              paid: 0,
              issued: 0,
              missing: 0,
              difference: 856800,
              settled: false,
              pending_invoice: 856800,
              pending_payment: 856800,
              can_close: false,
            },
          });
        }
        if (path === 'projects/demo') {
          if (req.method() === 'PATCH') {
            const input = req.postDataJSON();
            if (input.status === 'COMPLETED' && input.expected_version === work.version) {
              Object.assign(work, { status: 'COMPLETED', version: work.version + 1 });
              return send(body());
            }
            lastClosure = input;
            if (input.expected_version !== work.version || input.status !== 'PAID' || !paid())
              return send({}, 409);
            if (!closes++) return send({ message: 'Paid project invoice PDF unavailable' }, 400);
            Object.assign(work, { status: 'PAID', version: work.version + 1 });
          } else detailReads++;
          return send(body());
        }
        if (path === 'reports/projects/demo')
          return send({
            project: work,
            costs: {
              budgeted_cost: 800000,
              general_expenses: 160000,
              actual_materials_net: 160000,
              cost_variance: 640000,
            },
            profitability: {
              quoted_net: 960000,
              expected_utilities: 0,
              margin_after_materials: 800000,
            },
            billing: {
              invoiced_net: 960000,
              invoiced_total: 1142400,
              paid_total: body().progress.paid,
              pending_collection: summary.total_receivable,
              pending_to_invoice_net: 0,
              over_budget_net: 0,
            },
          });
        if (path.startsWith('materials/project/') || path.startsWith('projects/contacts/'))
          return send([]);
        return list([]);
      });
      const click = (name) => page.getByRole('button', { name, exact: true }).click();
      const nav = (name) =>
        page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
      const visible = (text) => page.getByText(text, { exact: true }).first().waitFor();
      const capture = async (name, fullPage = false) => {
        await page.evaluate(() => document.fonts.ready);
        assert.deepEqual(errors, []);
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          name + ' desborda la pantalla',
        );
        if (process.env.ERP_CAPTURES) {
          mkdirSync('capturas', { recursive: true });
          await page.screenshot({ path: 'capturas/' + name + '.png', fullPage });
        }
      };
      await page.goto(base + '/');
      await visible('Cargando reporte…');
      await click('Reintentar');
      await visible('Trabajos pendientes');
      await capture('inicio', true);
      assert.equal(alerts, 1);
      await click('Plegar menú');
      await click('Expandir menú');
      await page.locator('main').getByRole('link', { name: 'Nuevo folio' }).click();
      await visible('Crear manualmente');
      await capture('nuevo-folio');
      await click('Cancelar');
      await visible(work.title);
      await capture('tablero');
      await click('Tabla');
      await page.getByRole('table', { name: 'Listado de folios' }).waitFor();
      await page.getByLabel('Orden de folio').selectOption('ASC');
      await page.getByRole('button', { name: /^Completados ·/ }).click();
      await page.waitForFunction(() => document.querySelectorAll('main tbody tr').length === 2);
      await capture('tabla');
      assert.equal(detailReads, 0);
      await page.getByRole('link', { name: '#1045', exact: true }).click();
      await visible('Requisitos para cerrar como pagado');
      assert.equal(await page.getByRole('button', { name: 'Cerrar como pagado' }).count(), 0);
      await capture('ficha', true);
      await click('Registrar compra');
      await click('Cancelar');
      await nav('Inicio');
      await page.getByRole('link', { name: /Vencen hoy/ }).click();
      await page.getByRole('table', { name: 'Facturas por cobrar' }).waitFor();
      assert.equal(
        await page.getByRole('button', { name: 'Vencen hoy (1)' }).getAttribute('aria-pressed'),
        'true',
      );
      await capture('cobranzas', true);
      await click('Todas las facturas');
      await page.getByLabel('Filtrar facturas').selectOption('CANCELLED');
      await visible('Sin facturas en este estado.');
      await page.getByLabel('Filtrar facturas').selectOption('PENDING');
      await visible('Factura N.º 731');
      await capture('facturas');
      await click('Registrar pago');
      await click('Confirmar pago');
      await visible('Pago registrado.');
      await visible('Confirmar cierre del folio');
      assert.equal(await page.getByRole('dialog').getByRole('checkbox').count(), 0);
      await click('Ahora no');
      await page.getByLabel('Filtrar facturas').selectOption('PAID');
      await visible('Factura N.º 731');
      assert.equal(payments, 1);
      await page.getByRole('link', { name: /Folio #1045/ }).click();
      await click('Cerrar como pagado');
      await visible('Confirmar cierre del folio');
      assert.equal(await page.getByLabel('Motivo del ajuste').count(), 0);
      const closure = page.getByRole('dialog', { name: 'Cerrar folio' });
      await closure.getByRole('button', { name: 'Cerrar folio' }).click();
      await page.getByText(/Falta un PDF/).waitFor();
      await closure.getByRole('button', { name: 'Cerrar folio' }).click();
      await visible('Estado actualizado.');
      assert.deepEqual(lastClosure, {
        status: 'PAID',
        expected_version: 1,
        work_completed_confirmation: true,
      });
      await nav('Inicio');
      await visible('Sin facturas pendientes de cobro.');
      assert.ok(alerts >= 3 && closed());
      await page.setViewportSize({ width: 1920, height: 1080 });
      await capture('inicio-amplio');
      await page.getByRole('link', { name: 'Registrar factura', exact: true }).click();
      await click('Registrar manualmente');
      await page.getByLabel('Número SII (opcional)').fill('12');
      let discards = 0;
      const discard = () => {
        discards++;
      };
      page.on('dialog', discard);
      await click('Cancelar');
      await page.waitForURL(base + '/cobranzas');
      page.off('dialog', discard);
      assert.equal(discards, 1);
      await nav('Folios');
      await page.locator('main').getByRole('link', { name: 'Nuevo folio' }).click();
      await click('Crear manualmente');
      await click('Seleccionar');
      await page.getByLabel('N.º de folio').fill('1050');
      await page.getByLabel('Título del proyecto').fill('Reparación de terraza');
      await click('Siguiente');
      await click('Monto fijo ($)');
      await visible('Agrega un costo directo para calcular el porcentaje.');
      await click('Porcentaje (%)');
      assert.equal(await page.getByLabel('Porcentaje del costo directo').inputValue(), '20');
      await click('Agregar partida');
      await page
        .getByLabel('Descripción 1', { exact: true })
        .fill('Suministro e instalación de revestimiento exterior');
      await page.getByLabel('Precio unitario 1', { exact: true }).fill('250000');
      await page.keyboard.press('Tab');
      await visible('$300.000');
      await capture('presupuesto');
      await page.setViewportSize({ width: 390, height: 844 });
      await capture('presupuesto-movil');
      await click('Siguiente');
      await page.getByLabel('Anticipo', { exact: true }).check();
      await page.getByLabel('Anticipo (%)', { exact: true }).fill('30');
      await visible('$107.100');
      await visible('$249.900');
      await capture('anticipo-movil');
      await page.getByLabel('Cuotas', { exact: true }).check();
      await page.getByLabel('Monto de Cuota 3').fill('100000');
      assert.equal(await page.getByLabel('Monto de Cuota 2').inputValue(), '138.000');
      await capture('cuotas-movil');
      await click('Atrás');
      await click('Cancelar');
      await click('Abrir menú');
      await nav('Facturación y cobranzas');
      await click('Registrar factura');
      await click('Registrar manualmente');
      await page.getByLabel('Buscar folio, título o cliente').fill('1045');
      await page.getByRole('button', { name: /#1045 · Renovación/ }).click();
      await page.getByText(/Saldo por facturar/).waitFor();
      await capture('factura-movil');
      await click('Cancelar');
      await click('Abrir menú');
      await nav('Inicio');
      await visible('Trabajos pendientes');
      await capture('inicio-movil');
      await click('Notificaciones');
      await page.getByRole('link', { name: /Agua Sur/ }).click();
      await visible('Pendientes de registrar este mes (1)');
      await click('Usar datos del mes anterior');
      assert.equal(await page.getByLabel('Empresa proveedora').inputValue(), 'Agua Sur');
      assert.equal(await page.getByLabel('Monto (CLP)').inputValue(), '');
      assert.equal(await page.getByLabel('Fecha de vencimiento').inputValue(), '');
      assert.equal(await page.getByLabel('Esta cuenta ya está pagada').isChecked(), false);
      await click('Cancelar');
      await page.getByLabel('Filtrar por tipo de cuenta').selectOption('ONE_TIME');
      await visible('Flete');
      assert.equal(await page.getByText('Internet Sur', { exact: true }).count(), 0);
      await capture('cuentas-movil');
      await click('Limpiar filtros');
      await click('Historial');
      await visible('Historial del servicio');
      await click('Cerrar historial');
      await click('Nueva cuenta');
      const period = page.getByRole('group', { name: 'Período de la cuenta' });
      const year = today.slice(0, 4);
      const month = period.getByLabel('Mes', { exact: true });
      const periodYear = period.getByLabel('Año', { exact: true });
      assert.equal(await periodYear.inputValue(), year);
      await month.selectOption({ label: 'Diciembre' });
      await period.getByRole('button', { name: 'Mes siguiente' }).click();
      assert.equal(await month.inputValue(), '1');
      assert.equal(await periodYear.inputValue(), String(Number(year) + 1));
      await periodYear.selectOption(year);
      await month.selectOption({ label: 'Febrero' });
      await capture('cuenta-mensual-movil');
      await page.getByLabel('Pago único', { exact: true }).check();
      assert.equal(await page.getByLabel('Período de la cuenta').inputValue(), year + '-02');
      await capture('nueva-cuenta-movil');
      await click('Cancelar');
      await page.setViewportSize({ width: 1366, height: 768 });
      const sample = projects[1];
      for (const path of [
        '/folios',
        '/folios?vista=tabla',
        '/folios/detalle/b',
        '/folios/editar/b',
      ]) {
        sample.status = 'PENDING';
        const expected = sample.version;
        await page.goto(base + path);
        const done = page
          .waitForResponse(
            (r) => r.url().endsWith('/projects/b') && r.request().method() === 'PATCH',
            { timeout: 20000 },
          )
          .catch(() => null);
        if (path.endsWith('editar/b')) {
          await page
            .getByRole('dialog')
            .getByRole('combobox', { name: /^Estado/ })
            .selectOption('COMPLETED');
          await click('Siguiente');
          await click('Siguiente');
          await click('Siguiente');
          await click('Guardar cambios');
        } else {
          await page.getByLabel('Estado del folio 1046').selectOption('COMPLETED');
          await click('Confirmar cambio');
        }
        const response = await done;
        assert.ok(response, path);
        assert.deepEqual(response.request().postDataJSON(), {
          expected_version: expected,
          status: 'COMPLETED',
        });
        assert.equal(response.status(), 200);
        assert.equal(sample.status, 'COMPLETED');
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
      }
      await page.goto(base + '/folios/detalle/b');
      await click('Registrar factura');
      await click('Registrar manualmente');
      const amount = (label) => page.getByLabel(label + ' (CLP)', { exact: true });
      assert.equal(await amount('Total').inputValue(), '856800');
      await amount('Neto').fill('50');
      assert.equal(await amount('IVA').inputValue(), '10');
      await amount('IVA').fill('9');
      assert.equal(await amount('Total').inputValue(), '59');
      await click('Usar saldo por facturar');
      assert.equal(await amount('Neto').inputValue(), '720000');
      await click('Cancelar');
      await page.goto(base + '/folios?vista=tabla');
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        click('Exportar Excel'),
      ]);
      assert.match(download.suggestedFilename(), /\.xlsx$/);
      assert.equal(readFileSync(await download.path()).toString('ascii', 0, 2), 'PK');
      // The original card disappears from its column before the offer is accepted.
      work.status = 'PENDING';
      await page.goto(base + '/folios');
      const status = page.getByLabel('Estado del folio 1045');
      await status.selectOption('COMPLETED');
      await click('Confirmar cambio');
      await visible('Confirmar cierre del folio');
      await click('Ahora no');
      for (const path of ['/folios', '/folios?vista=tabla', '/folios/detalle/demo']) {
        await page.goto(base + path);
        await status.selectOption('PAID');
        const dialog = page.getByRole('dialog', { name: 'Cerrar folio' });
        await dialog.waitFor();
        assert.equal(await dialog.locator('input,textarea').count(), 0);
        assert.equal(page.url(), base + path);
        await click('Ahora no');
      }
      difference = 1001;
      await page.goto(base + '/folios');
      await status.selectOption('PAID');
      await visible('Pendientes para cerrar');
      assert.equal(await page.getByLabel('Motivo del ajuste').count(), 0);
      await click('Volver');
      difference = 1000;
      await page.goto(base + '/folios?vista=tabla');
      await status.selectOption('PAID');
      const adjustment = page.getByRole('dialog', { name: 'Cerrar folio con ajuste' });
      const accept = adjustment.getByRole('button', { name: 'Cerrar con ajuste' });
      await adjustment.getByLabel('Motivo del ajuste').fill('Redondeo');
      assert.ok(await accept.isDisabled());
      await adjustment.getByRole('checkbox').check();
      await accept.click();
      await adjustment.waitFor({ state: 'hidden' });
      assert.deepEqual(lastClosure, {
        expected_version: 3,
        status: 'PAID',
        work_completed_confirmation: true,
        adjustment_confirmation: { amount: 1000, reason: 'Redondeo' },
      });
      assert.equal(payments, 1);
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      await server.close();
    }
  },
);
