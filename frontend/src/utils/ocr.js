import coreUrl from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';
import { createWorker, PSM } from 'tesseract.js';
import workerUrl from 'tesseract.js/dist/worker.min.js?url';
import englishUrl from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';

const absolute = (url) => new URL(url, window.location.href).href;

/** Reads the words in pictures of pages, as lines of { text, x, y, page, width }. It all happens in this browser: nothing is sent anywhere. */
export async function readPictures(canvases) {
  // The library adds "/eng.traineddata.gz" to langPath. After a "?" that is ignored, so the built file is found under its own name.
  const worker = await createWorker('eng', 1, { workerPath: absolute(workerUrl), corePath: absolute(coreUrl), langPath: `${absolute(englishUrl)}?`, cacheMethod: 'none' });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const lines = [];
    for (const [page, canvas] of canvases.entries()) {
      const { data: { blocks } } = await worker.recognize(canvas, {}, { blocks: true });
      canvas.width = 0; // Frees its memory.
      const words = (blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))).filter((w) => w.confidence > 30);
      const rows = [];
      words.map(({ text, bbox }) => ({ text, x: bbox.x0, y: (bbox.y0 + bbox.y1) / 2, height: bbox.y1 - bbox.y0, page: page + 1, width: bbox.x1 - bbox.x0 })).sort((a, b) => a.y - b.y).forEach((word) => {
        const row = rows.find((r) => Math.abs(r[0].y - word.y) < Math.max(12, Math.min(r[0].height, word.height) * 0.6));
        if (row) row.push(word);
        else rows.push([word]);
      });
      lines.push(...rows.map((r) => r.sort((a, b) => a.x - b.x)));
    }
    return lines;
  } finally {
    await worker.terminate();
  }
}
