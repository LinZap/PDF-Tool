import * as pdfjsLib from '../node_modules/pdfjs-dist/build/pdf.mjs';
import Sortable from '../node_modules/sortablejs/modular/sortable.complete.esm.js';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  new URL('../node_modules/pdfjs-dist/build/pdf.worker.mjs', import.meta.url).toString();

const { PDFDocument } = window.PDFLib;

const A4_W = 595.28;
const A4_H = 841.89;
const THUMB_WIDTH = 220;

const els = {
  btnAdd: document.getElementById('btn-add'),
  btnClear: document.getElementById('btn-clear'),
  btnExport: document.getElementById('btn-export'),
  fileInput: document.getElementById('file-input'),
  dropZone: document.getElementById('drop-zone'),
  emptyHint: document.getElementById('empty-hint'),
  grid: document.getElementById('grid'),
  status: document.getElementById('status'),
  overlay: document.getElementById('overlay'),
  overlayMsg: document.getElementById('overlay-msg'),
  pwdModal: document.getElementById('pwd-modal'),
  pwdForm: document.getElementById('pwd-form'),
  pwdFile: document.getElementById('pwd-file'),
  pwdInput: document.getElementById('pwd-input'),
  pwdError: document.getElementById('pwd-error'),
  pwdShow: document.getElementById('pwd-show'),
  pwdCancel: document.getElementById('pwd-cancel'),
  btnAddDivider: document.getElementById('btn-add-divider'),
  btnDeleteSelected: document.getElementById('btn-delete-selected'),
  divModal: document.getElementById('divider-modal'),
  divForm: document.getElementById('divider-form'),
  divModalTitle: document.getElementById('divider-modal-title'),
  divInput: document.getElementById('divider-input'),
  divCancel: document.getElementById('divider-cancel')
};

els.pwdShow.addEventListener('change', () => {
  els.pwdInput.type = els.pwdShow.checked ? 'text' : 'password';
});

// In-memory model. Each tile is one page in the final output.
// Shape:
//   { id, kind: 'image', file: File, name: string, thumbUrl: string }
//   { id, kind: 'pdfPage', sourceId: string, sourceName: string,
//     sourceBytes: ArrayBuffer, pageIndex: number, thumbUrl: string }
const tiles = [];
let nextId = 1;

// Tracks the last single-clicked tile id, used as the anchor for Shift+click
// range selection.
let selectionAnchorId = null;

const sortable = Sortable.create(els.grid, {
  animation: 140,
  ghostClass: 'sortable-ghost',
  chosenClass: 'sortable-chosen',
  multiDrag: true,
  selectedClass: 'tile-selected',
  // Use a key that won't conflict with our Shift handler. Ctrl+click on a tile
  // toggles selection; plain click clears selection.
  multiDragKey: 'Control',
  // Auto-scroll the drop-zone when dragging near its top/bottom edge.
  scroll: els.dropZone,
  scrollSensitivity: 80,
  scrollSpeed: 18,
  bubbleScroll: true,
  // Force fallback drag (mouse-based instead of native HTML5 DnD) so
  // AutoScroll fires reliably during a slow hover near the edge.
  forceFallback: true,
  fallbackTolerance: 4,
  onEnd: () => {
    const newOrder = Array.from(els.grid.children).map(
      (el) => Number(el.dataset.id)
    );
    tiles.sort((a, b) => newOrder.indexOf(a.id) - newOrder.indexOf(b.id));
    refreshIndices();
  },
  onSelect: updateSelectionUI,
  onDeselect: updateSelectionUI
});

// Shift+click range selection. Must run before SortableJS processes the click,
// so we listen on mousedown and stop propagation when we handle it.
els.grid.addEventListener('mousedown', (e) => {
  // Ignore clicks on the remove button or other UI inside the tile.
  if (e.button !== 0) return;
  if (e.target.closest('.tile-remove')) return;
  const tileEl = e.target.closest('.tile');
  if (!tileEl) return;

  if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    e.stopImmediatePropagation();
    selectRangeTo(tileEl);
  }
}, true);

// Track the anchor on plain clicks (no modifier).
els.grid.addEventListener('click', (e) => {
  if (e.target.closest('.tile-remove')) return;
  const tileEl = e.target.closest('.tile');
  if (!tileEl) return;
  if (e.shiftKey) return;
  // Both plain click and Ctrl+click can update the anchor — anchor is "the
  // last individually clicked tile", so user can build a range from it.
  selectionAnchorId = Number(tileEl.dataset.id);
});

// Click on empty area inside the drop zone clears selection.
els.dropZone.addEventListener('click', (e) => {
  if (e.target === els.dropZone || e.target === els.grid) {
    clearSelection();
    selectionAnchorId = null;
  }
});

function selectRangeTo(tileEl) {
  const tilesInOrder = Array.from(els.grid.children);
  const targetIdx = tilesInOrder.indexOf(tileEl);
  if (targetIdx === -1) return;

  let anchorIdx = -1;
  if (selectionAnchorId != null) {
    anchorIdx = tilesInOrder.findIndex(
      (el) => Number(el.dataset.id) === selectionAnchorId
    );
  }
  if (anchorIdx === -1) {
    // No anchor → just select this single tile and remember it.
    clearSelection();
    Sortable.utils.select(tileEl);
    selectionAnchorId = Number(tileEl.dataset.id);
    updateSelectionUI();
    return;
  }
  const lo = Math.min(anchorIdx, targetIdx);
  const hi = Math.max(anchorIdx, targetIdx);
  clearSelection();
  for (let i = lo; i <= hi; i++) {
    Sortable.utils.select(tilesInOrder[i]);
  }
  updateSelectionUI();
}

function clearSelection() {
  for (const el of els.grid.querySelectorAll('.tile.tile-selected')) {
    Sortable.utils.deselect(el);
  }
  updateSelectionUI();
}

function getSelectedIds() {
  return Array.from(els.grid.querySelectorAll('.tile.tile-selected')).map(
    (el) => Number(el.dataset.id)
  );
}

function updateSelectionUI() {
  const n = els.grid.querySelectorAll('.tile.tile-selected').length;
  els.btnDeleteSelected.disabled = n === 0;
  els.btnDeleteSelected.textContent = n > 0 ? `刪除選取 (${n})` : '刪除選取';
}

els.btnAdd.addEventListener('click', () => els.fileInput.click());
els.fileInput.addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  els.fileInput.value = '';
  if (files.length) await addFiles(files);
});

els.btnClear.addEventListener('click', () => {
  for (const t of tiles) {
    if (t.thumbUrl?.startsWith('blob:')) URL.revokeObjectURL(t.thumbUrl);
  }
  tiles.length = 0;
  els.grid.innerHTML = '';
  selectionAnchorId = null;
  updateSelectionUI();
  updateUI();
});

els.btnExport.addEventListener('click', exportPdf);

els.btnAddDivider.addEventListener('click', async () => {
  const title = await promptDividerTitle('新增分隔頁', '');
  if (title === null) return;
  addDivider(title);
});

els.btnDeleteSelected.addEventListener('click', () => {
  removeTiles(getSelectedIds());
});

document.addEventListener('keydown', (e) => {
  // Ignore shortcuts while typing in any input/modal.
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  if (!els.pwdModal.classList.contains('hidden')) return;
  if (!els.divModal.classList.contains('hidden')) return;

  if ((e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey && !e.metaKey) {
    const ids = getSelectedIds();
    if (ids.length) {
      e.preventDefault();
      removeTiles(ids);
    }
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    if (tiles.length) {
      e.preventDefault();
      for (const el of els.grid.children) Sortable.utils.select(el);
      updateSelectionUI();
    }
  } else if (e.key === 'Escape') {
    clearSelection();
    selectionAnchorId = null;
  }
});

['dragenter', 'dragover'].forEach((ev) => {
  els.dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    e.stopPropagation();
    els.dropZone.classList.add('dragover');
  });
});
['dragleave', 'drop'].forEach((ev) => {
  els.dropZone.addEventListener(ev, (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (ev === 'dragleave' && e.target !== els.dropZone) return;
    els.dropZone.classList.remove('dragover');
  });
});
els.dropZone.addEventListener('drop', async (e) => {
  const files = Array.from(e.dataTransfer?.files || []);
  if (files.length) await addFiles(files);
});

async function addFiles(files) {
  showOverlay(`載入 ${files.length} 個檔案…`);
  let added = 0;
  try {
    for (const file of files) {
      const type = (file.type || '').toLowerCase();
      const lowerName = file.name.toLowerCase();
      if (type.startsWith('image/') ||
          /\.(jpe?g|png|gif|bmp|webp)$/i.test(lowerName)) {
        await addImageFile(file);
        added++;
      } else if (type === 'application/pdf' || lowerName.endsWith('.pdf')) {
        await addPdfFile(file);
        added++;
      } else {
        console.warn('Unsupported file:', file.name, type);
      }
    }
    setStatus(`已加入 ${added} 個檔案，共 ${tiles.length} 頁`);
  } catch (err) {
    console.error(err);
    alert('加入檔案時發生錯誤：' + err.message);
  } finally {
    hideOverlay();
    updateUI();
  }
}

function promptDividerTitle(modalTitle, initial) {
  return new Promise((resolve) => {
    els.divModalTitle.textContent = modalTitle;
    els.divInput.value = initial || '';
    els.divModal.classList.remove('hidden');
    setTimeout(() => {
      els.divInput.focus();
      els.divInput.select();
    }, 0);

    const cleanup = () => {
      els.divModal.classList.add('hidden');
      els.divForm.removeEventListener('submit', onSubmit);
      els.divCancel.removeEventListener('click', onCancel);
      document.removeEventListener('keydown', onKey);
    };
    const onSubmit = (e) => {
      e.preventDefault();
      const v = els.divInput.value.trim();
      cleanup();
      resolve(v);
    };
    const onCancel = () => {
      cleanup();
      resolve(null);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    els.divForm.addEventListener('submit', onSubmit);
    els.divCancel.addEventListener('click', onCancel);
    document.addEventListener('keydown', onKey);
  });
}

function addDivider(title) {
  const tile = {
    id: nextId++,
    kind: 'divider',
    title: title || ''
  };
  tiles.push(tile);
  renderTile(tile);
  updateUI();
  setStatus(`已新增分隔頁，共 ${tiles.length} 頁`);
}

async function addImageFile(file) {
  const thumbUrl = URL.createObjectURL(file);
  const tile = {
    id: nextId++,
    kind: 'image',
    file,
    name: file.name,
    thumbUrl
  };
  tiles.push(tile);
  renderTile(tile);
}

// sourceId -> { bytes: ArrayBuffer, password: string|null, encrypted: boolean }
const pdfSourceCache = new Map();

async function loadPdfWithPassword(file) {
  // Returns { pdfDoc, password|null } on success; null if user cancelled.
  const arrayBuffer = await file.arrayBuffer();
  let password = null;
  let showError = false;

  while (true) {
    try {
      const copy = arrayBuffer.slice(0);
      const opts = { data: copy };
      if (password !== null) opts.password = password;
      const pdfDoc = await pdfjsLib.getDocument(opts).promise;
      return { pdfDoc, password, arrayBuffer };
    } catch (err) {
      const isPwdErr = err && err.name === 'PasswordException';
      if (!isPwdErr) throw err;
      // Code 1 = NEED_PASSWORD (no password given), 2 = INCORRECT_PASSWORD.
      if (err.code === 2) showError = true;
      hideOverlay();
      const entered = await promptPassword(file.name, showError);
      showOverlay(`載入 ${file.name}…`);
      if (entered === null) return null;
      password = entered;
      showError = false;
    }
  }
}

function promptPassword(fileName, isRetry) {
  return new Promise((resolve) => {
    els.pwdFile.textContent = `檔案：${fileName}`;
    els.pwdInput.value = '';
    els.pwdInput.type = 'password';
    els.pwdShow.checked = false;
    els.pwdError.classList.toggle('hidden', !isRetry);
    els.pwdModal.classList.remove('hidden');
    setTimeout(() => els.pwdInput.focus(), 0);

    const cleanup = () => {
      els.pwdModal.classList.add('hidden');
      els.pwdForm.removeEventListener('submit', onSubmit);
      els.pwdCancel.removeEventListener('click', onCancel);
      document.removeEventListener('keydown', onKey);
    };
    const onSubmit = (e) => {
      e.preventDefault();
      const v = els.pwdInput.value;
      cleanup();
      resolve(v);
    };
    const onCancel = () => {
      cleanup();
      resolve(null);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    els.pwdForm.addEventListener('submit', onSubmit);
    els.pwdCancel.addEventListener('click', onCancel);
    document.addEventListener('keydown', onKey);
  });
}

async function addPdfFile(file) {
  const loaded = await loadPdfWithPassword(file);
  if (!loaded) {
    setStatus(`已略過：${file.name}（未解鎖）`);
    return;
  }
  const { pdfDoc, password, arrayBuffer } = loaded;
  const sourceId = `pdf_${nextId}_${file.name}`;
  pdfSourceCache.set(sourceId, {
    bytes: arrayBuffer,
    password,
    encrypted: password !== null
  });

  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const scale = THUMB_WIDTH / viewport.width;
    const scaled = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = scaled.width;
    canvas.height = scaled.height;
    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport: scaled }).promise;
    const thumbUrl = canvas.toDataURL('image/png');

    const tile = {
      id: nextId++,
      kind: 'pdfPage',
      sourceId,
      sourceName: file.name,
      pageIndex: i - 1,
      thumbUrl
    };
    tiles.push(tile);
    renderTile(tile);
  }
  pdfDoc.destroy();
}

function renderTile(tile) {
  const el = document.createElement('div');
  el.className = 'tile' + (tile.kind === 'divider' ? ' divider' : '');
  el.dataset.id = String(tile.id);

  const thumb = document.createElement('div');
  thumb.className = 'tile-thumb';
  if (tile.kind === 'divider') {
    if (tile.title) {
      thumb.textContent = tile.title;
    } else {
      thumb.classList.add('empty');
      thumb.textContent = '（空白分隔頁）';
    }
  } else {
    const img = document.createElement('img');
    img.src = tile.thumbUrl;
    img.alt = '';
    img.draggable = false;
    thumb.appendChild(img);
  }

  const meta = document.createElement('div');
  meta.className = 'tile-meta';
  const idx = document.createElement('span');
  idx.className = 'tile-index';
  meta.appendChild(idx);

  const name = document.createElement('span');
  name.className = 'tile-name';
  if (tile.kind === 'image') {
    name.textContent = tile.name;
  } else if (tile.kind === 'pdfPage') {
    name.textContent = `${tile.sourceName} (p.${tile.pageIndex + 1})`;
  } else {
    name.textContent = tile.title || '（空白）';
  }
  meta.appendChild(name);

  const kind = document.createElement('span');
  let kindClass = 'img';
  let kindText = 'IMG';
  if (tile.kind === 'pdfPage') { kindClass = 'pdf'; kindText = 'PDF'; }
  else if (tile.kind === 'divider') { kindClass = 'div'; kindText = '分隔'; }
  kind.className = 'tile-kind ' + kindClass;
  kind.textContent = kindText;
  meta.appendChild(kind);

  const remove = document.createElement('button');
  remove.className = 'tile-remove';
  remove.textContent = '×';
  remove.title = '移除';
  remove.addEventListener('click', (e) => {
    e.stopPropagation();
    removeTile(tile.id);
  });

  if (tile.kind === 'divider') {
    el.title = '雙擊編輯標題';
    el.addEventListener('dblclick', async (e) => {
      e.stopPropagation();
      const newTitle = await promptDividerTitle('編輯分隔頁', tile.title);
      if (newTitle === null) return;
      tile.title = newTitle;
      // Refresh just this tile's thumb + name in place.
      thumb.classList.remove('empty');
      thumb.textContent = '';
      if (newTitle) {
        thumb.textContent = newTitle;
      } else {
        thumb.classList.add('empty');
        thumb.textContent = '（空白分隔頁）';
      }
      name.textContent = newTitle || '（空白）';
    });
  }

  el.appendChild(thumb);
  el.appendChild(meta);
  el.appendChild(remove);
  els.grid.appendChild(el);

  refreshIndices();
}

function removeTile(id) {
  removeTiles([id]);
}

function removeTiles(ids) {
  if (!ids || !ids.length) return;
  const idSet = new Set(ids);
  for (let i = tiles.length - 1; i >= 0; i--) {
    if (!idSet.has(tiles[i].id)) continue;
    const tile = tiles[i];
    if (tile.thumbUrl?.startsWith('blob:')) URL.revokeObjectURL(tile.thumbUrl);
    tiles.splice(i, 1);
  }
  for (const id of ids) {
    const el = els.grid.querySelector(`.tile[data-id="${id}"]`);
    if (el) el.remove();
    if (selectionAnchorId === id) selectionAnchorId = null;
  }
  refreshIndices();
  updateSelectionUI();
  updateUI();
}

function refreshIndices() {
  Array.from(els.grid.children).forEach((el, i) => {
    const badge = el.querySelector('.tile-index');
    if (badge) badge.textContent = String(i + 1);
  });
}

function updateUI() {
  const has = tiles.length > 0;
  els.emptyHint.classList.toggle('hidden', has);
  els.btnExport.disabled = !has;
  if (!has) setStatus('');
}

function setStatus(msg) {
  els.status.textContent = msg || '';
}

function showOverlay(msg) {
  els.overlayMsg.textContent = msg || '處理中…';
  els.overlay.classList.remove('hidden');
}

function hideOverlay() {
  els.overlay.classList.add('hidden');
}

async function compressImageToJpeg(file, quality = 0.85) {
  // Decode the image, draw to canvas, re-encode as JPEG.
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    // White background so transparent PNGs become opaque (no JPEG black).
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
        'image/jpeg',
        quality
      )
    );
    const buf = await blob.arrayBuffer();
    return { bytes: new Uint8Array(buf), width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function fitInto(srcW, srcH, dstW, dstH) {
  const scale = Math.min(dstW / srcW, dstH / srcH);
  const w = srcW * scale;
  const h = srcH * scale;
  return { w, h, x: (dstW - w) / 2, y: (dstH - h) / 2 };
}

async function renderDividerToPng(title) {
  // A4 portrait at 200 DPI.
  const W = 1654;
  const H = 2339;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);

  const text = title || '';
  if (text) {
    const fontFamily = '"Microsoft JhengHei", "PingFang TC", "Noto Sans CJK TC", system-ui, sans-serif';
    // Auto-shrink: start at 200px, reduce until text fits within 80% of page width.
    const maxWidth = W * 0.8;
    let fontSize = 200;
    ctx.fillStyle = '#222';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    while (fontSize > 40) {
      ctx.font = `600 ${fontSize}px ${fontFamily}`;
      if (ctx.measureText(text).width <= maxWidth) break;
      fontSize -= 10;
    }
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.fillText(text, W / 2, H / 2);

    // Subtle horizontal rule above and below the title.
    const ruleY1 = H / 2 - fontSize * 0.9;
    const ruleY2 = H / 2 + fontSize * 0.9;
    ctx.strokeStyle = '#ccc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W * 0.2, ruleY1); ctx.lineTo(W * 0.8, ruleY1);
    ctx.moveTo(W * 0.2, ruleY2); ctx.lineTo(W * 0.8, ruleY2);
    ctx.stroke();
  }

  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
      'image/png'
    )
  );
  const buf = await blob.arrayBuffer();
  return { bytes: new Uint8Array(buf), width: W, height: H };
}

async function renderPdfPageToJpeg(pdfjsDoc, pageIndex, targetWidthPx = 1654) {
  // 1654px ≈ 200 DPI on A4 (8.27in × 200). Good print quality.
  const page = await pdfjsDoc.getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1 });
  const scale = targetWidthPx / base.width;
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = vp.width;
  canvas.height = vp.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
      'image/jpeg',
      0.85
    )
  );
  const buf = await blob.arrayBuffer();
  return { bytes: new Uint8Array(buf), width: canvas.width, height: canvas.height };
}

async function exportPdf() {
  if (!tiles.length) return;
  showOverlay('產生 PDF…');
  // Collect pdfjs docs we open during export so we can destroy them in finally.
  const openedPdfjsDocs = [];
  try {
    const out = await PDFDocument.create();

    // Group pdfPage tiles by source.
    const sourcesUsed = new Map();
    // sourceId -> {
    //   encrypted: boolean,
    //   pageIndices: number[],
    //   embeddedByOrigIdx: Map<number, EmbeddedPage|EmbeddedJpg>,
    //   isJpgByOrigIdx: Map<number, boolean>
    // }
    for (const t of tiles) {
      if (t.kind !== 'pdfPage') continue;
      let s = sourcesUsed.get(t.sourceId);
      if (!s) {
        const cached = pdfSourceCache.get(t.sourceId);
        s = {
          encrypted: cached.encrypted,
          pageIndices: [],
          embeddedByOrigIdx: new Map(),
          isJpgByOrigIdx: new Map()
        };
        sourcesUsed.set(t.sourceId, s);
      }
      if (!s.pageIndices.includes(t.pageIndex)) s.pageIndices.push(t.pageIndex);
    }

    // Pre-embed: vector copy for unencrypted, raster via pdfjs for encrypted.
    for (const [sourceId, info] of sourcesUsed) {
      const cached = pdfSourceCache.get(sourceId);
      if (!info.encrypted) {
        const embedded = await out.embedPdf(cached.bytes, info.pageIndices);
        info.pageIndices.forEach((origIdx, i) => {
          info.embeddedByOrigIdx.set(origIdx, embedded[i]);
          info.isJpgByOrigIdx.set(origIdx, false);
        });
      } else {
        const copy = cached.bytes.slice(0);
        const pdfjsDoc = await pdfjsLib.getDocument({
          data: copy,
          password: cached.password
        }).promise;
        openedPdfjsDocs.push(pdfjsDoc);
        for (const origIdx of info.pageIndices) {
          const { bytes, width, height } = await renderPdfPageToJpeg(pdfjsDoc, origIdx);
          const jpg = await out.embedJpg(bytes);
          info.embeddedByOrigIdx.set(origIdx, { jpg, width, height });
          info.isJpgByOrigIdx.set(origIdx, true);
        }
      }
    }

    let n = 0;
    for (const tile of tiles) {
      n++;
      els.overlayMsg.textContent = `產生 PDF…（${n} / ${tiles.length}）`;
      const page = out.addPage([A4_W, A4_H]);

      if (tile.kind === 'image') {
        const { bytes } = await compressImageToJpeg(tile.file, 0.85);
        const jpg = await out.embedJpg(bytes);
        const fit = fitInto(jpg.width, jpg.height, A4_W, A4_H);
        page.drawImage(jpg, { x: fit.x, y: fit.y, width: fit.w, height: fit.h });
      } else if (tile.kind === 'divider') {
        const { bytes, width, height } = await renderDividerToPng(tile.title);
        const png = await out.embedPng(bytes);
        const fit = fitInto(width, height, A4_W, A4_H);
        page.drawImage(png, { x: fit.x, y: fit.y, width: fit.w, height: fit.h });
      } else {
        const info = sourcesUsed.get(tile.sourceId);
        const entry = info.embeddedByOrigIdx.get(tile.pageIndex);
        if (info.isJpgByOrigIdx.get(tile.pageIndex)) {
          const fit = fitInto(entry.width, entry.height, A4_W, A4_H);
          page.drawImage(entry.jpg, { x: fit.x, y: fit.y, width: fit.w, height: fit.h });
        } else {
          const ep = entry;
          const fit = fitInto(ep.width, ep.height, A4_W, A4_H);
          page.drawPage(ep, {
            x: fit.x,
            y: fit.y,
            xScale: fit.w / ep.width,
            yScale: fit.h / ep.height
          });
        }
      }
    }

    const pdfBytes = await out.save();
    const result = await window.api.savePdf(pdfBytes, 'merged.pdf');
    if (result.canceled) {
      setStatus('已取消儲存');
    } else if (result.ok) {
      setStatus(`已儲存：${result.filePath}`);
    } else {
      setStatus('儲存失敗');
    }
  } catch (err) {
    console.error(err);
    alert('產生 PDF 失敗：' + err.message);
  } finally {
    for (const d of openedPdfjsDocs) {
      try { d.destroy(); } catch {}
    }
    hideOverlay();
  }
}

updateUI();
