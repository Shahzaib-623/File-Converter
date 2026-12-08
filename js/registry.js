export const TOOLS = [
  {
    id: 'word-to-pdf',
    name: 'Word to PDF',
    description: 'Convert DOCX Word documents into clean, paginated PDFs with headings, tables, and images.',
    category: 'office',
    colorCat: 'word',
    tag: 'DOCX → PDF',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    acceptLabel: 'Microsoft Word (.docx)',
    multiple: false,
    sampleType: 'docx',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13l1.5 5L11 14l1.5 4L14 13"/></svg>`,
    options: [
      { id: 'pageSize', label: 'Page Size', type: 'select', default: 'a4', choices: [{ value: 'a4', label: 'A4 (210 × 297 mm)' }, { value: 'letter', label: 'US Letter (8.5 × 11 in)' }] },
      { id: 'margin', label: 'Page Margins', type: 'select', default: 'normal', choices: [{ value: 'normal', label: 'Normal (20 mm)' }, { value: 'narrow', label: 'Narrow (10 mm)' }, { value: 'wide', label: 'Wide (30 mm)' }] }
    ]
  },
  {
    id: 'pdf-to-word',
    name: 'PDF to Word',
    description: 'Extract text, headings, and page structure from PDFs into an editable Word (.docx) document.',
    category: 'office',
    colorCat: 'word',
    tag: 'PDF → DOCX',
    accept: '.pdf,application/pdf',
    acceptLabel: 'PDF Document (.pdf)',
    multiple: false,
    sampleType: 'pdf',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>`,
    options: [
      { id: 'preserveBreaks', label: 'Insert page breaks between PDF pages', type: 'checkbox', default: true }
    ]
  },
  {
    id: 'excel-to-pdf',
    name: 'Excel to PDF',
    description: 'Turn XLSX, XLS, and CSV spreadsheets into crisp vector PDF tables with auto-fit columns.',
    category: 'office',
    colorCat: 'excel',
    tag: 'XLSX → PDF',
    accept: '.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv',
    acceptLabel: 'Excel (.xlsx, .xls) or CSV (.csv)',
    multiple: false,
    sampleType: 'xlsx',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/></svg>`,
    options: [
      { id: 'orientation', label: 'Orientation', type: 'select', default: 'landscape', choices: [{ value: 'landscape', label: 'Landscape (Best for wide tables)' }, { value: 'portrait', label: 'Portrait' }] },
      { id: 'theme', label: 'Table Style', type: 'select', default: 'grid', choices: [{ value: 'grid', label: 'Grid Lines' }, { value: 'striped', label: 'Striped Rows' }, { value: 'plain', label: 'Minimal' }] },
      { id: 'allSheets', label: 'Include all workbook sheets', type: 'checkbox', default: true }
    ]
  },
  {
    id: 'pdf-to-excel',
    name: 'PDF to Excel',
    description: 'Detect tabular rows & columns inside PDF documents and export clean XLSX or CSV spreadsheets.',
    category: 'office',
    colorCat: 'excel',
    tag: 'PDF → XLSX',
    accept: '.pdf,application/pdf',
    acceptLabel: 'PDF Document (.pdf)',
    multiple: false,
    sampleType: 'pdf-table',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><rect x="8" y="12" width="8" height="6" rx="1"/><line x1="12" y1="12" x2="12" y2="18"/><line x1="8" y1="15" x2="16" y2="15"/></svg>`,
    options: [
      { id: 'outputFormat', label: 'Output Format', type: 'select', default: 'xlsx', choices: [{ value: 'xlsx', label: 'Excel Workbook (.xlsx)' }, { value: 'csv', label: 'Comma-Separated (.csv)' }] },
      { id: 'mergePages', label: 'Merge all pages into one sheet', type: 'checkbox', default: false },
      { id: 'colTolerance', label: 'Column Alignment Sensitivity', type: 'select', default: '18', choices: [{ value: '12', label: 'Strict (12px)' }, { value: '18', label: 'Balanced (18px)' }, { value: '30', label: 'Relaxed (30px)' }] }
    ]
  },
  {
    id: 'ppt-to-pdf',
    name: 'PowerPoint to PDF',
    description: 'Convert PPTX slide decks into high-resolution PDF handouts while preserving slide layout & text.',
    category: 'office',
    colorCat: 'ppt',
    tag: 'PPTX → PDF',
    accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
    acceptLabel: 'PowerPoint Presentation (.pptx)',
    multiple: false,
    sampleType: 'pptx',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
    options: [
      { id: 'scale', label: 'Render Quality', type: 'select', default: '2', choices: [{ value: '1.5', label: 'Standard (1.5x)' }, { value: '2', label: 'High (2x)' }, { value: '3', label: 'Print Ultra (3x)' }] }
    ]
  },
  {
    id: 'pdf-to-ppt',
    name: 'PDF to PowerPoint',
    description: 'Turn PDF pages into a genuine PowerPoint (.pptx) deck with visual fidelity or editable text blocks.',
    category: 'office',
    colorCat: 'ppt',
    tag: 'PDF → PPTX',
    accept: '.pdf,application/pdf',
    acceptLabel: 'PDF Document (.pdf)',
    multiple: false,
    sampleType: 'pdf',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/><path d="M12 16v4"/><path d="M9 10h6"/></svg>`,
    options: [
      { id: 'mode', label: 'Slide Conversion Mode', type: 'select', default: 'image', choices: [{ value: 'image', label: 'Exact Visual Slides (High Fidelity)' }, { value: 'editable', label: 'Editable Text Boxes' }] },
      { id: 'aspect', label: 'Slide Aspect Ratio', type: 'select', default: 'auto', choices: [{ value: 'auto', label: 'Auto-match PDF pages' }, { value: '16x9', label: 'Widescreen (16:9)' }, { value: '4x3', label: 'Standard (4:3)' }] }
    ]
  },
  {
    id: 'jpg-to-png',
    name: 'JPG to PNG',
    description: 'Convert JPEG photos to lossless PNG images with optional scaling and batch ZIP download.',
    category: 'image',
    colorCat: 'image',
    tag: 'JPG → PNG',
    accept: '.jpg,.jpeg,image/jpeg',
    acceptLabel: 'JPEG Images (.jpg, .jpeg)',
    multiple: true,
    sampleType: 'jpg',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
    options: [
      { id: 'scale', label: 'Output Scale (%)', type: 'select', default: '1', choices: [{ value: '1', label: 'Original Size (100%)' }, { value: '0.75', label: '75%' }, { value: '0.5', label: '50%' }] }
    ]
  },
  {
    id: 'png-to-jpg',
    name: 'PNG to JPG',
    description: 'Convert PNG (or WebP) images to lightweight JPGs with quality control and transparency background.',
    category: 'image',
    colorCat: 'image',
    tag: 'PNG → JPG',
    accept: '.png,.webp,image/png,image/webp',
    acceptLabel: 'PNG or WebP Images (.png, .webp)',
    multiple: true,
    sampleType: 'png',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
    options: [
      { id: 'quality', label: 'JPG Quality', type: 'range', default: 90, min: 30, max: 100 },
      { id: 'bgColor', label: 'Transparency Fill Color', type: 'color', default: '#ffffff' },
      { id: 'scale', label: 'Output Scale (%)', type: 'select', default: '1', choices: [{ value: '1', label: 'Original Size (100%)' }, { value: '0.75', label: '75%' }, { value: '0.5', label: '50%' }] }
    ]
  },
  {
    id: 'img-to-pdf',
    name: 'Images to PDF',
    description: 'Combine one or many JPG/PNG images into a clean, single PDF document with custom margins.',
    category: 'image',
    colorCat: 'image',
    tag: 'IMG → PDF',
    accept: '.jpg,.jpeg,.png,image/jpeg,image/png',
    acceptLabel: 'JPG or PNG Images',
    multiple: true,
    sampleType: 'png',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="14" height="14" rx="2"/><path d="M7 21h12a2 2 0 0 0 2-2V7"/><circle cx="8" cy="8" r="1.2"/></svg>`,
    options: [
      { id: 'pageSize', label: 'Page Size', type: 'select', default: 'a4', choices: [{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'US Letter' }, { value: 'fit', label: 'Fit to Image Size' }] },
      { id: 'margin', label: 'Margin', type: 'select', default: '24', choices: [{ value: '0', label: 'No Margin' }, { value: '24', label: 'Small (24 pt)' }, { value: '48', label: 'Large (48 pt)' }] }
    ]
  },
  {
    id: 'pdf-to-img',
    name: 'PDF to JPG / PNG',
    description: 'Render every page of a PDF into high-resolution JPG or PNG images (auto-bundled as ZIP).',
    category: 'image',
    colorCat: 'image',
    tag: 'PDF → IMG',
    accept: '.pdf,application/pdf',
    acceptLabel: 'PDF Document (.pdf)',
    multiple: false,
    sampleType: 'pdf',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><circle cx="10" cy="13" r="1.5"/><path d="M17 18l-3-3-4 4"/></svg>`,
    options: [
      { id: 'format', label: 'Image Format', type: 'select', default: 'png', choices: [{ value: 'png', label: 'PNG (Lossless)' }, { value: 'jpeg', label: 'JPG (Compact)' }] },
      { id: 'scale', label: 'Resolution DPI Scale', type: 'select', default: '2', choices: [{ value: '1.5', label: '1.5x (Web)' }, { value: '2', label: '2x (Sharp)' }, { value: '3', label: '3x (Print)' }] }
    ]
  },
  {
    id: 'edit-pdf',
    name: 'Edit PDF Studio',
    description: 'Add text, draw, highlight, whiteout/redact, insert images, sign documents, and rotate or delete pages.',
    category: 'edit',
    colorCat: 'edit',
    tag: 'STUDIO',
    featured: true,
    isEditor: true,
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`
  },
  {
    id: 'merge-pdf',
    name: 'Merge PDF',
    description: 'Combine multiple PDF documents in any order into one unified PDF file.',
    category: 'organize',
    colorCat: 'organize',
    tag: 'COMBINE',
    accept: '.pdf,application/pdf',
    acceptLabel: 'Two or more PDF files (.pdf)',
    multiple: true,
    sampleType: 'pdf',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/></svg>`,
    options: []
  },
  {
    id: 'split-pdf',
    name: 'Split / Extract PDF',
    description: 'Extract custom page ranges (e.g. 1-3, 5) or split every page into individual PDFs in a ZIP.',
    category: 'organize',
    colorCat: 'organize',
    tag: 'EXTRACT',
    accept: '.pdf,application/pdf',
    acceptLabel: 'PDF Document (.pdf)',
    multiple: false,
    sampleType: 'pdf',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3"/><path d="m15 9 6-6"/></svg>`,
    options: [
      { id: 'mode', label: 'Split Mode', type: 'select', default: 'range', choices: [{ value: 'range', label: 'Extract Selected Range into One PDF' }, { value: 'all', label: 'Split Every Page into ZIP' }] },
      { id: 'ranges', label: 'Page Range (e.g. 1-2, 4)', type: 'text', default: '1' }
    ]
  },
  {
    id: 'watermark-pdf',
    name: 'Watermark & Number PDF',
    description: 'Stamp diagonal watermarks or add Page X of Y numbering across every page of your PDF.',
    category: 'organize',
    colorCat: 'organize',
    tag: 'STAMP',
    accept: '.pdf,application/pdf',
    acceptLabel: 'PDF Document (.pdf)',
    multiple: false,
    sampleType: 'pdf',
    icon: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`,
    options: [
      { id: 'watermarkText', label: 'Watermark Text (leave empty to skip)', type: 'text', default: 'CONFIDENTIAL' },
      { id: 'opacity', label: 'Watermark Opacity (%)', type: 'range', default: 22, min: 5, max: 80 },
      { id: 'addPageNumbers', label: 'Add "Page X of Y" footer numbers', type: 'checkbox', default: true }
    ]
  }
];
