import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseClassSheet } from './classsheet.js';
import { parseDetails, parseGradesheet } from './gradesheet.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

async function pdfLines(data) {
  const task = pdfjs.getDocument({ data });
  try {
    const pdf = await task.promise;
    const lines = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 30); n += 1) {
      const { items } = await (await pdf.getPage(n)).getTextContent();
      const rows = [];
      items.filter((i) => i.str?.trim()).forEach((i) => {
        const [x, y] = [i.transform[4], i.transform[5]];
        let row = rows.find((r) => Math.abs(r.y - y) < 4);
        if (!row) rows.push((row = { y, cells: [] }));
        row.cells.push({ text: i.str, x, y: row.y, page: n, width: i.width });
      });
      lines.push(...rows.sort((a, b) => b.y - a.y).map((r) => r.cells.sort((a, b) => a.x - b.x)));
    }
    return lines;
  } finally {
    task.destroy();
  }
}

/** Reads a scan: every page is drawn large enough for the small print, then its words are recognised. */
let last = Promise.resolve();
/** One scan at a time, since each takes a lot of memory. */
const inTurn = (read) => { last = last.then(read, read); return last; };
async function scanLines(data) {
  const task = pdfjs.getDocument({ data });
  try {
    const pdf = await task.promise;
    const canvases = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 2); n += 1) {
      const page = await pdf.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 2200 / Math.max(size.width, 1) });
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [Math.round(viewport.width), Math.round(viewport.height)];
      await page.render({ canvas, viewport }).promise;
      canvases.push(canvas);
    }
    const { readPictures } = await import('./ocr.js');
    return await readPictures(canvases);
  } finally {
    task.destroy();
  }
}

/** The main part of a .docx, which is a zip file. */
async function docxXml(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) return null;
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n -= 1) {
    const nameLength = view.getUint16(at + 28, true);
    if (new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength)) === 'word/document.xml') {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packed = new Blob([new Uint8Array(buffer, start, view.getUint32(at + 20, true))]);
      return view.getUint16(at + 10, true) === 8 ? new Response(packed.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : packed.text();
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return null;
}

async function docxLines(buffer) {
  const xml = await docxXml(buffer);
  if (!xml) return [];
  const all = (node, name) => [...node.getElementsByTagNameNS('*', name)];
  const textOf = (node) => all(node, 'p').map((p) => [...p.getElementsByTagNameNS('*', '*')].map((e) => ({ t: e.textContent, tab: ' ', br: ' ' })[e.localName] ?? '').join('')).join(' ');
  const body = all(new DOMParser().parseFromString(xml, 'application/xml'), 'body')[0];
  // Cells are given a position per column, so a figure can be matched with its heading.
  return [...(body?.children ?? [])].flatMap((node) => {
    if (node.localName === 'tbl') return all(node, 'tr').map((row) => all(row, 'tc').map((cell, i) => ({ text: textOf(cell), x: i * 200 })));
    return node.localName === 'p' ? [[{ text: textOf({ getElementsByTagNameNS: () => [node] }), x: 0 }]] : [];
  });
}

/** What a class 10 or class 12 marksheet says: { score, details }. A scan is read as a picture, which takes some seconds. */
export async function readClassSheet(buffer, contentType, level) {
  try {
    if (contentType !== 'application/pdf') return parseClassSheet(contentType.includes('wordprocessingml') ? await docxLines(buffer) : [], level);
    // Each reading takes its data away, so it gets a copy.
    const lines = await pdfLines(new Uint8Array(buffer.slice(0)));
    return parseClassSheet(lines.flat().length < 20 ? await inTurn(() => scanLines(new Uint8Array(buffer.slice(0)))) : lines, level);
  } catch {
    return { score: null, details: {} };
  }
}

/** What one uploaded file says. Empty when it is a scan, an old .doc, or laid out in a way we cannot read. */
export async function readGradesheet(buffer, contentType, semester) {
  try {
    const lines = contentType === 'application/pdf' ? await pdfLines(new Uint8Array(buffer)) : contentType.includes('wordprocessingml') ? await docxLines(buffer) : [];
    return { results: parseGradesheet(lines, semester), details: parseDetails(lines) };
  } catch {
    // Protected or damaged files are filled in by hand.
  }
  return { results: [], details: {} };
}
