import { stripExt, escapeHtml } from '../utils.js';

/**
 * WORD (.docx) -> PDF
 */
export async function wordToPdf(file, options = {}, onProgress = () => {}) {
  onProgress(15, 'Reading Word document...');
  const arrayBuffer = await file.arrayBuffer();
  const result = await window.mammoth.convertToHtml({ arrayBuffer });
  const htmlContent = result.value || '<p>(Empty document)</p>';

  onProgress(40, 'Laying out pages...');
  const pageSize = options.pageSize === 'letter' ? 'letter' : 'a4';
  const marginMap = { narrow: 28, normal: 48, wide: 72 };
  const padPx = marginMap[options.margin || 'normal'] || 48;

  // Render into offscreen container with clean editorial typography
  const container = document.createElement('div');
  container.style.cssText = `
    position: fixed;
    left: -9999px;
    top: 0;
    width: ${pageSize === 'letter' ? 816 : 794}px;
    background: #ffffff;
    color: #111827;
    padding: ${padPx}px;
    font-family: 'Inter', 'Segoe UI', Arial, sans-serif;
    font-size: 14px;
    line-height: 1.6;
    box-sizing: border-box;
  `;
  container.innerHTML = `
    <style>
      .docx-render h1 { font-size: 24px; font-weight: 700; margin: 0 0 14px; color: #0f172a; }
      .docx-render h2 { font-size: 19px; font-weight: 700; margin: 18px 0 10px; color: #1e293b; }
      .docx-render h3 { font-size: 16px; font-weight: 600; margin: 14px 0 8px; }
      .docx-render p { margin: 0 0 10px; }
      .docx-render table { width: 100%; border-collapse: collapse; margin: 14px 0; }
      .docx-render th, .docx-render td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; font-size: 13px; }
      .docx-render th { background: #f1f5f9; font-weight: 700; }
      .docx-render img { max-width: 100%; height: auto; margin: 10px 0; }
      .docx-render ul, .docx-render ol { margin: 8px 0 12px 22px; }
    </style>
    <div class="docx-render">${htmlContent}</div>
  `;
  document.body.appendChild(container);

  try {
    onProgress(65, 'Rendering document pages...');
    const canvas = await window.html2canvas(container, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true
    });

    onProgress(85, 'Building PDF...');
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'pt',
      format: pageSize
    });

    const pdfW = pdf.internal.pageSize.getWidth();
    const pdfH = pdf.internal.pageSize.getHeight();
    const imgW = pdfW;
    const pageCanvasH = Math.floor((pdfH / pdfW) * canvas.width);

    let offsetY = 0;
    let pageIndex = 0;
    while (offsetY < canvas.height) {
      const sliceH = Math.min(pageCanvasH, canvas.height - offsetY);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = sliceH;
      const sCtx = sliceCanvas.getContext('2d');
      sCtx.fillStyle = '#ffffff';
      sCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      sCtx.drawImage(canvas, 0, offsetY, canvas.width, sliceH, 0, 0, canvas.width, sliceH);

      if (pageIndex > 0) pdf.addPage();
      const slicePdfH = (sliceH / canvas.width) * imgW;
      pdf.addImage(sliceCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, imgW, slicePdfH);

      offsetY += sliceH;
      pageIndex++;
    }

    onProgress(100, 'Complete!');
    return {
      outputs: [{
        blob: pdf.output('blob'),
        name: `${stripExt(file.name)}.pdf`
      }],
      previewHtml: `<div style="background:#fff;color:#111827;padding:20px;border-radius:8px;">${htmlContent}</div>`
    };
  } finally {
    container.remove();
  }
}

/**
 * PDF -> WORD (.docx)
 */
export async function pdfToWord(file, options = {}, onProgress = () => {}) {
  const preserveBreaks = options.preserveBreaks !== false;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await window.pdfjsLib.getDocument({ data }).promise;
  const total = pdf.numPages;

  const docParagraphsXml = [];
  const previewChunks = [];

  for (let p = 1; p <= total; p++) {
    onProgress(Math.round((p / total) * 80), `Extracting text from page ${p} of ${total}...`);
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Group items by baseline Y
    const lines = [];
    for (const item of content.items) {
      const text = item.str;
      if (!text || !text.trim()) continue;
      const y = Math.round(item.transform[5]);
      const x = item.transform[4];
      const fontSize = Math.abs(item.transform[0]) || Math.abs(item.transform[3]) || 11;

      let line = lines.find(l => Math.abs(l.y - y) <= 4);
      if (!line) {
        line = { y, items: [], maxFont: fontSize };
        lines.push(line);
      }
      line.items.push({ x, text, fontSize });
      if (fontSize > line.maxFont) line.maxFont = fontSize;
    }

    lines.sort((a, b) => b.y - a.y);

    for (const line of lines) {
      line.items.sort((a, b) => a.x - b.x);
      const lineStr = line.items.map(it => it.text).join(' ').replace(/\s+/g, ' ').trim();
      if (!lineStr) continue;

      const isHeading = line.maxFont >= 16;
      const szHalfPt = Math.max(18, Math.min(48, Math.round(line.maxFont * 2)));
      const escaped = escapeXml(lineStr);

      docParagraphsXml.push(
        `<w:p><w:r><w:rPr>${isHeading ? '<w:b/>' : ''}<w:sz w:val="${szHalfPt}"/></w:rPr><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`
      );
      previewChunks.push(isHeading ? `<h4>${escapeHtml(lineStr)}</h4>` : `<p>${escapeHtml(lineStr)}</p>`);
    }

    if (preserveBreaks && p < total) {
      docParagraphsXml.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      previewChunks.push('<hr style="border:none;border-top:1px dashed #cbd5e1;margin:14px 0;">');
    }
  }

  onProgress(90, 'Packaging Word (.docx) file...');
  const zip = new window.JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);
  zip.folder('_rels').file('.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);
  zip.folder('word').file('document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${docParagraphsXml.join('')}<w:sectPr/></w:body>
</w:document>`);

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });

  onProgress(100, 'Complete!');
  return {
    outputs: [{
      blob,
      name: `${stripExt(file.name)}.docx`
    }],
    previewHtml: `<div style="background:#fff;color:#111827;padding:18px;border-radius:8px;">${previewChunks.join('')}</div>`
  };
}

/**
 * EXCEL (.xlsx / .xls / .csv) -> PDF
 */
export async function excelToPdf(file, options = {}, onProgress = () => {}) {
  onProgress(20, 'Parsing spreadsheet workbook...');
  const buf = await file.arrayBuffer();
  const wb = window.XLSX.read(buf, { type: 'array' });

  const orientation = options.orientation === 'portrait' ? 'portrait' : 'landscape';
  const theme = options.theme || 'grid';
  const allSheets = options.allSheets !== false;

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation, unit: 'pt', format: 'a4' });

  const sheetNames = allSheets ? wb.SheetNames : [wb.SheetNames[0]];
  const previewBlocks = [];

  sheetNames.forEach((sheetName, idx) => {
    onProgress(30 + Math.round(((idx + 1) / sheetNames.length) * 60), `Rendering sheet "${sheetName}"...`);
    const ws = wb.Sheets[sheetName];
    const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

    // Trim completely empty trailing rows
    const cleanRows = rows.filter(r => r.some(cell => String(cell).trim() !== ''));
    if (cleanRows.length === 0) return;

    if (idx > 0) pdf.addPage();
    pdf.setFontSize(13);
    pdf.setTextColor(15, 23, 42);
    pdf.text(sheetName, 36, 36);

    const head = [cleanRows[0].map(c => String(c ?? ''))];
    const body = cleanRows.slice(1).map(r => r.map(c => String(c ?? '')));

    pdf.autoTable({
      startY: 48,
      head,
      body,
      theme,
      margin: { left: 36, right: 36, top: 40, bottom: 36 },
      styles: { fontSize: 8.5, cellPadding: 4, overflow: 'linebreak' },
      headStyles: { fillColor: [5, 150, 105], textColor: 255, fontStyle: 'bold' }
    });

    const htmlTable = window.XLSX.utils.sheet_to_html(ws);
    previewBlocks.push(`<h4 style="margin:8px 0;">Sheet: ${escapeHtml(sheetName)}</h4>${htmlTable}`);
  });

  onProgress(100, 'Complete!');
  return {
    outputs: [{
      blob: pdf.output('blob'),
      name: `${stripExt(file.name)}.pdf`
    }],
    previewHtml: previewBlocks.join('<hr style="margin:16px 0;border:none;border-top:1px solid #cbd5e1;"/>')
  };
}

/**
 * PDF -> EXCEL (.xlsx / .csv)
 */
export async function pdfToExcel(file, options = {}, onProgress = () => {}) {
  const outputFormat = options.outputFormat === 'csv' ? 'csv' : 'xlsx';
  const mergePages = Boolean(options.mergePages);
  const colTol = Number(options.colTolerance || 18);

  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await window.pdfjsLib.getDocument({ data }).promise;
  const total = pdf.numPages;

  const wb = window.XLSX.utils.book_new();
  const mergedRows = [];
  const previewBlocks = [];

  for (let p = 1; p <= total; p++) {
    onProgress(Math.round((p / total) * 85), `Extracting table grid from page ${p} of ${total}...`);
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Cluster items by Y-coordinate into rows
    const rawRows = [];
    for (const item of content.items) {
      const str = item.str;
      if (!str || !str.trim()) continue;
      const x = item.transform[4];
      const y = item.transform[5];
      let row = rawRows.find(r => Math.abs(r.y - y) <= 5);
      if (!row) {
        row = { y, cells: [] };
        rawRows.push(row);
      }
      row.cells.push({ x, str: str.trim() });
    }

    rawRows.sort((a, b) => b.y - a.y);

    // Infer column X anchors across all rows on this page
    const allXs = [];
    for (const r of rawRows) {
      r.cells.sort((a, b) => a.x - b.x);
      for (const c of r.cells) {
        const match = allXs.find(ax => Math.abs(ax - c.x) <= colTol);
        if (match === undefined) allXs.push(c.x);
      }
    }
    allXs.sort((a, b) => a - b);

    const grid = rawRows.map(r => {
      const rowArr = new Array(Math.max(1, allXs.length)).fill('');
      for (const c of r.cells) {
        let bestIdx = 0;
        let bestDist = Infinity;
        allXs.forEach((ax, idx) => {
          const d = Math.abs(ax - c.x);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
          }
        });
        rowArr[bestIdx] = rowArr[bestIdx] ? `${rowArr[bestIdx]} ${c.str}` : c.str;
      }
      return rowArr;
    });

    if (mergePages) {
      mergedRows.push(...grid);
    } else {
      const ws = window.XLSX.utils.aoa_to_sheet(grid.length ? grid : [['(No text detected)']]);
      window.XLSX.utils.book_append_sheet(wb, ws, `Page ${p}`);
      previewBlocks.push(`<h4 style="margin:8px 0;">Page ${p}</h4>${window.XLSX.utils.sheet_to_html(ws)}`);
    }
  }

  if (mergePages) {
    const ws = window.XLSX.utils.aoa_to_sheet(mergedRows.length ? mergedRows : [['(No text detected)']]);
    window.XLSX.utils.book_append_sheet(wb, ws, 'Extracted Data');
    previewBlocks.push(window.XLSX.utils.sheet_to_html(ws));
  }

  onProgress(95, 'Generating spreadsheet file...');
  let blob;
  if (outputFormat === 'csv') {
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const csvStr = window.XLSX.utils.sheet_to_csv(firstSheet);
    blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
  } else {
    const arr = window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    blob = new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  onProgress(100, 'Complete!');
  return {
    outputs: [{
      blob,
      name: `${stripExt(file.name)}.${outputFormat}`
    }],
    previewHtml: previewBlocks.join('')
  };
}

/**
 * POWERPOINT (.pptx) -> PDF
 */
export async function pptToPdf(file, options = {}, onProgress = () => {}) {
  const scale = parseFloat(options.scale || '2');
  onProgress(10, 'Unpacking PPTX archive...');
  const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
  const parser = new DOMParser();

  // Read slide size & slide order from presentation.xml
  const presXmlText = await zip.file('ppt/presentation.xml')?.async('text');
  if (!presXmlText) throw new Error('Invalid PPTX file: missing ppt/presentation.xml');
  const presDoc = parser.parseFromString(presXmlText, 'application/xml');

  const sldSz = presDoc.getElementsByTagNameNS('*', 'sldSz')[0];
  const emuW = Number(sldSz?.getAttribute('cx') || 9144000); // default 10 in
  const emuH = Number(sldSz?.getAttribute('cy') || 5143500); // default 5.625 in (16:9)

  // Map rId -> target slide path
  const presRelsText = await zip.file('ppt/_rels/presentation.xml.rels')?.async('text');
  const relMap = {};
  if (presRelsText) {
    const relsDoc = parser.parseFromString(presRelsText, 'application/xml');
    for (const rel of relsDoc.getElementsByTagName('Relationship')) {
      relMap[rel.getAttribute('Id')] = rel.getAttribute('Target');
    }
  }

  const slidePaths = [];
  for (const sldId of presDoc.getElementsByTagNameNS('*', 'sldId')) {
    const rId = sldId.getAttribute('r:id') || sldId.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const target = relMap[rId];
    if (target) {
      slidePaths.push(target.startsWith('/') ? target.slice(1) : `ppt/${target.replace(/^\.\.\//, '')}`);
    }
  }

  if (slidePaths.length === 0) {
    // Fallback: sorted slide*.xml
    Object.keys(zip.files)
      .filter(p => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))
      .forEach(p => slidePaths.push(p));
  }

  const basePxW = 960;
  const basePxH = Math.round(basePxW * (emuH / emuW));
  const canvasW = Math.round(basePxW * scale);
  const canvasH = Math.round(basePxH * scale);

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({
    orientation: basePxW >= basePxH ? 'landscape' : 'portrait',
    unit: 'pt',
    format: [basePxW * 0.75, basePxH * 0.75]
  });

  const previewThumbs = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    onProgress(15 + Math.round(((i + 0.5) / slidePaths.length) * 80), `Rendering slide ${i + 1} of ${slidePaths.length}...`);

    const slideXml = await zip.file(slidePath)?.async('text');
    if (!slideXml) continue;
    const sDoc = parser.parseFromString(slideXml, 'application/xml');

    // Load slide rels for embedded images
    const slideFileName = slidePath.split('/').pop();
    const slideRelsPath = `ppt/slides/_rels/${slideFileName}.rels`;
    const slideRels = {};
    const sRelText = await zip.file(slideRelsPath)?.async('text');
    if (sRelText) {
      const srDoc = parser.parseFromString(sRelText, 'application/xml');
      for (const rel of srDoc.getElementsByTagName('Relationship')) {
        slideRels[rel.getAttribute('Id')] = rel.getAttribute('Target');
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // Background
    let bgColor = '#ffffff';
    const bgEl = sDoc.getElementsByTagNameNS('*', 'bg')[0];
    if (bgEl) {
      const srgb = bgEl.getElementsByTagNameNS('*', 'srgbClr')[0];
      if (srgb) bgColor = '#' + srgb.getAttribute('val');
    }
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, basePxW, basePxH);

    const emuToX = (emu) => (Number(emu) / emuW) * basePxW;
    const emuToY = (emu) => (Number(emu) / emuH) * basePxH;

    // Render shapes & pictures in spTree order
    const spTree = sDoc.getElementsByTagNameNS('*', 'spTree')[0];
    if (spTree) {
      for (const child of Array.from(spTree.children)) {
        const local = child.localName;
        if (local === 'pic') {
          const off = child.getElementsByTagNameNS('*', 'off')[0];
          const ext = child.getElementsByTagNameNS('*', 'ext')[0];
          const blip = child.getElementsByTagNameNS('*', 'blip')[0];
          const rEmbed = blip?.getAttribute('r:embed') || blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
          if (off && ext && rEmbed && slideRels[rEmbed]) {
            const mediaRel = slideRels[rEmbed].replace(/^\.\.\//, 'ppt/');
            const mediaFile = zip.file(mediaRel);
            if (mediaFile) {
              const b64 = await mediaFile.async('base64');
              const extName = mediaRel.split('.').pop().toLowerCase();
              const imgObj = await loadImgSrc(`data:image/${extName === 'jpg' ? 'jpeg' : extName};base64,${b64}`);
              ctx.drawImage(imgObj, emuToX(off.getAttribute('x')), emuToY(off.getAttribute('y')), emuToX(ext.getAttribute('cx')), emuToY(ext.getAttribute('cy')));
            }
          }
        } else if (local === 'sp') {
          const spPr = child.getElementsByTagNameNS('*', 'spPr')[0];
          const off = spPr?.getElementsByTagNameNS('*', 'off')[0];
          const ext = spPr?.getElementsByTagNameNS('*', 'ext')[0];
          if (!off || !ext) continue;
          const x = emuToX(off.getAttribute('x'));
          const y = emuToY(off.getAttribute('y'));
          const w = emuToX(ext.getAttribute('cx'));
          const h = emuToY(ext.getAttribute('cy'));

          // Shape fill
          const directFill = Array.from(spPr.children).find(c => c.localName === 'solidFill');
          const fillClr = directFill?.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val');
          if (fillClr) {
            ctx.fillStyle = '#' + fillClr;
            ctx.fillRect(x, y, w, h);
          }

          // Text body
          const txBody = child.getElementsByTagNameNS('*', 'txBody')[0];
          if (txBody) {
            let curY = y + 18;
            const paras = txBody.getElementsByTagNameNS('*', 'p');
            for (const pEl of paras) {
              const runs = pEl.getElementsByTagNameNS('*', 'r');
              let lineText = '';
              let fontSizePt = 16;
              let isBold = false;
              let textColor = bgColor.toLowerCase() === '#0f172a' ? '#ffffff' : '#111827';

              for (const rEl of runs) {
                const rPr = rEl.getElementsByTagNameNS('*', 'rPr')[0];
                if (rPr) {
                  if (rPr.getAttribute('sz')) fontSizePt = Number(rPr.getAttribute('sz')) / 100;
                  if (rPr.getAttribute('b') === '1') isBold = true;
                  const clr = rPr.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val');
                  if (clr) textColor = '#' + clr;
                }
                const tEl = rEl.getElementsByTagNameNS('*', 't')[0];
                if (tEl) lineText += tEl.textContent;
              }
              if (!lineText.trim()) {
                curY += 12;
                continue;
              }
              const pxFont = Math.max(10, Math.round(fontSizePt * 1.15));
              ctx.font = `${isBold ? 'bold ' : ''}${pxFont}px sans-serif`;
              ctx.fillStyle = textColor;
              curY = drawWrappedText(ctx, lineText, x + 8, curY, Math.max(40, w - 16), pxFont * 1.3);
              curY += 6;
            }
          }
        }
      }
    }

    if (i > 0) pdf.addPage([basePxW * 0.75, basePxH * 0.75], basePxW >= basePxH ? 'landscape' : 'portrait');
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(dataUrl, 'JPEG', 0, 0, basePxW * 0.75, basePxH * 0.75);
    previewThumbs.push(`<div class="page-thumb-card"><img src="${dataUrl}" alt="Slide ${i + 1}" /><div class="page-thumb-controls"><span>Slide ${i + 1}</span></div></div>`);
  }

  onProgress(100, 'Complete!');
  return {
    outputs: [{
      blob: pdf.output('blob'),
      name: `${stripExt(file.name)}.pdf`
    }],
    previewHtml: `<div class="pages-grid">${previewThumbs.join('')}</div>`
  };
}

/**
 * PDF -> POWERPOINT (.pptx)
 */
export async function pdfToPpt(file, options = {}, onProgress = () => {}) {
  const mode = options.mode === 'editable' ? 'editable' : 'image';
  const aspect = options.aspect || 'auto';

  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await window.pdfjsLib.getDocument({ data }).promise;
  const total = pdf.numPages;

  const pptx = new window.PptxGenJS();
  if (aspect === '4x3') pptx.layout = 'LAYOUT_4x3';
  else pptx.layout = 'LAYOUT_16x9';

  const slideWIn = aspect === '4x3' ? 10 : 10;
  const slideHIn = aspect === '4x3' ? 7.5 : 5.625;
  const previewThumbs = [];

  for (let p = 1; p <= total; p++) {
    onProgress(Math.round((p / total) * 85), `Converting PDF page ${p} of ${total} to slide...`);
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 2 });

    const canvas = document.createElement('canvas');
    canvas.width = vp.width;
    canvas.height = vp.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const imgData = canvas.toDataURL('image/png');
    previewThumbs.push(`<div class="page-thumb-card"><img src="${imgData}" alt="Page ${p}" /><div class="page-thumb-controls"><span>Slide ${p}</span></div></div>`);

    const slide = pptx.addSlide();
    if (mode === 'image') {
      // Fit image preserving aspect ratio inside slide
      const pageAspect = vp.width / vp.height;
      const slideAspect = slideWIn / slideHIn;
      let w = slideWIn, h = slideHIn, x = 0, y = 0;
      if (pageAspect > slideAspect) {
        h = slideWIn / pageAspect;
        y = (slideHIn - h) / 2;
      } else {
        w = slideHIn * pageAspect;
        x = (slideWIn - w) / 2;
      }
      slide.addImage({ data: imgData, x, y, w, h });
    } else {
      // Editable text boxes extracted from PDF text layer
      const vp1 = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const lines = [];
      for (const item of content.items) {
        if (!item.str || !item.str.trim()) continue;
        const y = item.transform[5];
        const x = item.transform[4];
        const fontSize = Math.abs(item.transform[0]) || 12;
        let line = lines.find(l => Math.abs(l.y - y) <= 4);
        if (!line) {
          line = { y, x, fontSize, texts: [] };
          lines.push(line);
        }
        line.x = Math.min(line.x, x);
        line.texts.push({ x, str: item.str });
      }
      lines.sort((a, b) => b.y - a.y);

      for (const line of lines) {
        line.texts.sort((a, b) => a.x - b.x);
        const text = line.texts.map(t => t.str).join(' ').trim();
        if (!text) continue;
        const normX = Math.max(0.2, (line.x / vp1.width) * slideWIn);
        const normY = Math.max(0.15, ((vp1.height - line.y) / vp1.height) * slideHIn - 0.15);
        slide.addText(text, {
          x: normX,
          y: normY,
          w: Math.max(1.5, slideWIn - normX - 0.3),
          h: 0.4,
          fontSize: Math.max(9, Math.min(32, Math.round(line.fontSize * 0.9))),
          color: '111827'
        });
      }
    }
  }

  onProgress(95, 'Packaging PowerPoint (.pptx)...');
  const blob = await pptx.write({ outputType: 'blob' });
  onProgress(100, 'Complete!');
  return {
    outputs: [{
      blob,
      name: `${stripExt(file.name)}.pptx`
    }],
    previewHtml: `<div class="pages-grid">${previewThumbs.join('')}</div>`
  };
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function loadImgSrc(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let curY = y;
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, curY);
      line = words[n] + ' ';
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, curY);
    curY += lineHeight;
  }
  return curY;
}
