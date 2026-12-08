import { TOOLS } from './registry.js';
import {
  downloadBlob,
  escapeHtml,
  formatBytes,
  generateSampleFile,
  getExt,
  isValidPageRange,
  showToast,
  stripExt,
  verifyFileSignature,
  verifyOutputArtifacts
} from './utils.js';
import { convertImages, imagesToPdf, pdfToImages } from './converters/imageConverter.js';
import { excelToPdf, pdfToExcel, pdfToPpt, pdfToWord, pptToPdf, wordToPdf } from './converters/officeConverter.js';
import { mergePdfs, splitPdf, watermarkAndNumberPdf } from './converters/pdfTools.js';
import { PdfEditorController } from './editor/pdfEditor.js';

const RECENT_STORAGE_KEY = 'docuflow_recent_tools';

class DocuFlowApp {
  constructor() {
    this.activeFilter = 'all';
    this.searchQuery = '';
    this.currentTool = null;
    this.files = [];
    this.recentIds = this.loadRecentIds();
    this.editor = new PdfEditorController();

    this.initTheme();
    this.renderRecentTools();
    this.renderToolsGrid();
    this.bindEvents();
  }

  initTheme() {
    const saved = localStorage.getItem('docuflow_theme') || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    this.syncThemeIcons(saved);
  }

  syncThemeIcons(theme) {
    document.getElementById('themeIconSun').classList.toggle('hidden', theme === 'light');
    document.getElementById('themeIconMoon').classList.toggle('hidden', theme === 'dark');
  }

  loadRecentIds() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  recordRecentTool(toolId) {
    this.recentIds = [toolId, ...this.recentIds.filter(id => id !== toolId)].slice(0, 4);
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(this.recentIds));
    } catch {
      // ignore storage quota errors
    }
    this.renderRecentTools();
  }

  renderRecentTools() {
    const bar = document.getElementById('recentToolsBar');
    const list = document.getElementById('recentToolsList');
    if (!bar || !list) return;

    const validTools = this.recentIds
      .map(id => TOOLS.find(t => t.id === id))
      .filter(Boolean);

    if (!validTools.length) {
      bar.classList.add('hidden');
      return;
    }

    bar.classList.remove('hidden');
    list.innerHTML = validTools.map(tool => `
      <button type="button" class="recent-chip" data-recent-id="${tool.id}">
        <span>${escapeHtml(tool.name)}</span>
      </button>
    `).join('');

    list.querySelectorAll('.recent-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const tool = TOOLS.find(t => t.id === btn.dataset.recentId);
        if (tool) this.openTool(tool);
      });
    });
  }

  bindEvents() {
    // Theme toggle
    document.getElementById('themeToggleBtn').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('docuflow_theme', next);
      this.syncThemeIcons(next);
    });

    // Help / Usability Shortcuts Modal
    const helpModal = document.getElementById('helpModal');
    const openHelp = () => helpModal.classList.remove('hidden');
    const closeHelp = () => helpModal.classList.add('hidden');
    document.getElementById('helpModalBtn').addEventListener('click', openHelp);
    document.getElementById('closeHelpModalBtn').addEventListener('click', closeHelp);
    document.getElementById('helpDoneBtn').addEventListener('click', closeHelp);
    helpModal.addEventListener('click', (e) => {
      if (e.target === helpModal) closeHelp();
    });

    // Brand & Back navigation (click + keyboard Enter/Space on brand)
    const homeBtn = document.getElementById('navHomeBtn');
    homeBtn.addEventListener('click', () => this.showHome());
    homeBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.showHome();
      }
    });
    document.getElementById('backToHomeBtn').addEventListener('click', () => this.showHome());
    document.getElementById('editorBackBtn').addEventListener('click', () => this.showHome());

    // Edit PDF Studio launch buttons
    document.getElementById('navEditPdfBtn').addEventListener('click', () => this.openEditor());
    document.getElementById('headerQuickEditBtn').addEventListener('click', () => this.openEditor());
    document.getElementById('heroStartEditBtn')?.addEventListener('click', () => this.openEditor());

    // Navbar filters
    document.querySelectorAll('[data-nav-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.showHome();
        this.setFilter(btn.dataset.navFilter);
      });
    });

    // Filter pills
    document.querySelectorAll('#filterTabs .filter-tab').forEach(btn => {
      btn.addEventListener('click', () => this.setFilter(btn.dataset.filter));
    });

    // Search
    const searchInput = document.getElementById('toolSearchInput');
    searchInput.addEventListener('input', (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.renderToolsGrid();
    });

    // Global HCI Keyboard Shortcuts (Ctrl+K, /, ?, Escape)
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const isEditingText = document.activeElement?.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(tag);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.showHome();
        searchInput.focus();
        searchInput.select();
        return;
      }

      if (!isEditingText && e.key === '/' && !document.getElementById('homeView').classList.contains('hidden')) {
        e.preventDefault();
        searchInput.focus();
        return;
      }

      if (!isEditingText && e.key === '?') {
        e.preventDefault();
        openHelp();
        return;
      }

      if (e.key === 'Escape') {
        if (!helpModal.classList.contains('hidden')) {
          closeHelp();
          return;
        }
        const sigModal = document.getElementById('signatureModal');
        if (sigModal && !sigModal.classList.contains('hidden')) {
          sigModal.classList.add('hidden');
          return;
        }
        if (document.activeElement === searchInput && searchInput.value) {
          searchInput.value = '';
          this.searchQuery = '';
          this.renderToolsGrid();
        }
      }
    });

    // Workspace Upload & Actions
    const wsDrop = document.getElementById('wsDropzone');
    const wsInput = document.getElementById('wsFileInput');

    document.getElementById('dzSelectBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      wsInput.click();
    });
    document.getElementById('addMoreFilesBtn').addEventListener('click', () => wsInput.click());
    document.getElementById('clearFilesBtn').addEventListener('click', () => {
      this.files = [];
      this.syncStageVisibility();
    });

    // Click or keyboard Enter/Space on dropzone opens file browser
    wsDrop.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      wsInput.click();
    });
    wsDrop.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target === wsDrop) {
        e.preventDefault();
        wsInput.click();
      }
    });

    wsInput.addEventListener('change', async (e) => {
      if (e.target.files?.length) await this.addFiles(Array.from(e.target.files));
      e.target.value = '';
    });

    wsDrop.addEventListener('dragover', (e) => {
      e.preventDefault();
      wsDrop.classList.add('dragover');
    });
    wsDrop.addEventListener('dragleave', () => wsDrop.classList.remove('dragover'));
    wsDrop.addEventListener('drop', async (e) => {
      e.preventDefault();
      wsDrop.classList.remove('dragover');
      if (e.dataTransfer?.files?.length) {
        await this.addFiles(Array.from(e.dataTransfer.files));
      }
    });

    // Clipboard image paste support (Ctrl+V) in Image tools
    window.addEventListener('paste', async (e) => {
      if (document.getElementById('workspaceView').classList.contains('hidden')) return;
      if (!this.currentTool || !['jpg-to-png', 'png-to-jpg', 'img-to-pdf'].includes(this.currentTool.id)) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgFiles = items
        .filter(it => it.kind === 'file' && it.type.startsWith('image/'))
        .map(it => it.getAsFile())
        .filter(Boolean);
      if (imgFiles.length) {
        await this.addFiles(imgFiles);
        showToast(`Pasted ${imgFiles.length} image(s) from clipboard.`, 'info');
      }
    });

    document.getElementById('dzSampleBtn').addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!this.currentTool) return;
      try {
        const sample = await generateSampleFile(this.currentTool.sampleType);
        await this.addFiles([sample]);
        if (this.currentTool.id === 'merge-pdf') {
          const sample2 = await generateSampleFile('pdf-table');
          await this.addFiles([sample2]);
        }
        showToast(`Loaded sample file: ${sample.name}`, 'info');
      } catch (err) {
        showToast(`Could not generate sample: ${err.message}`, 'error');
      }
    });

    document.getElementById('processActionBtn').addEventListener('click', () => this.runConversion());
  }

  setFilter(filter) {
    this.activeFilter = filter;
    document.querySelectorAll('#filterTabs .filter-tab').forEach(b => {
      const isMatch = b.dataset.filter === filter;
      b.classList.toggle('active', isMatch);
      b.setAttribute('aria-selected', String(isMatch));
    });
    document.querySelectorAll('[data-nav-filter]').forEach(n => {
      n.classList.toggle('active', n.dataset.navFilter === filter);
    });
    this.renderToolsGrid();
  }

  renderToolsGrid() {
    const grid = document.getElementById('toolsGrid');
    const filtered = TOOLS.filter(t => {
      const matchCat = this.activeFilter === 'all' || t.category === this.activeFilter;
      const q = this.searchQuery;
      const matchSearch = !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.tag.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:48px;color:var(--text-muted);">No tools matched "${escapeHtml(this.searchQuery)}". Press <strong>Esc</strong> to clear search.</div>`;
      return;
    }

    grid.innerHTML = filtered.map(tool => `
      <button class="tool-card" data-tool-id="${tool.id}" data-cat="${tool.colorCat}">
        <div class="tool-card-top">
          <div class="tool-icon">${tool.icon}</div>
          <div class="tool-badges">
            <span class="tool-tag ${tool.featured ? 'featured' : ''}">${tool.tag}</span>
            ${tool.multiple ? '<span class="tool-batch-badge">Batch</span>' : ''}
          </div>
        </div>
        <h3>${escapeHtml(tool.name)}</h3>
        <p>${escapeHtml(tool.description)}</p>
        <div class="tool-card-footer">
          <span>${tool.isEditor ? 'Launch Studio' : 'Open Converter'}</span>
          <span>&rarr;</span>
        </div>
      </button>
    `).join('');

    grid.querySelectorAll('.tool-card').forEach(card => {
      card.addEventListener('click', () => {
        const tool = TOOLS.find(t => t.id === card.dataset.toolId);
        if (tool) this.openTool(tool);
      });
    });
  }

  showHome() {
    document.getElementById('homeView').classList.remove('hidden');
    document.getElementById('workspaceView').classList.add('hidden');
    document.getElementById('editorView').classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  openEditor() {
    this.recordRecentTool('edit-pdf');
    document.getElementById('homeView').classList.add('hidden');
    document.getElementById('workspaceView').classList.add('hidden');
    document.getElementById('editorView').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  openTool(tool) {
    this.recordRecentTool(tool.id);

    if (tool.isEditor) {
      this.openEditor();
      return;
    }

    this.currentTool = tool;
    this.files = [];

    document.getElementById('homeView').classList.add('hidden');
    document.getElementById('editorView').classList.add('hidden');
    document.getElementById('workspaceView').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });

    document.getElementById('wsTitle').textContent = tool.name;
    document.getElementById('wsDesc').textContent = tool.description;
    document.getElementById('wsFormatBadge').textContent = tool.tag;
    document.getElementById('dzTitle').textContent = tool.multiple ? 'Drop your files here' : 'Drop your file here';
    document.getElementById('dzSubtitle').textContent = `Accepted: ${tool.acceptLabel}`;

    const isImgTool = ['jpg-to-png', 'png-to-jpg', 'img-to-pdf'].includes(tool.id);
    document.getElementById('dzPasteHint').textContent = isImgTool
      ? 'Tip: Drag & drop files, press Enter to browse, or press Ctrl+V to paste an image.'
      : 'Tip: Drag & drop files or press Enter to browse from your device.';

    const wsInput = document.getElementById('wsFileInput');
    wsInput.accept = tool.accept || '*/*';
    wsInput.multiple = Boolean(tool.multiple);

    document.getElementById('addMoreFilesBtn').classList.toggle('hidden', !tool.multiple);
    document.getElementById('processActionBtn').textContent = tool.category === 'organize' ? `Run ${tool.name}` : `Convert (${tool.tag})`;

    this.renderOptionsForm(tool);
    this.syncStageVisibility();
  }

  updateStepper(activeStep) {
    const pills = document.querySelectorAll('#wsStepper .step-pill');
    pills.forEach(pill => {
      const s = Number(pill.dataset.step);
      pill.classList.toggle('done', s < activeStep);
      pill.classList.toggle('active', s === activeStep);
    });
  }

  renderOptionsForm(tool) {
    const form = document.getElementById('wsOptionsForm');
    if (!tool.options || tool.options.length === 0) {
      form.innerHTML = `<p style="font-size:0.88rem;color:var(--text-muted);margin:0 0 12px;">Reorder your files on the left using the arrow buttons, then click Run.</p>`;
      return;
    }

    form.innerHTML = tool.options.map(opt => {
      if (opt.type === 'select') {
        const optsHtml = opt.choices.map(c => `<option value="${c.value}" ${c.value === opt.default ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('');
        return `<div class="option-group"><label for="opt-${opt.id}">${escapeHtml(opt.label)}</label><select id="opt-${opt.id}">${optsHtml}</select></div>`;
      }
      if (opt.type === 'range') {
        return `<div class="option-group"><label for="opt-${opt.id}"><span>${escapeHtml(opt.label)}</span><span id="opt-val-${opt.id}">${opt.default}%</span></label><input type="range" id="opt-${opt.id}" min="${opt.min}" max="${opt.max}" value="${opt.default}" /></div>`;
      }
      if (opt.type === 'color') {
        return `<div class="option-group"><label for="opt-${opt.id}">${escapeHtml(opt.label)}</label><input type="color" id="opt-${opt.id}" value="${opt.default}" /></div>`;
      }
      if (opt.type === 'text') {
        return `<div class="option-group"><label for="opt-${opt.id}">${escapeHtml(opt.label)}</label><input type="text" id="opt-${opt.id}" value="${escapeHtml(opt.default || '')}" /></div>`;
      }
      if (opt.type === 'checkbox') {
        return `<div class="option-group"><label class="checkbox-row"><input type="checkbox" id="opt-${opt.id}" ${opt.default ? 'checked' : ''} /><span>${escapeHtml(opt.label)}</span></label></div>`;
      }
      return '';
    }).join('');

    tool.options.forEach(opt => {
      const el = document.getElementById(`opt-${opt.id}`);
      if (!el) return;
      if (opt.type === 'range') {
        el.addEventListener('input', () => {
          document.getElementById(`opt-val-${opt.id}`).textContent = `${el.value}%`;
        });
      }
      el.addEventListener('input', () => this.validateWorkspaceState());
      el.addEventListener('change', () => this.validateWorkspaceState());
    });
  }

  readOptions() {
    const values = {};
    if (!this.currentTool?.options) return values;
    for (const opt of this.currentTool.options) {
      const el = document.getElementById(`opt-${opt.id}`);
      if (!el) continue;
      values[opt.id] = opt.type === 'checkbox' ? el.checked : el.value;
    }
    return values;
  }

  async validateIncomingFiles(incoming) {
    const acceptedExts = (this.currentTool?.accept || '')
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(s => s.startsWith('.'));

    const valid = [];
    for (const f of incoming) {
      const ext = '.' + getExt(f.name);
      if (acceptedExts.length && !acceptedExts.includes(ext) && !(f.type && this.currentTool.accept.includes(f.type))) {
        showToast(`Unsupported file "${f.name}". Expected: ${this.currentTool.acceptLabel}.`, 'error');
        continue;
      }

      const sigCheck = await verifyFileSignature(f);
      if (!sigCheck.ok) {
        showToast(sigCheck.reason, 'error');
        continue;
      }

      if (this.currentTool.multiple && this.files.some(existing => existing.name === f.name && existing.size === f.size)) {
        showToast(`Skipped duplicate file "${f.name}".`, 'info');
        continue;
      }

      valid.push(f);
    }
    return valid;
  }

  async addFiles(newFiles) {
    if (!this.currentTool) return;
    const valid = await this.validateIncomingFiles(newFiles);
    if (!valid.length) return;

    if (!this.currentTool.multiple) {
      this.files = [valid[0]];
    } else {
      this.files.push(...valid);
    }
    this.syncStageVisibility();
  }

  validateWorkspaceState() {
    const banner = document.getElementById('wsValidationBanner');
    const actionBtn = document.getElementById('processActionBtn');
    if (!banner || !actionBtn || !this.currentTool) return true;

    let warning = '';
    const id = this.currentTool.id;
    const opts = this.readOptions();

    if (id === 'merge-pdf' && this.files.length < 2) {
      warning = 'Add at least 1 more PDF file (2 minimum) to combine documents.';
    } else if (id === 'split-pdf') {
      const rangesInput = document.getElementById('opt-ranges');
      if (rangesInput) rangesInput.disabled = opts.mode === 'all';
      if (opts.mode === 'range' && !isValidPageRange(opts.ranges)) {
        warning = 'Enter a valid page range (e.g. 1-2, 4).';
      }
    } else if (id === 'watermark-pdf') {
      if (!String(opts.watermarkText || '').trim() && !opts.addPageNumbers) {
        warning = 'Enter watermark text or enable page numbers before running.';
      }
    }

    if (warning) {
      banner.textContent = warning;
      banner.classList.remove('hidden');
      actionBtn.disabled = true;
      return false;
    }

    banner.classList.add('hidden');
    banner.textContent = '';
    actionBtn.disabled = this.files.length === 0;
    return true;
  }

  syncStageVisibility() {
    const hasFiles = this.files.length > 0;
    document.getElementById('wsDropzone').classList.toggle('hidden', hasFiles);
    document.getElementById('wsStage').classList.toggle('hidden', !hasFiles);
    document.getElementById('stageProgressWrap').classList.add('hidden');
    document.getElementById('stageResultCard').classList.add('hidden');
    document.getElementById('stagePreviewArea').classList.add('hidden');
    document.getElementById('stagePreviewArea').innerHTML = '';

    this.updateStepper(hasFiles ? 2 : 1);

    if (hasFiles) {
      this.renderFileList();
      this.validateWorkspaceState();
    }
  }

  renderFileList() {
    const list = document.getElementById('fileList');
    const pill = document.getElementById('queueSummaryPill');
    const totalBytes = this.files.reduce((sum, f) => sum + (f.size || 0), 0);
    if (pill) {
      pill.textContent = `${this.files.length} file${this.files.length === 1 ? '' : 's'} • ${formatBytes(totalBytes)}`;
    }

    list.innerHTML = '';
    this.files.forEach((file, idx) => {
      const ext = getExt(file.name).toUpperCase() || 'FILE';
      const item = document.createElement('div');
      item.className = 'file-item';

      if (this.files.length > 1) {
        const order = document.createElement('span');
        order.className = 'file-order-badge';
        order.textContent = `#${idx + 1}`;
        item.appendChild(order);
      }

      const thumb = document.createElement('div');
      thumb.className = 'file-thumb';
      if (file.type.startsWith('image/')) {
        const img = document.createElement('img');
        img.src = URL.createObjectURL(file);
        img.onload = () => URL.revokeObjectURL(img.src);
        thumb.appendChild(img);
      } else {
        thumb.textContent = ext.slice(0, 4);
      }

      const meta = document.createElement('div');
      meta.className = 'file-meta';
      meta.innerHTML = `<div class="file-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</div><div class="file-sub">${formatBytes(file.size)}</div>`;

      const actions = document.createElement('div');
      actions.className = 'file-actions';

      if (this.files.length > 1) {
        const up = document.createElement('button');
        up.className = 'mini-icon-btn';
        up.innerHTML = '&uarr;';
        up.title = 'Move up';
        up.ariaLabel = `Move ${file.name} up`;
        up.disabled = idx === 0;
        up.addEventListener('click', () => {
          [this.files[idx - 1], this.files[idx]] = [this.files[idx], this.files[idx - 1]];
          this.renderFileList();
        });

        const down = document.createElement('button');
        down.className = 'mini-icon-btn';
        down.innerHTML = '&darr;';
        down.title = 'Move down';
        down.ariaLabel = `Move ${file.name} down`;
        down.disabled = idx === this.files.length - 1;
        down.addEventListener('click', () => {
          [this.files[idx + 1], this.files[idx]] = [this.files[idx], this.files[idx + 1]];
          this.renderFileList();
        });

        actions.append(up, down);
      }

      const rm = document.createElement('button');
      rm.className = 'mini-icon-btn';
      rm.innerHTML = '&times;';
      rm.title = 'Remove file';
      rm.ariaLabel = `Remove ${file.name}`;
      rm.addEventListener('click', () => {
        this.files.splice(idx, 1);
        this.syncStageVisibility();
      });
      actions.appendChild(rm);

      item.append(thumb, meta, actions);
      list.appendChild(item);
    });
  }

  async runConversion() {
    if (!this.currentTool || !this.files.length) return;
    if (!this.validateWorkspaceState()) return;

    const btn = document.getElementById('processActionBtn');
    const progWrap = document.getElementById('stageProgressWrap');
    const progFill = document.getElementById('progressBarFill');
    const progLabel = document.getElementById('progressLabel');
    const progPct = document.getElementById('progressPct');
    const resultCard = document.getElementById('stageResultCard');
    const previewArea = document.getElementById('stagePreviewArea');

    const onProgress = (pct, text) => {
      progFill.style.width = `${pct}%`;
      progPct.textContent = `${pct}%`;
      if (text) progLabel.textContent = text;
    };

    try {
      btn.disabled = true;
      resultCard.classList.add('hidden');
      progWrap.classList.remove('hidden');
      onProgress(5, 'Starting...');

      const opts = this.readOptions();
      const id = this.currentTool.id;
      let outputs = [];
      let previewHtml = '';

      if (id === 'jpg-to-png') {
        outputs = await convertImages(this.files, 'png', opts, onProgress);
      } else if (id === 'png-to-jpg') {
        outputs = await convertImages(this.files, 'jpeg', opts, onProgress);
      } else if (id === 'img-to-pdf') {
        outputs = await imagesToPdf(this.files, opts, onProgress);
      } else if (id === 'pdf-to-img') {
        outputs = await pdfToImages(this.files[0], opts, onProgress);
        previewHtml = `<div class="pages-grid">${outputs.map((o, i) => `<div class="page-thumb-card"><img src="${o.dataUrl}" alt="Page ${i + 1}"/><div class="page-thumb-controls"><span>Page ${i + 1}</span></div></div>`).join('')}</div>`;
      } else if (id === 'word-to-pdf') {
        const res = await wordToPdf(this.files[0], opts, onProgress);
        outputs = res.outputs;
        previewHtml = res.previewHtml;
      } else if (id === 'pdf-to-word') {
        const res = await pdfToWord(this.files[0], opts, onProgress);
        outputs = res.outputs;
        previewHtml = res.previewHtml;
      } else if (id === 'excel-to-pdf') {
        const res = await excelToPdf(this.files[0], opts, onProgress);
        outputs = res.outputs;
        previewHtml = res.previewHtml;
      } else if (id === 'pdf-to-excel') {
        const res = await pdfToExcel(this.files[0], opts, onProgress);
        outputs = res.outputs;
        previewHtml = res.previewHtml;
      } else if (id === 'ppt-to-pdf') {
        const res = await pptToPdf(this.files[0], opts, onProgress);
        outputs = res.outputs;
        previewHtml = res.previewHtml;
      } else if (id === 'pdf-to-ppt') {
        const res = await pdfToPpt(this.files[0], opts, onProgress);
        outputs = res.outputs;
        previewHtml = res.previewHtml;
      } else if (id === 'merge-pdf') {
        if (this.files.length < 2) throw new Error('Please add at least 2 PDF files to merge.');
        outputs = await mergePdfs(this.files, onProgress);
      } else if (id === 'split-pdf') {
        outputs = await splitPdf(this.files[0], opts, onProgress);
      } else if (id === 'watermark-pdf') {
        outputs = await watermarkAndNumberPdf(this.files[0], opts, onProgress);
      }

      const verification = await verifyOutputArtifacts(outputs);
      if (!verification.ok) {
        throw new Error(verification.reason);
      }

      if (previewHtml) {
        previewArea.innerHTML = previewHtml;
        previewArea.classList.remove('hidden');
      }

      this.updateStepper(3);
      this.showResult(outputs);
      showToast('Conversion verified & finished successfully!', 'success');
    } catch (err) {
      console.error(err);
      showToast(`Conversion error: ${err.message}`, 'error');
    } finally {
      this.validateWorkspaceState();
    }
  }

  showResult(outputs) {
    const resultCard = document.getElementById('stageResultCard');
    const summary = document.getElementById('resultSummary');
    const actions = document.getElementById('resultActions');
    actions.innerHTML = '';

    if (outputs.length === 1) {
      const out = outputs[0];
      summary.textContent = `Verified • ${out.name} (${formatBytes(out.blob.size)}) is ready to download.`;

      const dlBtn = document.createElement('button');
      dlBtn.className = 'btn btn-primary';
      dlBtn.textContent = `Download ${out.name}`;
      dlBtn.addEventListener('click', () => downloadBlob(out.blob, out.name));
      actions.appendChild(dlBtn);

      if (out.name.toLowerCase().endsWith('.pdf')) {
        const editBtn = document.createElement('button');
        editBtn.className = 'btn btn-secondary';
        editBtn.textContent = 'Open in PDF Studio';
        editBtn.addEventListener('click', async () => {
          const bytes = new Uint8Array(await out.blob.arrayBuffer());
          this.openEditor();
          await this.editor.loadBytes(bytes, out.name);
        });
        actions.appendChild(editBtn);
      }
    } else if (outputs.length > 1) {
      const totalSize = outputs.reduce((acc, o) => acc + o.blob.size, 0);
      summary.textContent = `Verified • Generated ${outputs.length} files (${formatBytes(totalSize)} total).`;

      const zipBtn = document.createElement('button');
      zipBtn.className = 'btn btn-primary';
      zipBtn.textContent = `Download All as ZIP (${outputs.length})`;
      zipBtn.addEventListener('click', async () => {
        const zip = new window.JSZip();
        outputs.forEach(o => zip.file(o.name, o.blob));
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        downloadBlob(zipBlob, `${stripExt(this.files[0]?.name || 'converted')}-files.zip`);
      });
      actions.appendChild(zipBtn);

      outputs.slice(0, 3).forEach(o => {
        const btn = document.createElement('button');
        btn.className = 'btn btn-secondary btn-sm';
        btn.textContent = o.name;
        btn.addEventListener('click', () => downloadBlob(o.blob, o.name));
        actions.appendChild(btn);
      });
    }

    const anotherBtn = document.createElement('button');
    anotherBtn.className = 'btn btn-ghost btn-sm';
    anotherBtn.textContent = 'Convert Another';
    anotherBtn.addEventListener('click', () => {
      this.files = [];
      this.syncStageVisibility();
    });
    actions.appendChild(anotherBtn);

    resultCard.classList.remove('hidden');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.docuflowApp = new DocuFlowApp();
});
