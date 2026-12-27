// Pages of the customer's own documents with the quoted text marked on them. The marks are separate
// elements positioned from coordinates the server measured, so the page itself is never altered.

import { api } from '../core/api.js';
import { el, fill, highlighted } from '../core/dom.js';
import { failure, loading } from './components.js';

const percent = (n) => `${(n * 100).toFixed(3)}%`;

function markNode([x0, y0, x1, y1], { active, title, onclick } = {}) {
  const pad = 0.003;
  return el(onclick ? 'button' : 'span', {
    class: `mark${active ? ' active' : ''}`, title, 'aria-label': onclick && title, type: onclick && 'button', onclick,
    style: { left: percent(x0 - pad), top: percent(y0 - pad), width: percent(x1 - x0 + pad * 2), height: percent(y1 - y0 + pad * 2) },
  });
}

async function loadInto(frame, documentId, page, alt, src) {
  const image = el('img', { alt, src: src || await api.pageImage(documentId, page) });
  await image.decode();
  fill(frame, image);
  return image;
}

/**
 * Text of a Word section or a spreadsheet, as it was read, with quotes marked. Spreadsheet rows are
 * set as rows again, because "Row 6: Q10 | Outgoing feeder | 250 A" is hard to compare by eye.
 */
export function textSheet(text, quotes, { lines: most } = {}) {
  const lines = text.split('\n').filter((line) => line.trim()).slice(0, most);
  const hitBy = (line) => quotes.find((quote) => quote && (quote.includes(line) || line.includes(quote)));
  const isRow = (line) => /^Row \d+: .* \| /.test(line);
  const blocks = [];
  for (const line of lines) {
    const hit = hitBy(line);
    if (isRow(line)) {
      const [, number, cells] = /^Row (\d+): (.*)$/.exec(line);
      const row = el('tr', { class: hit ? 'hit' : '' }, el('th', { scope: 'row', text: number }), cells.split(' | ').map((cell) => el('td', { text: cell })));
      const last = blocks.at(-1);
      if (last?.rows) last.rows.push(row); else blocks.push({ rows: [row] });
    } else {
      const { nodes, found } = hit ? highlighted(line, hit) : {};
      blocks.push(el('p', {}, !hit ? line : found ? nodes : el('mark', { class: 'hit', text: line })));
    }
  }
  return el('div', { class: 'read-text' }, blocks.map((b) => (b.rows ? el('table', { class: 'grid-text' }, el('tbody', {}, b.rows)) : b)));
}

/** A whole page. `marks` is a list of { boxes, active, title, onclick }. */
export function pageSheet({ documentId, page, alt, marks = [] }) {
  const frame = el('div', { class: 'sheet' }, loading('Drawing the page'));
  const show = () => loadInto(frame, documentId, page, alt).then(() => {
    for (const mark of marks) for (const box of mark.boxes) frame.append(markNode(box, mark));
    frame.querySelector('.mark.active')?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }).catch((error) => fill(frame, failure(error, show)));
  show();
  return frame;
}

/** A page that needs no sign-in, with its marks: the product page shows the sample tender this way. */
export function pageMarks({ src, boxes, alt }) {
  const frame = el('div', { class: 'sheet' }, el('img', { alt, src, loading: 'lazy' }));
  boxes.forEach((box, i) => { const mark = markNode(box); mark.style.setProperty('--n', i); frame.append(mark); });
  return frame;
}

/** A small first page with its requirements marked. Word and Excel files have no pages, so their text is shown. */
export function pagePreview(frame, document, marks) {
  const observer = new IntersectionObserver(async (entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    try {
      if (document.status === 'failed' && !marks.length) throw new Error('Nothing was read');
      if (document.file_kind === 'pdf' || document.file_kind === 'image') {
        // The page with the most found on it says more about a document than its cover.
        const pages = Map.groupBy(marks.filter((m) => m.page), (m) => m.page);
        const page = [...pages].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])[0]?.[0] || 1;
        // The frame crops the foot of the page, so marks are placed on the whole sheet inside it.
        const sheet = el('div', { class: 'sheet' });
        await loadInto(sheet, document.id, page, '');
        (pages.get(page) || []).flatMap((m) => m.boxes).forEach((box, i) => {
          const mark = markNode(box);
          mark.style.animationDelay = `${Math.min(i * 45, 900)}ms`;
          sheet.append(mark);
        });
        fill(frame, sheet);
      } else {
        const { items } = await api.segments(document.id);
        fill(frame, textSheet(items.map((s) => s.text || '').join('\n'), marks.map((m) => m.quote), { lines: 46 }));
      }
    } catch { fill(frame, el('p', { class: 'doc-unread', text: 'No preview' })); }
  }, { rootMargin: '300px' });
  observer.observe(frame);
}

/** The part of a page around a quote, magnified as far as the whole quote still fits. */
export function pageCrop({ documentId, page, src, boxes, alt, zoom = 1.7, height, onready }) {
  const sheet = el('div', { class: 'sheet', style: { width: percent(zoom) } });
  const frame = el('div', { class: 'crop', 'data-frame': true, style: height ? { height: `${height}px` } : {} }, sheet);
  const place = () => {
    if (!sheet.isConnected || !boxes.length) return;
    const [left, top] = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1]))];
    const [right, bottom] = [Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
    const fit = Math.max(1.02, Math.min(zoom, (frame.clientWidth - 28) / ((right - left) * frame.clientWidth)));
    sheet.style.width = percent(fit);
    const wide = (right - left) * sheet.offsetWidth > frame.clientWidth - 24;
    const x = wide ? left * sheet.offsetWidth - 12 : ((left + right) / 2) * sheet.offsetWidth - frame.clientWidth / 2;
    const y = ((top + bottom) / 2) * sheet.offsetHeight - frame.clientHeight / 2;
    const clamp = (value, max) => Math.max(0, Math.min(value, Math.max(0, max)));
    sheet.style.transform = `translate(${-clamp(x, sheet.offsetWidth - frame.clientWidth)}px, ${-clamp(y, sheet.offsetHeight - frame.clientHeight)}px)`;
  };
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    observer.disconnect();
    loadInto(sheet, documentId, page, alt, src).then(() => {
      for (const box of boxes) sheet.append(markNode(box, { active: true }));
      place();
      new ResizeObserver(place).observe(frame);
      onready?.();
    }).catch((error) => fill(frame, el('p', { class: 'muted small', text: error.message })));
  }, { rootMargin: '200px' });
  observer.observe(frame);
  return frame;
}
