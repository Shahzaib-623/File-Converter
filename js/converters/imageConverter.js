import { stripExt } from '../utils.js';

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(new Error(`Failed to decode image: ${file.name}`));
    };
    img.src = url;
  });
}

export async function convertImages(files, targetFormat, options = {}, onProgress = () => {}) {
  const scale = parseFloat(options.scale || '1');
  const quality = Math.max(0.1, Math.min(1, Number(options.quality || 90) / 100));
  const bgColor = options.bgColor || '#ffffff';
  const mime = targetFormat === 'png' ? 'image/png' : 'image/jpeg';
  const ext = targetFormat === 'png' ? 'png' : 'jpg';

  const outputs = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress(Math.round(((i + 0.3) / files.length) * 100), `Converting ${file.name}...`);

    const img = await loadImageFromFile(file);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    if (mime === 'image/jpeg') {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
    outputs.push({
      blob,
      name: `${stripExt(file.name)}.${ext}`,
      width: w,
      height: h
    });
    onProgress(Math.round(((i + 1) / files.length) * 100), `Converted ${i + 1} of ${files.length}`);
  }

  return outputs;
}

export async function imagesToPdf(files, options = {}, onProgress = () => {}) {
  const { PDFDocument } = window.PDFLib;
  const pdfDoc = await PDFDocument.create();
  const pageSizeMode = options.pageSize || 'a4';
  const margin = Number(options.margin ?? 24);

  const SIZES = {
    a4: [595.28, 841.89],
    letter: [612, 792]
  };

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    onProgress(Math.round(((i + 0.2) / files.length) * 90), `Embedding ${file.name}...`);

    // Normalize via canvas if WebP or non-standard, or embed directly for PNG/JPG
    let bytes = await file.arrayBuffer();
    let embedded;
    const type = file.type.toLowerCase();

    if (type.includes('png')) {
      embedded = await pdfDoc.embedPng(bytes);
    } else if (type.includes('jpeg') || type.includes('jpg')) {
      embedded = await pdfDoc.embedJpg(bytes);
    } else {
      const img = await loadImageFromFile(file);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      const pngBlob = await new Promise(res => c.toBlob(res, 'image/png'));
      embedded = await pdfDoc.embedPng(await pngBlob.arrayBuffer());
    }

    const imgW = embedded.width;
    const imgH = embedded.height;

    let pageW, pageH;
    if (pageSizeMode === 'fit') {
      pageW = imgW + margin * 2;
      pageH = imgH + margin * 2;
    } else {
      const [baseW, baseH] = SIZES[pageSizeMode] || SIZES.a4;
      if (imgW > imgH) {
        pageW = baseH;
        pageH = baseW;
      } else {
        pageW = baseW;
        pageH = baseH;
      }
    }

    const page = pdfDoc.addPage([pageW, pageH]);
    const availW = Math.max(10, pageW - margin * 2);
    const availH = Math.max(10, pageH - margin * 2);
    const ratio = Math.min(availW / imgW, availH / imgH);
    const drawW = imgW * ratio;
    const drawH = imgH * ratio;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  onProgress(96, 'Finalizing PDF document...');
  const pdfBytes = await pdfDoc.save();
  onProgress(100, 'Done!');
  return [{
    blob: new Blob([pdfBytes], { type: 'application/pdf' }),
    name: files.length === 1 ? `${stripExt(files[0].name)}.pdf` : 'images-combined.pdf'
  }];
}

export async function pdfToImages(file, options = {}, onProgress = () => {}) {
  const format = options.format === 'jpeg' ? 'jpeg' : 'png';
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const mime = `image/${format}`;
  const scale = parseFloat(options.scale || '2');

  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await window.pdfjsLib.getDocument({ data }).promise;
  const total = pdf.numPages;
  const outputs = [];
  const baseName = stripExt(file.name);

  for (let p = 1; p <= total; p++) {
    onProgress(Math.round(((p - 0.5) / total) * 100), `Rendering page ${p} of ${total}...`);
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');

    if (format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await new Promise(res => canvas.toBlob(res, mime, 0.92));
    outputs.push({
      blob,
      name: `${baseName}-page-${p}.${ext}`,
      dataUrl: canvas.toDataURL(mime, 0.85)
    });
    onProgress(Math.round((p / total) * 100), `Rendered page ${p} of ${total}`);
  }

  return outputs;
}
