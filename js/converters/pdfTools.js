import { stripExt } from '../utils.js';

export async function mergePdfs(files, onProgress = () => {}) {
  const { PDFDocument } = window.PDFLib;
  const merged = await PDFDocument.create();

  for (let i = 0; i < files.length; i++) {
    onProgress(Math.round(((i + 0.3) / files.length) * 90), `Merging ${files[i].name}...`);
    const bytes = await files[i].arrayBuffer();
    const src = await PDFDocument.load(bytes);
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach(p => merged.addPage(p));
  }

  onProgress(95, 'Saving merged PDF...');
  const outBytes = await merged.save();
  onProgress(100, 'Complete!');
  return [{
    blob: new Blob([outBytes], { type: 'application/pdf' }),
    name: 'merged-document.pdf'
  }];
}

function parsePageRanges(rangeStr, totalPages) {
  const indices = new Set();
  const parts = String(rangeStr || '1').split(',').map(s => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [aStr, bStr] = part.split('-');
      const a = Math.max(1, parseInt(aStr, 10) || 1);
      const b = Math.min(totalPages, parseInt(bStr, 10) || totalPages);
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
        indices.add(i - 1);
      }
    } else {
      const p = parseInt(part, 10);
      if (p >= 1 && p <= totalPages) indices.add(p - 1);
    }
  }
  return Array.from(indices).sort((a, b) => a - b);
}

export async function splitPdf(file, options = {}, onProgress = () => {}) {
  const { PDFDocument } = window.PDFLib;
  const srcBytes = await file.arrayBuffer();
  const srcDoc = await PDFDocument.load(srcBytes);
  const total = srcDoc.getPageCount();
  const baseName = stripExt(file.name);

  if (options.mode === 'all') {
    const outputs = [];
    for (let i = 0; i < total; i++) {
      onProgress(Math.round(((i + 1) / total) * 100), `Extracting page ${i + 1} of ${total}...`);
      const single = await PDFDocument.create();
      const [copied] = await single.copyPages(srcDoc, [i]);
      single.addPage(copied);
      const bytes = await single.save();
      outputs.push({
        blob: new Blob([bytes], { type: 'application/pdf' }),
        name: `${baseName}-page-${i + 1}.pdf`
      });
    }
    return outputs;
  }

  const indices = parsePageRanges(options.ranges, total);
  if (indices.length === 0) {
    throw new Error(`No valid pages matched "${options.ranges}" (PDF has ${total} pages).`);
  }

  onProgress(60, `Extracting ${indices.length} selected page(s)...`);
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, indices);
  copied.forEach(p => outDoc.addPage(p));
  const outBytes = await outDoc.save();
  onProgress(100, 'Complete!');
  return [{
    blob: new Blob([outBytes], { type: 'application/pdf' }),
    name: `${baseName}-extracted.pdf`
  }];
}

export async function watermarkAndNumberPdf(file, options = {}, onProgress = () => {}) {
  const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
  onProgress(25, 'Loading PDF...');
  const pdfDoc = await PDFDocument.load(await file.arrayBuffer());
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const wmText = (options.watermarkText || '').trim();
  const opacity = Math.max(0.05, Math.min(0.9, Number(options.opacity || 22) / 100));
  const addNums = options.addPageNumbers !== false;
  const pages = pdfDoc.getPages();

  pages.forEach((page, idx) => {
    onProgress(30 + Math.round(((idx + 1) / pages.length) * 60), `Stamping page ${idx + 1} of ${pages.length}...`);
    const { width, height } = page.getSize();

    if (wmText) {
      const fontSize = Math.max(24, Math.min(64, width * 0.08));
      const textWidth = fontBold.widthOfTextAtSize(wmText, fontSize);
      page.drawText(wmText, {
        x: width / 2 - textWidth * 0.35,
        y: height / 2 - textWidth * 0.25,
        size: fontSize,
        font: fontBold,
        color: rgb(0.9, 0.2, 0.18),
        opacity,
        rotate: degrees(38)
      });
    }

    if (addNums) {
      const label = `Page ${idx + 1} of ${pages.length}`;
      const size = 10;
      const lw = fontReg.widthOfTextAtSize(label, size);
      page.drawText(label, {
        x: (width - lw) / 2,
        y: 18,
        size,
        font: fontReg,
        color: rgb(0.35, 0.4, 0.48)
      });
    }
  });

  onProgress(96, 'Saving stamped PDF...');
  const outBytes = await pdfDoc.save();
  onProgress(100, 'Complete!');
  return [{
    blob: new Blob([outBytes], { type: 'application/pdf' }),
    name: `${stripExt(file.name)}-stamped.pdf`
  }];
}
