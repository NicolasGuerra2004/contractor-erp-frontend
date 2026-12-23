import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { normalizePdf, type TextCell } from './extract.ts';

GlobalWorkerOptions.workerSrc = worker;

export async function openPdf(blob: Blob) {
  if (!blob.size || blob.size > 10 * 1024 * 1024) throw Error('Tamaño inválido');
  const task = getDocument({
    data: await blob.arrayBuffer(),
    verbosity: 0,
    stopAtErrors: true,
    maxImageSize: 16_000_000,
    useWasm: false,
  });
  try {
    return { task, doc: await task.promise };
  } catch (error) {
    await task.destroy();
    throw error;
  }
}

export async function readPdf(file: File, signal?: AbortSignal) {
  const { task, doc } = await openPdf(file);
  try {
    const pages: TextCell[][] = [];
    if (doc.numPages > 50) throw Error('Demasiadas páginas');
    for (let p = 1; p <= doc.numPages; p++) {
      signal?.throwIfAborted();
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const cells: TextCell[] = [];
      for (const item of content.items) {
        if ('str' in item && item.str.trim())
          cells.push({
            x: item.transform[4],
            y: item.transform[5],
            width: item.width,
            text: normalizePdf(item.str),
            original: item.str,
          });
      }
      if (cells.length > 20000) throw Error('Página demasiado grande');
      pages.push(cells);
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
