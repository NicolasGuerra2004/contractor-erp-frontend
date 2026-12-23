import { dueFrom } from '../components/finance/forms.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { preview } from 'vite';
import { chromium } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractInvoice } from '../utils/extract.ts';

import { syntheticPdfs } from './synthetic-pdf.mjs';
const dir = process.env.ERP_SAMPLE_DIR;
test(
  'Edge folio, retry, preview, download, alerts and SII import',
  { timeout: 90000 },
  async () => {
    const csp = readFileSync(join(process.env.ERP_BUILD_DIR ?? 'dist', '_headers'), 'utf8').match(
      /Content-Security-Policy: (.+)/,
    )[1];
    const server = await preview({
      preview: {
        host: '127.0.0.1',
        port: 4288,
        strictPort: true,
        headers: { 'Content-Security-Policy': csp },
      },
    });
    let browser;
    let step = 'abrir navegador';
    try {
      browser = await chromium.launch({ channel: 'msedge', headless: true });
      const page = await browser.newPage({
        viewport: { width: 1366, height: 768 },
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(6000);
      page.on('dialog', (dialog) => void dialog.accept());
      const budgets = [],
        files = dir
          ? readdirSync(dir)
              .filter((f) => /\.pdf$/i.test(f))
              .map((f) => readFileSync(join(dir, f)))
          : syntheticPdfs;
      let invoice, parsed;
      for (const buffer of files) {
        const task = getDocument({ data: new Uint8Array(buffer), verbosity: 0 });
        const doc = await task.promise;
        const pdf = { name: 'sample.pdf', mimeType: 'application/pdf', buffer };
        if (doc.numPages === 2) {
          invoice = pdf;
          const content = await (await doc.getPage(1)).getTextContent();
          parsed = extractInvoice(
            content.items
              .filter((i) => i.str?.trim())
              .map((i) => ({ x: i.transform[4], y: i.transform[5], text: i.str.trim() })),
          );
        } else budgets.push(pdf);
        await task.destroy();
      }
      const client = { name: parsed.customer, id: 'client', rut: parsed.rut };
      const user = {
        id: 'user',
        full_name: 'Local',
        email: 'local@example.org',
        roles: [],
        is_active: true,
      };
      const session = crypto.randomUUID();
      await page.addInitScript((v) => localStorage.setItem('erp_token', v), session);
      const sent = [];
      let invoiceUploads = 0;
      let uploads = 0,
        creates = 0,
        auth = true,
        project;
      let previewType = 'pdf',
        transfers = 0;
      const image = Buffer.from(
        await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]),
        'base64',
      );
      const empty = { meta: { offset: 0, limit: 10, total: 0 }, data: [] };
      let required = false;
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin === 'http://127.0.0.1:4288') return route.continue();
        if (!['http://localhost:3000', 'http://127.0.0.1:3273'].includes(url.origin))
          return route.abort();
        const path = url.pathname.slice('/api/v1/'.length);
        auth &&= req.headers().authorization === 'Bearer ' + session;
        const json = (data) => route.fulfill({ json: data });
        if (path === 'auth/check-status') {
          assert.equal(req.headers()['x-erp-client-version'], '0.2.5');
          if (required)
            return route.fulfill({
              status: 426,
              json: { code: 'CLIENT_UPDATE_REQUIRED', minimum: '0.3.0' },
            });
          return json({ ...user, token: session });
        }
        if (path === 'files/projects/id/supports') return json([]);
        if (path.startsWith('materials/project/')) return json([]);
        if (path === 'clients')
          return json({ ...empty, data: [client], meta: { ...empty.meta, total: 1 } });
        if (path === 'reports/notifications')
          return json([{ kind: 'unbilled', sheet: Number(parsed.sheet), id: 'invoice-project' }]);
        if (path === 'projects/contacts/client')
          return json([{ assignee: 'Contacto', assignee_email: 'c@example.org' }]);
        if (path === 'projects' && req.method() === 'POST') {
          creates++;
          project = {
            ...req.postDataJSON(),
            id: 'id',
            version: 1,
            invoices: [],
            orders: [],
            client,
            progress: {
              gross: 119,
              issued: 0,
              paid: 0,
              invoiced: 0,
              missing: 0,
              settled: false,
              can_close: false,
              pending_payment: 119,
              pending_invoice: 119,
            },
          };
          return json(project);
        }
        if (path === 'invoices' && req.method() === 'POST') {
          sent.push(req.postDataJSON());
          return json({ ...req.postDataJSON(), id: 'invoice', version: 1 });
        }
        if (path === 'files/invoices/invoice') {
          invoiceUploads++;
          return json({
            entity: 'invoice',
            version: 2,
            id: 'invoice',
            url: '/api/v1/files/invoices/sample.pdf',
          });
        }
        if (path === 'reports/collections')
          return json({
            items: [],
            summary: {
              pending_count: 0,
              overdue_count: 0,
              total_receivable: 0,
              total_receivable_net: 0,
              total_receivable_iva: 0,
              total_overdue: 0,
              total_overdue_net: 0,
              total_overdue_iva: 0,
            },
          });
        if (path === 'files/projects/id') {
          if (++uploads === 1) return route.fulfill({ status: 503, json: {} });
          project.pdf_path = '/api/v1/files/projects/sample.pdf';
          project.version = 2;
          return json({ entity: 'project', id: 'id', version: 2, url: project.pdf_path });
        }
        if (path === 'files/projects/sample.pdf') {
          transfers++;
          if (previewType === 'image')
            return route.fulfill({ contentType: 'image/png', body: image });
          return route.fulfill({
            contentType: 'application/pdf',
            body: previewType === 'invalid' ? Buffer.from('truncated') : invoice.buffer,
          });
        }
        if (path === 'projects/id') return json(project);
        if (path === 'projects/invoice-project' || path === 'projects/' + parsed.sheet)
          return json({
            ...project,
            orders: [{ id: 'order', number: parsed.purchase_order_number }],
            id: 'invoice-project',
            sheet: Number(parsed.sheet),
            pdf_path: null,
          });
        if (path.startsWith('reports/projects/')) return route.fulfill({ status: 404, json: {} });
        return json(empty);
      });
      const button = (name) => page.getByRole('button', { name, exact: true });
      const field = (label) => page.getByLabel(label, { exact: true });
      step = 'abrir folio';
      const base = 'http://127.0.0.1:4288';
      const newProject = () =>
        page.locator('main').getByRole('link', { name: 'Nuevo folio', exact: true }).click();
      await page.goto(base + '/folios');
      await newProject();
      await button('Crear manualmente').click();
      step = 'datos manuales';
      await button('Seleccionar').click();
      await field('N.º de folio').fill('123');
      await field('Título del proyecto').fill('Proyecto de prueba');
      await button('Siguiente').click();
      step = '20 % inicial';
      assert.equal(await field('Porcentaje del costo directo').inputValue(), '20');
      await button('Cancelar').click();
      await newProject();
      step = 'archivo sin texto';
      await field('Importar presupuesto PDF').setInputFiles({
        name: 'incompleto.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-bad'),
      });
      await page.getByText(/Conservamos el PDF/).waitFor();
      await button('Cancelar').click();
      assert.equal(budgets.length, 2);
      for (const [index, pdf] of budgets.entries()) {
        step = 'importar presupuesto ' + index;
        await newProject();
        await field('Importar presupuesto PDF').setInputFiles(pdf);
        await page.getByText(/Revisa los datos y completa/).waitFor();
        const author = await field('Presupuesto realizado por').inputValue();
        assert.ok(author);
        assert.ok(!(await field('Responsable del cliente (opcional)').inputValue()));
        step = 'vista previa local';
        await button('Ver PDF').click();
        await page.locator('canvas:visible').first().waitFor();
        assert.ok(
          await page
            .locator('dialog[open]')
            .first()
            .evaluate((el) => el.clientWidth > 1200),
        );
        await button('Ocultar PDF').click();
        assert.equal(transfers, 0);
        step = 'revisión de presupuesto ' + index;
        await button('Seleccionar').click();
        await button('Siguiente').click();
        const amount = await field('Monto combinado (CLP)').inputValue();
        assert.ok(amount);
        await button('Atrás').click();
        assert.ok((await field('Presupuesto realizado por').inputValue()) === author);
        await button('Siguiente').click();
        assert.ok((await field('Monto combinado (CLP)').inputValue()) === amount);
        await button('Atrás').click();
        assert.equal(creates, 0);
        if (!index) await button('Cancelar').click();
      }
      step = 'responsable y cálculos';
      await page.getByLabel(/Responsables anteriores/).selectOption('0');
      assert.ok((await field('Correo del responsable').inputValue()) === 'c@example.org');
      await button('Siguiente').click();
      await button('Porcentaje (%)').click();
      await field('Porcentaje del costo directo').fill('0');
      await button('Monto fijo ($)').click();
      assert.ok((await field('Monto combinado (CLP)').inputValue()) === '0');
      await field('Monto combinado (CLP)').fill('101');
      await button('Siguiente').click();
      await page.getByText(/Revisa las diferencias del PDF/).waitFor();
      await page.getByLabel(/Revisé las diferencias con el PDF/).check();
      await button('Siguiente').click();
      await button('Siguiente').click();
      step = 'guardado parcial';
      await button('Crear folio').click();
      await button('Reintentar carga').click();
      await button('Documentación').click();
      assert.ok(creates === 1 && uploads === 2 && project.general_expenses === 101);
      step = 'previsualización multipágina';
      await button('Ver documento').click();
      step = 'ver segunda página';
      await button('Siguiente').click();
      step = 'volver a primera página';
      await button('Anterior').click();
      step = 'cerrar vista previa';
      await button('Cerrar').click();
      assert.equal(transfers, 1);
      step = 'descarga';
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        button('Descargar documento').click(),
      ]);
      assert.ok(readFileSync(await download.path()).equals(invoice.buffer));
      assert.ok(download.suggestedFilename() === 'Folio-' + project.sheet + '_Presupuesto.pdf');
      step = 'previsualización de imágenes';
      previewType = 'image';
      await button('Ver documento').click();
      await page.locator('canvas:not([hidden])').waitFor();
      await button('Cerrar').click();
      step = 'documento dañado';
      previewType = 'invalid';
      await button('Ver documento').click();
      await page.getByText(/Puede estar dañado/).waitFor();
      await button('Cerrar').click();
      previewType = 'pdf';
      step = 'notificaciones';
      await button('Notificaciones').click();
      await page.getByRole('dialog').getByText('Por facturar', { exact: true }).click();
      await button('Cancelar').click();
      for (const entry of ['ficha', 'cobranzas']) {
        step = 'importar factura · ' + entry;
        if (entry === 'cobranzas') await page.goto(base + '/cobranzas');
        await button('Registrar factura').click();
        await field('Importar factura PDF').setInputFiles(invoice);
        const suggest = page.getByText('Confirmar sugerencia #' + parsed.sheet);
        if (entry === 'ficha') {
          await suggest.waitFor();
          await field('RUT leído').fill('11111111-1');
          await page.getByText(/no coincide con el cliente/).waitFor();
          assert.equal(await suggest.count(), 0);
          await field('RUT leído').fill(parsed.rut);
        }
        await suggest.click();
        if (entry === 'cobranzas') {
          await page.setViewportSize({ width: 390, height: 844 });
          await button('Ver PDF').click();
          await page.locator('canvas:visible').waitFor();
          await button('Siguiente').click();
          await page.getByLabel('Página 2').waitFor();
          await button('Cerrar').click();
          await page.setViewportSize({ width: 1366, height: 768 });
        }
        assert.ok(
          (await field('Total (CLP)').inputValue()) ===
            Number(parsed.total_amount).toLocaleString('es-CL'),
        );
        assert.equal(
          await field('Orden de compra (opcional)').inputValue(),
          parsed.purchase_order_number,
        );
        await page.getByLabel(/Plazo desde emisión/).selectOption('90');
        assert.ok((await field('Vencimiento').inputValue()) === dueFrom(parsed.issue_date, 90));
        step = 'guardar factura · ' + entry;
        assert.equal(sent.length, invoiceUploads);
        const total = field('Total (CLP)');
        const expected = Number(parsed.total_amount).toLocaleString('es-CL');
        await total.fill('25x000');
        await total.press('Tab');
        assert.equal(await total.inputValue(), expected);
        assert.equal(await total.getAttribute('aria-invalid'), 'true');
        await button('Guardar factura').click();
        assert.equal(await total.evaluate((el) => document.activeElement === el), true);
        assert.equal(sent.length, invoiceUploads);
        await total.press('Escape');
        assert.equal(await total.getAttribute('aria-invalid'), 'false');
        await total.press('Enter');
        assert.equal(await total.inputValue(), expected);
        await button('Guardar factura').click();
        await page.getByText(/Factura guardada/).waitFor();
        assert.equal(sent.length, entry === 'ficha' ? 1 : 2);
        const body = sent.at(-1);
        assert.ok(body.project_id === 'invoice-project');
        for (const key of [
          'net_amount',
          'iva_amount',
          'total_amount',
          'sii_number',
          'issue_date',
          'payment_method',
          'reference_text',
        ])
          assert.ok(String(body[key]) === String(parsed[key]));
        assert.equal(invoiceUploads, sent.length);
      }
      assert.ok(JSON.stringify(sent[0]) === JSON.stringify(sent[1]));
      assert.ok(auth);
      step = 'versión mínima en la web';
      required = true;
      await page.reload();
      await button('Recargar aplicación').waitFor();
      required = false;
      step = 'puente de escritorio simulado';
      await page.addInitScript(() => {
        window.__TAURI_INTERNALS__ = {
          transformCallback: () => 1,
          invoke: async (cmd, params) => {
            if (cmd === 'updates_enabled') return true;
            if (cmd === 'plugin:updater|check')
              return { rid: 1, currentVersion: '0.2.1', version: '0.3.0', rawJson: {} };
            if (cmd === 'save_document') {
              window.savedBytes = params.length;
              return true;
            }
            if (cmd === 'plugin:updater|download_and_install') {
              window.installAttempted = true;
              throw Error('invalid signature');
            }
          },
        };
      });
      await page.goto('http://127.0.0.1:4288/folios/detalle/id');
      await button('Documentación').click();
      await button('Descargar documento').click();
      await page.waitForFunction(() => window.savedBytes > 0);
      assert.equal(await page.evaluate(() => window.savedBytes), invoice.buffer.length);
      step = 'actualizador bloqueado durante edición';
      await button('Agregar orden').click();
      await field('Número de orden').fill('test');
      await button('Actualizar a 0.3.0').click();
      await page.getByText(/Guarda y cierra/).waitFor();
      assert.ok(!(await page.evaluate(() => window.installAttempted)));
      await button('Cancelar').click();
      step = 'error de actualización sin interrupción';
      await button('Actualizar a 0.3.0').click();
      await page.getByText(/No se pudo verificar/).waitFor();
      assert.ok(await page.evaluate(() => window.installAttempted));
      step = 'actualización obligatoria sin autenticación';
      required = true;
      await page.reload();
      await page.getByText('Actualización obligatoria').waitFor();
      assert.equal(await button('Más tarde').count(), 0);
      await page.evaluate(() => {
        localStorage.removeItem('erp_token');
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: 'erp_token',
            storageArea: localStorage,
            newValue: null,
          }),
        );
      });
      await page.locator('form').waitFor();
      await button('Actualizar a 0.3.0').click();
      await page.getByText(/No se pudo verificar/).waitFor();
      assert.ok(await page.evaluate(() => window.installAttempted));
    } catch (error) {
      // No traces, screenshots, request bodies or customer text from the samples.
      throw Error(
        'Error de interfaz en ' +
          step +
          ' (' +
          error.name +
          ' ' +
          (error.stack?.match(/ui.mjs:(\d+)/)?.[1] ?? '') +
          ')',
      );
    } finally {
      await browser?.close();
      await server.close();
    }
  },
);
