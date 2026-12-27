// Shared interface components. Views compose these instead of styling their own.

import { el, fill, svg } from '../core/dom.js';
import { CLARIFICATION, DOCUMENT_STATUS, FINDING, REVIEW } from '../core/labels.js';

// ---------- icons: one stroke weight, one grid ----------

const PATHS = {
  projects: ['M3 6h7l2 2h9v11H3z'],
  members: ['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M2.5 20c.6-3.6 3-5.5 6.5-5.500s5.9 1.9 6.5 5.5', 'M16 4.500a3.5 3.5 0 0 1 0 6.5', 'M18 14.800c2 .8 3.2 2.6 3.5 5.2'],
  signout: ['M10 4H4v16h6', 'M15 8l4 4-4 4', 'M19 12H9'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  plus: ['M12 5v14', 'M5 12h14'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  check: ['M5 12.500l4.5 4.500L19 7'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M16 16l5 5'],
  upload: ['M12 16V4', 'M7 9l5-5 5 5', 'M4 20h16'],
  download: ['M12 4v12', 'M7 11l5 5 5-5', 'M4 20h16'],
  document: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M9 12h6', 'M9 16h6'],
  flag: ['M5 21V4', 'M5 4h12l-2.5 4L17 12H5'],
  question: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.5 9.500a2.5 2.5 0 1 1 3.5 2.300c-.7.3-1 .8-1 1.7', 'M12 16.800v.2'],
  alert: ['M12 4L2.5 20h19z', 'M12 10v4.5', 'M12 17.200v.2'],
  edit: ['M4 20l1-4L16 5l3 3L8 19z', 'M14 7l3 3'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
  refresh: ['M20 11a8 8 0 0 0-14.5-3.500L4 9', 'M4 4v5h5', 'M4 13a8 8 0 0 0 14.5 3.500L20 15', 'M20 20v-5h-5'],
  activity: ['M3 12h4l3-8 4 16 3-8h4'],
  back: ['M15 5l-7 7 7 7'],
  next: ['M9 5l7 7-7 7'],
  comment: ['M4 5h16v11H10l-5 4v-4H4z'],
  settings: ['M4 7h9', 'M17 7h3', 'M15 5v4', 'M4 17h3', 'M11 17h9', 'M9 15v4'],
  cube: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5', 'M12 12v9'],
  zoom: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M16 16l5 5', 'M11 8v6', 'M8 11h6'],
  copy: ['M8 8h12v12H8z', 'M4 16V4h12'],
  // The ISSOR symbol: a tender page with a circuit running through it. The tick is the switch that
  // closes the circuit, between two contacts. Also drawn in app/report_pdf.py and favicon.svg.
  mark: ['M4 10V2h12.5L20 5.5v1.2', 'M20 14.6V22H4v-4.4', 'M1 13.8h6.6l3.4 3.6 5.4-6.8H23',
    'M7.1 13.8a.5.5 0 1 0 1 0 .5.5 0 1 0-1 0', 'M15.9 10.6a.5.5 0 1 0 1 0 .5.5 0 1 0-1 0'],
};

export function icon(name, size = 16) {
  return svg('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': 1.7, 'stroke-linecap': 'square', 'aria-hidden': 'true', class: 'icon',
  }, PATHS[name].map((d) => svg('path', { d })));
}

// ---------- buttons and badges ----------

export function button(label, { icon: name, kind = 'secondary', small, onclick, disabled, title, type = 'button' } = {}) {
  return el('button', {
    type, onclick, disabled, title,
    class: `btn btn-${kind}${small ? ' btn-sm' : ''}`,
  }, name && icon(name, small ? 14 : 16), label);
}

/** An icon on its own, for actions repeated on every row. The label is its tooltip and accessible name. */
export const iconButton = (name, label, { onclick }) =>
  el('button', { type: 'button', class: 'btn btn-icon btn-ghost', title: label, 'aria-label': label, onclick }, icon(name));

export function linkButton(label, href, { icon: name, kind = 'secondary', small } = {}) {
  return el('a', { href, class: `btn btn-${kind}${small ? ' btn-sm' : ''}` }, name && icon(name, small ? 14 : 16), label);
}

export const badge = (label, tone = 'neutral', title) => el('span', { class: `badge tone-${tone}`, title }, label);
const fromTable = (table) => (code) => badge(table[code]?.label || code, table[code]?.tone);
export const reviewBadge = fromTable(REVIEW);
export const documentBadge = fromTable(DOCUMENT_STATUS);
export const findingBadge = fromTable(FINDING);
export const clarificationBadge = fromTable(CLARIFICATION);

/** Disable a control while its request runs, and report a failure as a toast. */
export async function busy(control, task) {
  control.disabled = true;
  try {
    return await task();
  } catch (error) {
    toast(error.message, 'error');
    return undefined;
  } finally {
    control.disabled = false;
  }
}

// ---------- structure ----------

export function pageHead(title, sub, actions = []) {
  return el('header', { class: 'page-head' },
    el('div', {}, el('h1', { text: title }), sub && el('p', { class: 'page-sub' }, sub)),
    actions.length ? el('div', { class: 'page-actions' }, actions) : null);
}

export function panel(title, body, { actions, flush, foot } = {}) {
  return el('section', { class: 'panel' },
    title && el('div', { class: 'panel-head' }, el('h2', { text: title }), actions && el('div', { class: 'row' }, actions)),
    el('div', { class: `panel-body${flush ? ' flush' : ''}` }, body),
    foot && el('div', { class: 'panel-foot' }, foot));
}

export function keyValues(pairs) {
  return el('dl', { class: 'kv' }, pairs.map(([term, value]) => [
    el('dt', { text: term }),
    el('dd', {}, value === null || value === undefined || value === '' ? el('span', { class: 'muted', text: 'Not provided' }) : value),
  ]));
}

export function table(headings, rows) {
  return el('div', { class: 'table-wrap' },
    el('table', { class: 'data' },
      el('thead', {}, el('tr', {}, headings.map((h) => el('th', { scope: 'col', text: h })))),
      el('tbody', {}, rows)));
}

/** Make a table row behave like a control for mouse and keyboard users. */
export function clickableRow(cells, open, props = {}) {
  return el('tr', {
    ...props,
    class: `clickable${props.class ? ` ${props.class}` : ''}`,
    tabindex: '0',
    onclick: (event) => { if (!event.target.closest('a, button')) open(); },
    onkeydown: (event) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); return; }
      const next = { ArrowDown: 'nextElementSibling', ArrowUp: 'previousElementSibling' }[event.key];
      if (next && event.currentTarget[next]) { event.preventDefault(); event.currentTarget[next].focus(); }
    },
  }, cells.map((cell) => (cell instanceof HTMLTableCellElement ? cell : el('td', {}, cell))));
}

/** Review progress as one bar. Counts are also written out, so colour is never the only cue. */
export function reviewBar(counts, { compact } = {}) {
  const entries = Object.keys(REVIEW).map((code) => [code, counts[code] || 0]).filter(([, n]) => n > 0);
  const total = entries.reduce((sum, [, n]) => sum + n, 0);
  if (!total) return el('p', { class: 'muted', text: compact ? 'Nothing extracted yet' : 'No requirements extracted yet.' });
  const settled = (counts.approved || 0) + (counts.rejected || 0);
  const bar = el('div', { class: 'bar', role: 'img', 'aria-label': entries.map(([code, n]) => `${REVIEW[code].label}: ${n}`).join(', ') },
    entries.map(([code, n]) => el('span', { class: `fill-${REVIEW[code].fill}`, title: `${REVIEW[code].label}: ${n}`, style: { flexGrow: n } })));
  if (compact) return el('div', { class: 'bar-compact' }, bar, el('span', { class: 'num small muted', text: `${settled} of ${total} settled` }));
  return el('div', {}, bar, el('ul', { class: 'legend' }, entries.map(([code, n]) =>
    el('li', {}, el('span', { class: `swatch fill-${REVIEW[code].fill}` }), `${REVIEW[code].label} `, el('b', { class: 'num', text: n })))));
}

// ---------- states ----------

export const loading = (text) => el('div', { class: 'loading', role: 'status' }, el('span', { class: 'spinner' }), text);

export function empty(title, body, { icon: name = 'document', action } = {}) {
  return el('div', { class: 'empty' }, icon(name, 26),
    el('p', { class: 'empty-title', text: title }), el('p', { class: 'empty-body', text: body }), action);
}

export function failure(error, retry) {
  return el('div', { class: 'empty', role: 'alert' }, icon('alert', 26),
    el('p', { class: 'empty-title', text: 'This could not be loaded' }),
    el('p', { class: 'empty-body', text: error.message }),
    retry && button('Try again', { icon: 'refresh', onclick: retry }));
}

export const notice = (body, tone = 'info') => el('div', { class: `notice tone-line-${tone}` }, icon('alert'), el('div', {}, body));

export function toast(message, tone = 'ok') {
  const node = el('div', { class: `toast toast-${tone}`, text: message });
  document.getElementById('toasts').append(node);
  setTimeout(() => node.remove(), tone === 'error' ? 8000 : 4500);
}

// ---------- dialogs (native <dialog>: focus is trapped and Escape closes) ----------

export function openDialog(title, content, { wide, onClose } = {}) {
  const opener = document.activeElement;
  const dialog = el('dialog', { class: `modal${wide ? ' wide' : ''}`, 'aria-label': title });
  const close = () => dialog.close();
  fill(dialog,
    el('div', { class: 'modal-head' }, el('h2', { text: title }),
      el('button', { type: 'button', class: 'btn btn-icon', 'aria-label': 'Close', onclick: close }, icon('close', 18))),
    typeof content === 'function' ? content(close) : content);
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    onClose?.();
  });
  document.body.append(dialog);
  dialog.showModal();
  dialog.querySelector('.modal-body input, .modal-body select, .modal-body textarea')?.focus();
  return dialog;
}

/**
 * Form in a dialog. `submit` receives the values and may throw; the message is shown in place
 * so nothing the user typed is lost.
 */
export function formDialog(title, fields, { submitLabel, submit, intro, kind = 'primary' }) {
  return openDialog(title, (close) => {
    const error = el('p', { class: 'field-error', role: 'alert' });
    const confirm = button(submitLabel, { kind, type: 'submit' });
    return el('form', {
      onsubmit: async (event) => {
        event.preventDefault();
        error.textContent = '';
        confirm.disabled = true;
        try {
          await submit(Object.fromEntries(new FormData(event.target)));
          close();
        } catch (failed) {
          error.textContent = failed.message;
        } finally {
          confirm.disabled = false;
        }
      },
    },
    el('div', { class: 'modal-body stack' }, intro && el('p', {}, intro), fields, error),
    el('div', { class: 'modal-foot' }, button('Cancel', { kind: 'ghost', onclick: close }), confirm));
  });
}

let fieldCount = 0;

export function field(label, name, { type = 'text', value = '', options, hint, required, rows, minlength, maxlength, autocomplete, placeholder } = {}) {
  fieldCount += 1;
  const id = `f${fieldCount}`;
  const shared = { id, name, required, minlength, maxlength, autocomplete, placeholder, value: value ?? '', 'aria-describedby': hint && `${id}h` };
  let control;
  if (options) control = el('select', { ...shared, class: 'select' }, options.map(([v, text]) => el('option', { value: v, text })));
  else if (rows) control = el('textarea', { ...shared, class: 'textarea', rows });
  else control = el('input', { ...shared, type, class: 'input' });
  return el('div', { class: 'field' },
    el('label', { class: 'label', for: id }, label, required ? '' : el('span', { class: 'hint', text: ' (optional)' })),
    control, hint && el('span', { class: 'hint', id: `${id}h`, text: hint }));
}

/** Ask before an action that removes or closes something. `run` may throw; the message is shown in place. */
export const confirmDialog = (title, text, { confirmLabel, run, kind = 'danger' }) =>
  formDialog(title, [], { submitLabel: confirmLabel, submit: run, intro: text, kind });

// ---------- segmented choice (radio group drawn as one control) ----------

export function choice(name, options, selected, onchange) {
  return el('div', { class: 'choice', role: 'radiogroup', 'aria-label': name },
    options.map(([value, label, count]) => el('label', {},
      el('input', { type: 'radio', name, value, checked: value === selected, onchange: () => onchange(value) }),
      el('span', {}, label, count === undefined ? null : el('b', { class: 'num', text: count })))));
}
