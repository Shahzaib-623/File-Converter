import { downloadBlob, generateSampleFile, hexToRgbNorm, showToast, stripExt, verifyFileSignature } from '../utils.js';

export class PdfEditorController {
  constructor() {
    this.fileName = 'document.pdf';
    this.rawPdfBytes = null;
    this.pdfJsDoc = null;
    this.pages = []; // { id, srcPageIndex, isBlank, rotation, widthPt, heightPt, items: [] }
    this.activePageIdx = 0;
    this.zoom = 1.0;
    this.activeTool = 'select'; // select, text, draw, highlight, rect, circle, line, whiteout
    this.selectedItemId = null;

    this.undoStack = [];
    this.redoStack = [];

    this.isDrawing = false;
    this.drawStart = null;
    this.currentStroke = null;
    this.sigMode = 'draw';
    this.sigHasInk = false;

    this.bindUI();
  }

  bindUI() {
    this.dropzone = document.getElementById('editorDropzone');
    this.shell = document.getElementById('editorShell');
    this.fileInput = document.getElementById('editorFileInput');
    this.exportBtn = document.getElementById('editorExportBtn');
    this.pagesListEl = document.getElementById('editorPagesList');
    this.stageEl = document.getElementById('editorPageStage');
    this.pdfCanvas = document.getElementById('edPdfCanvas');
    this.drawCanvas = document.getElementById('edDrawCanvas');
    this.overlayLayer = document.getElementById('edOverlayLayer');

    // File open buttons
    document.getElementById('editorSelectFileBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.fileInput.click();
    });
    document.getElementById('editorOpenNewBtn').addEventListener('click', () => this.fileInput.click());
    this.fileInput.addEventListener('change', (e) => {
      if (e.target.files?.[0]) this.loadFile(e.target.files[0]);
      e.target.value = '';
    });

    this.dropzone.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      this.fileInput.click();
    });
    this.dropzone.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target === this.dropzone) {
        e.preventDefault();
        this.fileInput.click();
      }
    });

    document.getElementById('editorSampleBtn').addEventListener('click', async (e) => {
      e.stopPropagation();
      const sample = await generateSampleFile('pdf');
      await this.loadFile(sample);
    });

    document.getElementById('editorBlankBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.createBlankDocument();
    });
    document.getElementById('editorAddBlankPageBtn').addEventListener('click', () => this.addBlankPage());

    // Drag & Drop on dropzone
    this.dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.dropzone.classList.add('dragover');
    });
    this.dropzone.addEventListener('dragleave', () => this.dropzone.classList.remove('dragover'));
    this.dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dropzone.classList.remove('dragover');
      const f = e.dataTransfer?.files?.[0];
      if (f && f.name.toLowerCase().endsWith('.pdf')) {
        this.loadFile(f);
      } else {
        showToast('Please drop a valid PDF file.', 'error');
      }
    });

    // Toolbar tools
    document.querySelectorAll('[data-editor-tool]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setTool(btn.dataset.editorTool);
      });
    });

    // Insert Image
    const imgInput = document.getElementById('editorImgInput');
    document.getElementById('editorAddImageBtn').addEventListener('click', () => imgInput.click());
    imgInput.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => this.insertImageDataUrl(reader.result);
      reader.readAsDataURL(f);
      e.target.value = '';
    });

    // Signature Modal
    this.bindSignatureModal();

    // Undo / Redo / Clear
    document.getElementById('editorUndoBtn').addEventListener('click', () => this.undo());
    document.getElementById('editorRedoBtn').addEventListener('click', () => this.redo());
    document.getElementById('editorClearPageBtn').addEventListener('click', () => {
      const page = this.pages[this.activePageIdx];
      if (!page || page.items.length === 0) return;
      this.pushUndo();
      page.items = [];
      this.selectedItemId = null;
      this.renderActiveAnnotations();
      showToast('Cleared annotations on current page.');
    });

    // Zoom
    document.getElementById('editorZoomInBtn').addEventListener('click', () => this.setZoom(this.zoom + 0.15));
    document.getElementById('editorZoomOutBtn').addEventListener('click', () => this.setZoom(this.zoom - 0.15));
    document.getElementById('editorZoomLabel').addEventListener('click', () => this.setZoom(1.0));

    // Export
    this.exportBtn.addEventListener('click', () => this.exportPdf());

    // Canvas pointer interaction
    this.bindStageInteractions();

    // Clipboard image paste inside PDF Editor
    window.addEventListener('paste', (e) => {
      if (document.getElementById('editorView').classList.contains('hidden')) return;
      if (!this.pages.length) return;
      if (document.activeElement?.isContentEditable || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find(it => it.kind === 'file' && it.type.startsWith('image/'));
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        this.insertImageDataUrl(reader.result);
        showToast('Pasted image onto active PDF page.', 'info');
      };
      reader.readAsDataURL(file);
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (document.getElementById('editorView').classList.contains('hidden')) return;
      const sigModalOpen = !document.getElementById('signatureModal').classList.contains('hidden');
      const helpModalOpen = !document.getElementById('helpModal').classList.contains('hidden');
      if (sigModalOpen || helpModalOpen) return;

      const isTyping = document.activeElement?.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (isTyping) return;
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (isTyping) return;
        e.preventDefault();
        this.redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!this.exportBtn.disabled) this.exportPdf();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selectedItemId) {
        if (isTyping) return;
        e.preventDefault();
        this.deleteItem(this.selectedItemId);
      } else if (e.key === 'Escape') {
        if (isTyping) {
          document.activeElement.blur();
        }
        this.selectedItemId = null;
        this.setTool('select');
        this.renderActiveAnnotations();
      } else if (!isTyping && !e.ctrlKey && !e.metaKey && !e.altKey && this.pages.length) {
        const keyMap = {
          v: 'select',
          t: 'text',
          d: 'draw',
          h: 'highlight',
          r: 'rect',
          c: 'circle',
          l: 'line',
          w: 'whiteout'
        };
        const mapped = keyMap[e.key.toLowerCase()];
        if (mapped) {
          e.preventDefault();
          this.setTool(mapped);
        } else if (e.key === 'PageDown' && this.activePageIdx < this.pages.length - 1) {
          e.preventDefault();
          this.selectPage(this.activePageIdx + 1);
        } else if (e.key === 'PageUp' && this.activePageIdx > 0) {
          e.preventDefault();
          this.selectPage(this.activePageIdx - 1);
        } else if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          this.setZoom(this.zoom + 0.15);
        } else if (e.key === '-') {
          e.preventDefault();
          this.setZoom(this.zoom - 0.15);
        }
      }
    });
  }

  bindSignatureModal() {
    const modal = document.getElementById('signatureModal');
    const sigCanvas = document.getElementById('sigPadCanvas');
    const ctx = sigCanvas.getContext('2d');
    const colorInput = document.getElementById('sigColorInput');
    const typeInput = document.getElementById('sigTypeInput');
    const tabDraw = document.getElementById('sigTabDraw');
    const tabType = document.getElementById('sigTabType');
    const drawPane = document.getElementById('sigDrawPane');
    const typePane = document.getElementById('sigTypePane');

    const close = () => modal.classList.add('hidden');
    document.getElementById('editorSignBtn').addEventListener('click', () => {
      if (!this.pages.length) return;
      ctx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
      this.sigHasInk = false;
      typeInput.value = '';
      modal.classList.remove('hidden');
    });
    document.getElementById('closeSigModalBtn').addEventListener('click', close);
    document.getElementById('sigCancelBtn').addEventListener('click', close);

    tabDraw.addEventListener('click', () => {
      this.sigMode = 'draw';
      tabDraw.className = 'btn btn-secondary btn-sm';
      tabType.className = 'btn btn-ghost btn-sm';
      drawPane.classList.remove('hidden');
      typePane.classList.add('hidden');
    });
    tabType.addEventListener('click', () => {
      this.sigMode = 'type';
      tabType.className = 'btn btn-secondary btn-sm';
      tabDraw.className = 'btn btn-ghost btn-sm';
      typePane.classList.remove('hidden');
      drawPane.classList.add('hidden');
    });

    document.getElementById('sigClearBtn').addEventListener('click', () => {
      ctx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
      this.sigHasInk = false;
    });

    let drawing = false;
    const getPos = (e) => {
      const rect = sigCanvas.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      return {
        x: ((pt.clientX - rect.left) / rect.width) * sigCanvas.width,
        y: ((pt.clientY - rect.top) / rect.height) * sigCanvas.height
      };
    };

    const startDraw = (e) => {
      e.preventDefault();
      drawing = true;
      this.sigHasInk = true;
      const p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.strokeStyle = colorInput.value;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    };
    const moveDraw = (e) => {
      if (!drawing) return;
      e.preventDefault();
      const p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };
    const endDraw = () => { drawing = false; };

    sigCanvas.addEventListener('mousedown', startDraw);
    sigCanvas.addEventListener('mousemove', moveDraw);
    window.addEventListener('mouseup', endDraw);
    sigCanvas.addEventListener('touchstart', startDraw, { passive: false });
    sigCanvas.addEventListener('touchmove', moveDraw, { passive: false });
    sigCanvas.addEventListener('touchend', endDraw);

    document.getElementById('sigInsertBtn').addEventListener('click', () => {
      if (this.sigMode === 'draw') {
        if (!this.sigHasInk) {
          showToast('Please draw your signature first.', 'error');
          return;
        }
        this.insertImageDataUrl(sigCanvas.toDataURL('image/png'), 0.28);
      } else {
        const text = typeInput.value.trim();
        if (!text) {
          showToast('Please type your signature name.', 'error');
          return;
        }
        const temp = document.createElement('canvas');
        temp.width = 520;
        temp.height = 140;
        const tctx = temp.getContext('2d');
        tctx.fillStyle = colorInput.value || '#0f172a';
        tctx.font = '700 68px Caveat, cursive, Georgia, serif';
        tctx.textBaseline = 'middle';
        tctx.fillText(text, 20, 72);
        this.insertImageDataUrl(temp.toDataURL('image/png'), 0.30);
      }
      close();
    });
  }

  setTool(tool) {
    this.activeTool = tool;
    document.querySelectorAll('[data-editor-tool]').forEach(b => {
      const isActive = b.dataset.editorTool === tool;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-pressed', String(isActive));
    });
    const hints = {
      select: 'Click an annotation to select, move, resize, or double-click text to edit.',
      text: 'Click anywhere on the PDF page to insert editable text.',
      draw: 'Click and drag freely on the page to draw.',
      highlight: 'Drag a rectangle over text or areas to highlight.',
      rect: 'Drag on the page to draw a rectangle.',
      circle: 'Drag on the page to draw an ellipse/circle.',
      line: 'Drag between two points to draw a line.',
      whiteout: 'Drag a white box over existing content to redact or cover it.'
    };
    document.getElementById('edHintText').textContent = hints[tool] || '';
    this.overlayLayer.style.cursor = tool === 'select' ? 'default' : (tool === 'text' ? 'text' : 'crosshair');
    if (tool !== 'select') {
      this.selectedItemId = null;
      this.renderActiveAnnotations();
    }
  }

  setZoom(val) {
    this.zoom = Math.max(0.5, Math.min(2.0, Math.round(val * 100) / 100));
    document.getElementById('editorZoomLabel').textContent = `${Math.round(this.zoom * 100)}%`;
    this.renderCurrentPage();
  }

  async createBlankDocument() {
    const pdfDoc = await window.PDFLib.PDFDocument.create();
    pdfDoc.addPage([595.28, 841.89]);
    const bytes = await pdfDoc.save();
    await this.loadBytes(bytes, 'blank-document.pdf');
  }

  async loadFile(file) {
    const check = await verifyFileSignature(file);
    if (!check.ok) {
      showToast(check.reason, 'error');
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    await this.loadBytes(bytes, file.name);
  }

  async loadBytes(bytes, fileName) {
    try {
      this.rawPdfBytes = bytes;
      this.fileName = fileName;
      this.pdfJsDoc = await window.pdfjsLib.getDocument({ data: bytes.slice() }).promise;

      this.pages = [];
      for (let i = 1; i <= this.pdfJsDoc.numPages; i++) {
        const p = await this.pdfJsDoc.getPage(i);
        const vp = p.getViewport({ scale: 1 });
        this.pages.push({
          id: `pg-${Date.now()}-${i}`,
          srcPageIndex: i - 1,
          isBlank: false,
          rotation: 0,
          widthPt: vp.width,
          heightPt: vp.height,
          items: []
        });
      }

      this.activePageIdx = 0;
      this.selectedItemId = null;
      this.undoStack = [];
      this.redoStack = [];
      this.syncHistoryButtons();
      this.zoom = 1.0;
      document.getElementById('editorZoomLabel').textContent = '100%';
      document.getElementById('editorFileNameLabel').textContent = `${fileName} (${this.pages.length} page${this.pages.length > 1 ? 's' : ''})`;
      this.syncPageStatus();

      this.dropzone.classList.add('hidden');
      this.shell.classList.remove('hidden');
      this.exportBtn.disabled = false;

      await this.renderSidebarThumbnails();
      await this.renderCurrentPage();
      showToast(`Opened "${fileName}" in PDF Studio`, 'success');
    } catch (err) {
      console.error(err);
      showToast(`Could not load PDF: ${err.message}`, 'error');
    }
  }

  syncPageStatus() {
    const el = document.getElementById('edPageStatus');
    if (el) {
      el.textContent = this.pages.length ? `Page ${this.activePageIdx + 1} of ${this.pages.length}` : 'No pages';
    }
  }

  syncHistoryButtons() {
    const undoBtn = document.getElementById('editorUndoBtn');
    const redoBtn = document.getElementById('editorRedoBtn');
    if (undoBtn) undoBtn.disabled = this.undoStack.length === 0;
    if (redoBtn) redoBtn.disabled = this.redoStack.length === 0;
  }

  async selectPage(index) {
    if (index < 0 || index >= this.pages.length) return;
    this.activePageIdx = index;
    this.selectedItemId = null;
    document.querySelectorAll('.editor-page-item').forEach((el, idx) => {
      el.classList.toggle('active', idx === index);
    });
    this.syncPageStatus();
    await this.renderCurrentPage();
  }

  async addBlankPage() {
    if (!this.pages.length) return;
    this.pushUndo();
    this.pages.push({
      id: `pg-${Date.now()}-blank`,
      srcPageIndex: -1,
      isBlank: true,
      rotation: 0,
      widthPt: 595.28,
      heightPt: 841.89,
      items: []
    });
    this.activePageIdx = this.pages.length - 1;
    this.syncPageStatus();
    await this.renderSidebarThumbnails();
    await this.renderCurrentPage();
    showToast('Added blank A4 page.');
  }

  async renderSidebarThumbnails() {
    this.pagesListEl.innerHTML = '';
    for (let i = 0; i < this.pages.length; i++) {
      const pg = this.pages[i];
      const card = document.createElement('div');
      card.className = `editor-page-item ${i === this.activePageIdx ? 'active' : ''}`;

      const thumbCanvas = document.createElement('canvas');
      if (pg.isBlank) {
        thumbCanvas.width = 140;
        thumbCanvas.height = Math.round(140 * (pg.heightPt / pg.widthPt));
        const tctx = thumbCanvas.getContext('2d');
        tctx.fillStyle = '#ffffff';
        tctx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
      } else {
        const pdfPage = await this.pdfJsDoc.getPage(pg.srcPageIndex + 1);
        const baseVp = pdfPage.getViewport({ scale: 1, rotation: (pdfPage.rotate + pg.rotation) % 360 });
        const scale = 140 / baseVp.width;
        const vp = pdfPage.getViewport({ scale, rotation: (pdfPage.rotate + pg.rotation) % 360 });
        thumbCanvas.width = vp.width;
        thumbCanvas.height = vp.height;
        await pdfPage.render({ canvasContext: thumbCanvas.getContext('2d'), viewport: vp }).promise;
      }

      const bar = document.createElement('div');
      bar.className = 'editor-page-bar';
      bar.innerHTML = `<span>Page ${i + 1}</span>`;

      const controls = document.createElement('div');
      controls.style.display = 'flex';
      controls.style.gap = '2px';

      const rotBtn = document.createElement('button');
      rotBtn.className = 'mini-icon-btn';
      rotBtn.title = 'Rotate 90° CW';
      rotBtn.innerHTML = '&#8635;';
      rotBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        pg.rotation = (pg.rotation + 90) % 360;
        await this.renderSidebarThumbnails();
        if (this.activePageIdx === i) await this.renderCurrentPage();
      });

      const upBtn = document.createElement('button');
      upBtn.className = 'mini-icon-btn';
      upBtn.title = 'Move Page Up';
      upBtn.ariaLabel = `Move Page ${i + 1} Up`;
      upBtn.innerHTML = '&uarr;';
      upBtn.disabled = i === 0;
      upBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (i === 0) return;
        const tmp = this.pages[i - 1];
        this.pages[i - 1] = this.pages[i];
        this.pages[i] = tmp;
        this.activePageIdx = i - 1;
        this.syncPageStatus();
        await this.renderSidebarThumbnails();
        await this.renderCurrentPage();
      });

      const downBtn = document.createElement('button');
      downBtn.className = 'mini-icon-btn';
      downBtn.title = 'Move Page Down';
      downBtn.ariaLabel = `Move Page ${i + 1} Down`;
      downBtn.innerHTML = '&darr;';
      downBtn.disabled = i === this.pages.length - 1;
      downBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (i >= this.pages.length - 1) return;
        const tmp = this.pages[i + 1];
        this.pages[i + 1] = this.pages[i];
        this.pages[i] = tmp;
        this.activePageIdx = i + 1;
        this.syncPageStatus();
        await this.renderSidebarThumbnails();
        await this.renderCurrentPage();
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'mini-icon-btn';
      delBtn.title = 'Delete Page';
      delBtn.ariaLabel = `Delete Page ${i + 1}`;
      delBtn.innerHTML = '&times;';
      delBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (this.pages.length <= 1) {
          showToast('Cannot delete the only remaining page.', 'error');
          return;
        }
        this.pages.splice(i, 1);
        this.activePageIdx = Math.min(this.activePageIdx, this.pages.length - 1);
        this.syncPageStatus();
        await this.renderSidebarThumbnails();
        await this.renderCurrentPage();
      });

      controls.append(rotBtn, upBtn, downBtn, delBtn);
      bar.appendChild(controls);
      card.append(thumbCanvas, bar);
      card.addEventListener('click', async () => {
        await this.selectPage(i);
      });
      this.pagesListEl.appendChild(card);
    }
  }

  async renderCurrentPage() {
    const pg = this.pages[this.activePageIdx];
    if (!pg) return;

    const scale = 1.25 * this.zoom;
    let displayW, displayH;

    if (pg.isBlank) {
      const rotSwap = pg.rotation === 90 || pg.rotation === 270;
      const wPt = rotSwap ? pg.heightPt : pg.widthPt;
      const hPt = rotSwap ? pg.widthPt : pg.heightPt;
      displayW = Math.round(wPt * scale);
      displayH = Math.round(hPt * scale);
      this.pdfCanvas.width = displayW;
      this.pdfCanvas.height = displayH;
      const ctx = this.pdfCanvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, displayW, displayH);
    } else {
      const pdfPage = await this.pdfJsDoc.getPage(pg.srcPageIndex + 1);
      const vp = pdfPage.getViewport({ scale, rotation: (pdfPage.rotate + pg.rotation) % 360 });
      displayW = Math.round(vp.width);
      displayH = Math.round(vp.height);
      this.pdfCanvas.width = displayW;
      this.pdfCanvas.height = displayH;
      await pdfPage.render({ canvasContext: this.pdfCanvas.getContext('2d'), viewport: vp }).promise;
    }

    this.stageEl.style.width = `${displayW}px`;
    this.stageEl.style.height = `${displayH}px`;
    this.drawCanvas.width = displayW;
    this.drawCanvas.height = displayH;

    this.renderActiveAnnotations();
  }

  getToolProps() {
    return {
      fontFamily: document.getElementById('edFontFamily').value,
      fontSizePt: Math.max(8, Math.min(72, Number(document.getElementById('edFontSize').value || 16))),
      color: document.getElementById('edColor').value || '#111827',
      fillMode: document.getElementById('edFillMode').value,
      strokeWidth: Math.max(1, Math.min(24, Number(document.getElementById('edStrokeWidth').value || 3)))
    };
  }

  bindStageInteractions() {
    const getNorm = (e) => {
      const rect = this.overlayLayer.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
      };
    };

    this.overlayLayer.addEventListener('mousedown', (e) => {
      // Ignore clicks inside existing anno-item when in select mode
      if (e.target !== this.overlayLayer && this.activeTool === 'select') return;

      if (this.activeTool === 'select') {
        this.selectedItemId = null;
        this.renderActiveAnnotations();
        return;
      }

      const pg = this.pages[this.activePageIdx];
      if (!pg) return;
      const pt = getNorm(e);
      const props = this.getToolProps();

      if (this.activeTool === 'text') {
        this.pushUndo();
        const id = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        pg.items.push({
          id,
          type: 'text',
          xNorm: Math.min(0.75, pt.x),
          yNorm: Math.min(0.9, pt.y),
          wNorm: 0.25,
          hNorm: 0.05,
          text: 'Click to edit text',
          fontFamily: props.fontFamily,
          fontSizePt: props.fontSizePt,
          color: props.color
        });
        this.selectedItemId = id;
        this.setTool('select');
        this.renderActiveAnnotations();
        // Focus newly created text box
        const el = this.overlayLayer.querySelector(`[data-item-id="${id}"] .anno-text-content`);
        if (el) {
          el.focus();
          document.execCommand('selectAll', false, null);
        }
        return;
      }

      this.isDrawing = true;
      this.drawStart = pt;
      this.pushUndo();

      if (this.activeTool === 'draw') {
        this.currentStroke = {
          id: `item-${Date.now()}`,
          type: 'path',
          points: [pt],
          color: props.color,
          strokeWidth: props.strokeWidth
        };
      } else {
        this.currentStroke = {
          id: `item-${Date.now()}`,
          type: this.activeTool,
          xNorm: pt.x,
          yNorm: pt.y,
          wNorm: 0.001,
          hNorm: 0.001,
          x1Norm: pt.x,
          y1Norm: pt.y,
          x2Norm: pt.x,
          y2Norm: pt.y,
          color: this.activeTool === 'highlight' ? '#facc15' : props.color,
          strokeWidth: props.strokeWidth,
          fillMode: props.fillMode
        };
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isDrawing || !this.currentStroke) return;
      const pt = getNorm(e);

      if (this.currentStroke.type === 'path') {
        this.currentStroke.points.push(pt);
      } else if (this.currentStroke.type === 'line') {
        this.currentStroke.x2Norm = pt.x;
        this.currentStroke.y2Norm = pt.y;
      } else {
        this.currentStroke.xNorm = Math.min(this.drawStart.x, pt.x);
        this.currentStroke.yNorm = Math.min(this.drawStart.y, pt.y);
        this.currentStroke.wNorm = Math.abs(pt.x - this.drawStart.x);
        this.currentStroke.hNorm = Math.abs(pt.y - this.drawStart.y);
      }
      this.drawCanvasLayer(this.currentStroke);
    });

    window.addEventListener('mouseup', () => {
      if (!this.isDrawing || !this.currentStroke) return;
      this.isDrawing = false;
      const pg = this.pages[this.activePageIdx];
      if (pg) {
        const item = this.currentStroke;
        const valid = item.type === 'path'
          ? item.points.length > 1
          : item.type === 'line'
            ? (Math.hypot(item.x2Norm - item.x1Norm, item.y2Norm - item.y1Norm) > 0.01)
            : (item.wNorm > 0.01 && item.hNorm > 0.01);

        if (valid) {
          pg.items.push(item);
          if (item.type !== 'draw' && item.type !== 'path') {
            this.selectedItemId = item.id;
          }
        } else {
          this.undoStack.pop();
        }
      }
      this.currentStroke = null;
      this.renderActiveAnnotations();
    });
  }

  insertImageDataUrl(dataUrl, defaultW = 0.25) {
    const pg = this.pages[this.activePageIdx];
    if (!pg) return;
    const img = new Image();
    img.onload = () => {
      this.pushUndo();
      const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
      const stageAspect = this.drawCanvas.width / Math.max(1, this.drawCanvas.height);
      const wNorm = defaultW;
      const hNorm = Math.min(0.5, wNorm * aspect * stageAspect);
      const id = `item-${Date.now()}`;
      pg.items.push({
        id,
        type: 'image',
        xNorm: 0.35,
        yNorm: 0.35,
        wNorm,
        hNorm,
        dataUrl
      });
      this.selectedItemId = id;
      this.setTool('select');
      this.renderActiveAnnotations();
    };
    img.src = dataUrl;
  }

  pushUndo() {
    this.undoStack.push(JSON.stringify(this.pages.map(p => p.items)));
    if (this.undoStack.length > 35) this.undoStack.shift();
    this.redoStack = [];
    this.syncHistoryButtons();
  }

  undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push(JSON.stringify(this.pages.map(p => p.items)));
    const snap = JSON.parse(this.undoStack.pop());
    this.pages.forEach((p, i) => { p.items = snap[i] || []; });
    this.selectedItemId = null;
    this.syncHistoryButtons();
    this.renderActiveAnnotations();
  }

  redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(JSON.stringify(this.pages.map(p => p.items)));
    const snap = JSON.parse(this.redoStack.pop());
    this.pages.forEach((p, i) => { p.items = snap[i] || []; });
    this.selectedItemId = null;
    this.syncHistoryButtons();
    this.renderActiveAnnotations();
  }

  deleteItem(id) {
    const pg = this.pages[this.activePageIdx];
    if (!pg) return;
    this.pushUndo();
    pg.items = pg.items.filter(it => it.id !== id);
    if (this.selectedItemId === id) this.selectedItemId = null;
    this.renderActiveAnnotations();
  }

  drawCanvasLayer(previewItem = null) {
    const pg = this.pages[this.activePageIdx];
    const ctx = this.drawCanvas.getContext('2d');
    const W = this.drawCanvas.width;
    const H = this.drawCanvas.height;
    ctx.clearRect(0, 0, W, H);
    if (!pg) return;

    const allItems = previewItem ? [...pg.items, previewItem] : pg.items;
    for (const item of allItems) {
      if (item.type === 'path') {
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.strokeWidth * this.zoom;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        item.points.forEach((pt, idx) => {
          const x = pt.x * W, y = pt.y * H;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      } else if (item.type === 'line') {
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.strokeWidth * this.zoom;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(item.x1Norm * W, item.y1Norm * H);
        ctx.lineTo(item.x2Norm * W, item.y2Norm * H);
        ctx.stroke();
        ctx.restore();
      } else if (item.type === 'highlight') {
        ctx.save();
        ctx.fillStyle = item.color || '#facc15';
        ctx.globalAlpha = 0.35;
        ctx.fillRect(item.xNorm * W, item.yNorm * H, item.wNorm * W, item.hNorm * H);
        ctx.restore();
      } else if (item.type === 'whiteout') {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(item.xNorm * W, item.yNorm * H, item.wNorm * W, item.hNorm * H);
        ctx.restore();
      } else if (item.type === 'rect') {
        ctx.save();
        const x = item.xNorm * W, y = item.yNorm * H, w = item.wNorm * W, h = item.hNorm * H;
        if (item.fillMode === 'solid') {
          ctx.fillStyle = item.color;
          ctx.fillRect(x, y, w, h);
        } else {
          ctx.strokeStyle = item.color;
          ctx.lineWidth = item.strokeWidth * this.zoom;
          ctx.strokeRect(x, y, w, h);
        }
        ctx.restore();
      } else if (item.type === 'circle') {
        ctx.save();
        const cx = (item.xNorm + item.wNorm / 2) * W;
        const cy = (item.yNorm + item.hNorm / 2) * H;
        const rx = Math.max(1, (item.wNorm * W) / 2);
        const ry = Math.max(1, (item.hNorm * H) / 2);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        if (item.fillMode === 'solid') {
          ctx.fillStyle = item.color;
          ctx.fill();
        } else {
          ctx.strokeStyle = item.color;
          ctx.lineWidth = item.strokeWidth * this.zoom;
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  renderActiveAnnotations() {
    this.drawCanvasLayer();
    this.overlayLayer.innerHTML = '';
    const pg = this.pages[this.activePageIdx];
    if (!pg) return;

    const W = this.drawCanvas.width;
    const H = this.drawCanvas.height;

    for (const item of pg.items) {
      if (item.type === 'path' || item.type === 'line') continue;

      const box = document.createElement('div');
      box.className = `anno-item ${item.id === this.selectedItemId ? 'selected' : ''}`;
      box.dataset.itemId = item.id;
      box.style.left = `${item.xNorm * W}px`;
      box.style.top = `${item.yNorm * H}px`;
      box.style.width = `${Math.max(24, item.wNorm * W)}px`;
      box.style.height = `${Math.max(20, item.hNorm * H)}px`;

      if (item.type === 'text') {
        const inner = document.createElement('div');
        inner.className = 'anno-text-content';
        inner.contentEditable = 'true';
        inner.textContent = item.text;
        const fontMap = {
          Helvetica: 'Inter, Arial, sans-serif',
          TimesRoman: 'Georgia, Times New Roman, serif',
          Courier: 'JetBrains Mono, Courier New, monospace'
        };
        inner.style.fontFamily = fontMap[item.fontFamily] || 'sans-serif';
        inner.style.fontSize = `${item.fontSizePt * 1.25 * this.zoom}px`;
        inner.style.color = item.color;
        inner.addEventListener('input', () => {
          item.text = inner.innerText;
          item.hNorm = Math.max(item.hNorm, inner.scrollHeight / H);
        });
        box.appendChild(inner);
      } else if (item.type === 'image') {
        const img = document.createElement('img');
        img.src = item.dataUrl;
        img.style.cssText = 'width:100%;height:100%;object-fit:contain;pointer-events:none;';
        box.appendChild(img);
      }

      // Delete & resize handles
      const del = document.createElement('button');
      del.className = 'anno-delete-btn';
      del.innerHTML = '&times;';
      del.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        this.deleteItem(item.id);
      });

      const resize = document.createElement('div');
      resize.className = 'anno-resize-handle';
      resize.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        this.pushUndo();
        const startX = e.clientX, startY = e.clientY;
        const startW = item.wNorm, startH = item.hNorm;
        const onMove = (me) => {
          item.wNorm = Math.max(0.03, startW + (me.clientX - startX) / W);
          item.hNorm = Math.max(0.025, startH + (me.clientY - startY) / H);
          box.style.width = `${item.wNorm * W}px`;
          box.style.height = `${item.hNorm * H}px`;
          this.drawCanvasLayer();
        };
        const onUp = () => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });

      box.append(del, resize);

      // Drag to move
      box.addEventListener('mousedown', (e) => {
        if (this.activeTool !== 'select') return;
        if (e.target === resize || e.target === del) return;
        this.selectedItemId = item.id;
        this.overlayLayer.querySelectorAll('.anno-item').forEach(el => {
          el.classList.toggle('selected', el.dataset.itemId === item.id);
        });

        // Allow typing directly if already focused text box
        if (e.target.isContentEditable && document.activeElement === e.target) return;

        const startX = e.clientX, startY = e.clientY;
        const origX = item.xNorm, origY = item.yNorm;
        let moved = false;

        const onMove = (me) => {
          const dx = (me.clientX - startX) / W;
          const dy = (me.clientY - startY) / H;
          if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) {
            if (!moved) {
              this.pushUndo();
              moved = true;
            }
            item.xNorm = Math.max(0, Math.min(1 - item.wNorm, origX + dx));
            item.yNorm = Math.max(0, Math.min(1 - item.hNorm, origY + dy));
            box.style.left = `${item.xNorm * W}px`;
            box.style.top = `${item.yNorm * H}px`;
            this.drawCanvasLayer();
          }
        };
        const onUp = () => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });

      this.overlayLayer.appendChild(box);
    }
  }

  async exportPdf() {
    if (!this.pages.length) return;
    try {
      this.exportBtn.disabled = true;
      this.exportBtn.textContent = 'Exporting...';

      const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
      const srcDoc = this.rawPdfBytes ? await PDFDocument.load(this.rawPdfBytes) : null;
      const outDoc = await PDFDocument.create();

      const fonts = {
        Helvetica: await outDoc.embedFont(StandardFonts.Helvetica),
        TimesRoman: await outDoc.embedFont(StandardFonts.TimesRoman),
        Courier: await outDoc.embedFont(StandardFonts.Courier)
      };

      for (const pg of this.pages) {
        let page;
        if (pg.isBlank || !srcDoc) {
          const swap = pg.rotation === 90 || pg.rotation === 270;
          page = outDoc.addPage([swap ? pg.heightPt : pg.widthPt, swap ? pg.widthPt : pg.heightPt]);
        } else {
          const srcPage = srcDoc.getPage(pg.srcPageIndex);
          const totalRot = ((srcPage.getRotation().angle || 0) + pg.rotation) % 360;
          if (totalRot === 0) {
            const [copied] = await outDoc.copyPages(srcDoc, [pg.srcPageIndex]);
            page = outDoc.addPage(copied);
          } else {
            const embedded = await outDoc.embedPage(srcPage);
            const { width: ew, height: eh } = embedded;
            if (totalRot === 90) {
              page = outDoc.addPage([eh, ew]);
              page.drawPage(embedded, { x: 0, y: ew, rotate: degrees(-90) });
            } else if (totalRot === 180) {
              page = outDoc.addPage([ew, eh]);
              page.drawPage(embedded, { x: ew, y: eh, rotate: degrees(180) });
            } else {
              page = outDoc.addPage([eh, ew]);
              page.drawPage(embedded, { x: eh, y: 0, rotate: degrees(90) });
            }
          }
        }

        const { width: pW, height: pH } = page.getSize();

        for (const item of pg.items) {
          const c = hexToRgbNorm(item.color || '#111827');
          const colorRgb = rgb(c.r, c.g, c.b);

          if (item.type === 'whiteout') {
            page.drawRectangle({
              x: item.xNorm * pW,
              y: pH - (item.yNorm + item.hNorm) * pH,
              width: item.wNorm * pW,
              height: item.hNorm * pH,
              color: rgb(1, 1, 1)
            });
          } else if (item.type === 'highlight') {
            page.drawRectangle({
              x: item.xNorm * pW,
              y: pH - (item.yNorm + item.hNorm) * pH,
              width: item.wNorm * pW,
              height: item.hNorm * pH,
              color: colorRgb,
              opacity: 0.35
            });
          } else if (item.type === 'rect') {
            const opts = {
              x: item.xNorm * pW,
              y: pH - (item.yNorm + item.hNorm) * pH,
              width: item.wNorm * pW,
              height: item.hNorm * pH
            };
            if (item.fillMode === 'solid') opts.color = colorRgb;
            else {
              opts.borderColor = colorRgb;
              opts.borderWidth = item.strokeWidth || 2;
            }
            page.drawRectangle(opts);
          } else if (item.type === 'circle') {
            const opts = {
              x: (item.xNorm + item.wNorm / 2) * pW,
              y: pH - (item.yNorm + item.hNorm / 2) * pH,
              xScale: (item.wNorm * pW) / 2,
              yScale: (item.hNorm * pH) / 2
            };
            if (item.fillMode === 'solid') opts.color = colorRgb;
            else {
              opts.borderColor = colorRgb;
              opts.borderWidth = item.strokeWidth || 2;
            }
            page.drawEllipse(opts);
          } else if (item.type === 'line') {
            page.drawLine({
              start: { x: item.x1Norm * pW, y: pH - item.y1Norm * pH },
              end: { x: item.x2Norm * pW, y: pH - item.y2Norm * pH },
              thickness: item.strokeWidth || 2,
              color: colorRgb
            });
          } else if (item.type === 'path' && item.points?.length > 1) {
            for (let k = 1; k < item.points.length; k++) {
              const a = item.points[k - 1];
              const b = item.points[k];
              page.drawLine({
                start: { x: a.x * pW, y: pH - a.y * pH },
                end: { x: b.x * pW, y: pH - b.y * pH },
                thickness: item.strokeWidth || 2,
                color: colorRgb
              });
            }
          } else if (item.type === 'text' && item.text?.trim()) {
            const font = fonts[item.fontFamily] || fonts.Helvetica;
            const fontSize = item.fontSizePt || 14;
            const lines = item.text.split('\n');
            let curY = pH - item.yNorm * pH - fontSize;
            for (const line of lines) {
              page.drawText(line, {
                x: item.xNorm * pW + 3,
                y: curY,
                size: fontSize,
                font,
                color: colorRgb,
                maxWidth: Math.max(40, item.wNorm * pW - 6)
              });
              curY -= fontSize * 1.25;
            }
          } else if (item.type === 'image' && item.dataUrl) {
            const imgBytes = await (await fetch(item.dataUrl)).arrayBuffer();
            const isJpg = item.dataUrl.startsWith('data:image/jpeg');
            const embeddedImg = isJpg ? await outDoc.embedJpg(imgBytes) : await outDoc.embedPng(imgBytes);
            page.drawImage(embeddedImg, {
              x: item.xNorm * pW,
              y: pH - (item.yNorm + item.hNorm) * pH,
              width: item.wNorm * pW,
              height: item.hNorm * pH
            });
          }
        }
      }

      const finalBytes = await outDoc.save();
      downloadBlob(new Blob([finalBytes], { type: 'application/pdf' }), `${stripExt(this.fileName)}-edited.pdf`);
      showToast('Edited PDF exported & downloaded!', 'success');
    } catch (err) {
      console.error(err);
      showToast(`Export failed: ${err.message}`, 'error');
    } finally {
      this.exportBtn.disabled = false;
      this.exportBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Export Edited PDF`;
    }
  }
}
