// ocr.js — one shared text-recognition worker for screen reading and worksheet uploads.
// Uses Tesseract.js (third-party, Apache-2.0), loaded from a CDN only when first needed.
// Images are processed in the browser; nothing is uploaded.

const OCR_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
let workerPromise = null;

export function getOcrWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      if (!window.Tesseract) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = OCR_SRC; s.onload = resolve; s.onerror = () => reject(new Error('Text recognition could not be loaded. Check your internet connection.'));
          document.head.appendChild(s);
        });
      }
      return window.Tesseract.createWorker('eng');
    })();
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}
