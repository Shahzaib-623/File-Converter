export function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

export function stripExt(filename) {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(0, idx) : filename;
}

export function getExt(filename) {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : '';
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s';
    setTimeout(() => el.remove(), 220);
  }, 3600);
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export function hexToRgbNorm(hex) {
  const clean = (hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255
  };
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates real valid sample files in-memory for instant testing of every converter.
 */
export async function generateSampleFile(sampleType) {
  if (sampleType === 'png' || sampleType === 'jpg') {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');

    if (sampleType === 'jpg') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 900, 560);
    } else {
      ctx.clearRect(0, 0, 900, 560);
    }

    const grad = ctx.createLinearGradient(60, 60, 840, 500);
    grad.addColorStop(0, '#e5322d');
    grad.addColorStop(0.5, '#f97316');
    grad.addColorStop(1, '#7c3aed');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(60, 60, 780, 440, 32);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('DocuFlow Sample Graphic', 120, 210);
    ctx.font = '26px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(`Generated ${sampleType.toUpperCase()} image for format conversion testing`, 120, 275);
    ctx.fillText('Resolution: 900 x 560 px', 120, 325);

    const mime = sampleType === 'jpg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise(res => canvas.toBlob(res, mime, 0.92));
    return new File([blob], `sample-graphic.${sampleType}`, { type: mime });
  }

  if (sampleType === 'xlsx') {
    const wb = window.XLSX.utils.book_new();
    const rows = [
      ['Quarter', 'Region', 'Product', 'Units Sold', 'Unit Price ($)', 'Revenue ($)'],
      ['Q1 2026', 'North America', 'DocuFlow Pro', 420, 49, 20580],
      ['Q1 2026', 'Europe', 'DocuFlow Pro', 315, 49, 15435],
      ['Q2 2026', 'Asia Pacific', 'DocuFlow Enterprise', 140, 199, 27860],
      ['Q2 2026', 'North America', 'DocuFlow Enterprise', 210, 199, 41790],
      ['Q3 2026', 'Latin America', 'DocuFlow Team', 185, 99, 18315]
    ];
    const ws = window.XLSX.utils.aoa_to_sheet(rows);
    window.XLSX.utils.book_append_sheet(wb, ws, 'Sales Report');

    const summary = [
      ['Metric', 'Value'],
      ['Total Units', 1270],
      ['Total Revenue ($)', 123980],
      ['Top Region', 'North America']
    ];
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(summary), 'Summary');

    const buf = window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new File([buf], 'sample-sales-report.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  if (sampleType === 'pptx') {
    const pptx = new window.PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';

    const s1 = pptx.addSlide();
    s1.background = { color: '0F172A' };
    s1.addText('DocuFlow Quarterly Review', { x: 0.8, y: 1.5, w: 8.4, h: 1.2, fontSize: 36, bold: true, color: 'FFFFFF' });
    s1.addText('Client-Side Document Processing & Conversion Suite', { x: 0.8, y: 2.8, w: 8.4, h: 0.8, fontSize: 18, color: 'F97316' });

    const s2 = pptx.addSlide();
    s2.background = { color: 'FFFFFF' };
    s2.addText('Key Capabilities', { x: 0.7, y: 0.5, w: 8.5, h: 0.7, fontSize: 28, bold: true, color: 'E5322D' });
    s2.addText('• Word, Excel, and PowerPoint conversions\n• Lossless JPG and PNG image transformations\n• Interactive PDF editing, annotations, and e-signatures', {
      x: 0.7, y: 1.4, w: 8.5, h: 3.0, fontSize: 18, color: '1E293B'
    });

    const blob = await pptx.write({ outputType: 'blob' });
    return new File([blob], 'sample-presentation.pptx', {
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    });
  }

  if (sampleType === 'docx') {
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
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t>Project Proposal: DocuFlow Platform</w:t></w:r></w:p>
    <w:p><w:r><w:t>Prepared by DocuFlow Studio. This sample Word document demonstrates headings, formatted paragraphs, and structured tables converted directly in your browser.</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>1. Executive Summary</w:t></w:r></w:p>
    <w:p><w:r><w:t>Organizations handle thousands of documents across DOCX, XLSX, PPTX, PDF, and image formats. DocuFlow streamlines these workflows with instant client-side conversion and visual PDF editing.</w:t></w:r></w:p>
    <w:tbl>
      <w:tr><w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Milestone</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Target Date</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Status</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>Converter Engine</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Week 1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Complete</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>PDF Studio UI</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Week 2</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>In Review</w:t></w:r></w:p></w:tc></w:tr>
    </w:tbl>
  </w:body>
</w:document>`);
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    return new File([blob], 'sample-proposal.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  }

  if (sampleType === 'pdf-table') {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    doc.setFontSize(18);
    doc.text('Monthly Expense Ledger', 40, 50);
    doc.autoTable({
      startY: 75,
      head: [['Date', 'Category', 'Description', 'Amount ($)']],
      body: [
        ['2026-11-02', 'Cloud', 'Object Storage & CDN', '142.50'],
        ['2026-11-05', 'Software', 'Design Licenses', '89.00'],
        ['2026-11-11', 'Travel', 'Client Workshop Flight', '410.00'],
        ['2026-11-18', 'Operations', 'Office Supplies', '64.25'],
        ['2026-11-24', 'Marketing', 'Product Launch Ads', '320.00']
      ]
    });
    const blob = doc.output('blob');
    return new File([blob], 'sample-expense-table.pdf', { type: 'application/pdf' });
  }

  // Default: multi-page sample PDF
  const pdfDoc = await window.PDFLib.PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(window.PDFLib.StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(window.PDFLib.StandardFonts.Helvetica);

  const p1 = pdfDoc.addPage([595, 842]);
  p1.drawRectangle({ x: 48, y: 720, width: 499, height: 74, color: window.PDFLib.rgb(0.9, 0.2, 0.18) });
  p1.drawText('DocuFlow Sample Document', { x: 68, y: 755, size: 22, font: fontBold, color: window.PDFLib.rgb(1, 1, 1) });
  p1.drawText('Page 1 of 2 — Ready for conversion, annotation, signing, or splitting.', { x: 48, y: 675, size: 13, font: fontReg, color: window.PDFLib.rgb(0.15, 0.2, 0.28) });
  p1.drawText('You can click "Add Text", "Highlight", "Draw", or "Sign" in the PDF Editor to modify this page.', { x: 48, y: 645, size: 11, font: fontReg, color: window.PDFLib.rgb(0.35, 0.4, 0.5) });
  p1.drawRectangle({ x: 48, y: 500, width: 499, height: 110, borderColor: window.PDFLib.rgb(0.8, 0.84, 0.9), borderWidth: 1.2 });
  p1.drawText('Signature Box:', { x: 64, y: 582, size: 11, font: fontBold, color: window.PDFLib.rgb(0.25, 0.3, 0.4) });

  const p2 = pdfDoc.addPage([595, 842]);
  p2.drawText('Page 2 — Summary Notes', { x: 48, y: 760, size: 20, font: fontBold, color: window.PDFLib.rgb(0.08, 0.12, 0.2) });
  p2.drawText('1. All processing occurs securely in your browser.', { x: 48, y: 715, size: 12, font: fontReg, color: window.PDFLib.rgb(0.2, 0.25, 0.35) });
  p2.drawText('2. Exported PDFs preserve vector annotations and clean page geometry.', { x: 48, y: 690, size: 12, font: fontReg, color: window.PDFLib.rgb(0.2, 0.25, 0.35) });

  const bytes = await pdfDoc.save();
  return new File([bytes], 'sample-document.pdf', { type: 'application/pdf' });
}

export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

/**
 * Standard input file verification: checks non-empty, max size, and file magic-byte signature.
 */
export async function verifyFileSignature(file) {
  if (!file) return { ok: false, reason: 'No file provided.' };
  if (file.size <= 0) return { ok: false, reason: `"${file.name}" is empty (0 bytes).` };
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { ok: false, reason: `"${file.name}" exceeds the 100 MB client-side limit (${formatBytes(file.size)}).` };
  }

  const ext = getExt(file.name);
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());

  if (ext === 'pdf') {
    const sig = String.fromCharCode(...head.slice(0, 5));
    if (sig !== '%PDF-') return { ok: false, reason: `"${file.name}" is not a valid PDF document (missing %PDF- header).` };
  } else if (ext === 'png') {
    if (!(head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4E && head[3] === 0x47)) {
      return { ok: false, reason: `"${file.name}" is not a valid PNG image.` };
    }
  } else if (ext === 'jpg' || ext === 'jpeg') {
    if (!(head[0] === 0xFF && head[1] === 0xD8 && head[2] === 0xFF)) {
      return { ok: false, reason: `"${file.name}" is not a valid JPEG image.` };
    }
  } else if (ext === 'webp') {
    const riff = String.fromCharCode(...head.slice(0, 4));
    if (riff !== 'RIFF') return { ok: false, reason: `"${file.name}" is not a valid WebP image.` };
  } else if (ext === 'docx' || ext === 'xlsx' || ext === 'pptx') {
    if (!(head[0] === 0x50 && head[1] === 0x4B)) {
      return { ok: false, reason: `"${file.name}" is not a valid .${ext} Office Open XML file.` };
    }
  }

  return { ok: true };
}

/**
 * Standard post-conversion output verification: ensures non-empty blobs and valid PDF header when applicable.
 */
export async function verifyOutputArtifacts(outputs) {
  if (!Array.isArray(outputs) || outputs.length === 0) {
    return { ok: false, reason: 'Conversion produced no output files.' };
  }
  for (const out of outputs) {
    if (!out?.blob || out.blob.size <= 0) {
      return { ok: false, reason: `Output "${out?.name || 'file'}" is empty (0 bytes).` };
    }
    if (String(out.name || '').toLowerCase().endsWith('.pdf')) {
      const head = new Uint8Array(await out.blob.slice(0, 5).arrayBuffer());
      if (String.fromCharCode(...head) !== '%PDF-') {
        return { ok: false, reason: `Generated PDF "${out.name}" failed header verification.` };
      }
    }
  }
  return { ok: true };
}

/**
 * Validates standard page-range syntax such as "1", "1-3", or "1-2, 5".
 */
export function isValidPageRange(rangeStr) {
  const trimmed = String(rangeStr || '').trim();
  if (!trimmed) return false;
  return /^\d+(-\d+)?(\s*,\s*\d+(-\d+)?)*$/.test(trimmed);
}
