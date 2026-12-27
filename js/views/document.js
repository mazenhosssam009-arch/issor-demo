import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { fileSize, plural, READ_METHOD, REVIEW, SEGMENT_STATUS, valueText, when } from '../core/labels.js';
import { setQuery } from '../core/router.js';
import { button, busy, documentBadge, linkButton, notice, reviewBadge } from '../ui/components.js';
import { pageSheet, textSheet } from '../ui/page-view.js';

export async function documentView({ project, params, query }) {
  const [document, segmentList, marks] = await Promise.all([api.document(params.doc), api.segments(params.doc), api.marks(params.doc)]);
  const segments = segmentList.items;
  const hasPages = document.file_kind === 'pdf' || document.file_kind === 'image';
  let index = Math.max(0, segments.findIndex((s) => String(s.order_index) === query.at));
  let mode = hasPages ? 'page' : 'text';

  const list = el('div', { class: 'page-list', role: 'listbox', 'aria-label': 'Pages and sections' });
  const main = el('div', { class: 'reader-main' });
  const side = el('div', { class: 'reader-side' });
  const requirementHref = (id) => `#/projects/${project.id}/requirements?req=${id}`;

  function draw() {
    const segment = segments[index];
    setQuery({ at: segment.order_index });
    const here = marks.filter((m) => m.segment_id === segment.id);
    fill(list, segments.map((s, i) => {
      const count = marks.filter((m) => m.segment_id === s.id).length;
      return el('button', { type: 'button', class: `page-item${s.status === 'ok' ? '' : ' unread'}`, role: 'option', 'aria-selected': String(i === index), onclick: () => { index = i; draw(); } },
        el('span', { text: s.location_label || `Page ${s.page_number}` }),
        s.status === 'ok' ? el('small', { class: 'num', text: count || '' }) : el('small', { text: 'not read' }));
    }));
    const problem = segment.status !== 'ok' && notice(segment.error_message || SEGMENT_STATUS[segment.status], 'review');
    fill(main, problem, mode === 'page'
      ? pageSheet({
        documentId: document.id, page: segment.page_number, alt: `${document.original_filename}, ${segment.location_label}`,
        marks: here.map((m) => ({ boxes: m.boxes, title: `${m.code}: ${m.parameter || REVIEW[m.review_status].label}`, onclick: () => { window.location.hash = requirementHref(m.requirement_id); } })),
      })
      : segment.text ? el('div', { class: 'sheet on-paper' }, textSheet(segment.text, here.map((m) => m.quote))) : el('p', { class: 'muted', text: 'No text was read here.' }));
    fill(side,
      el('h2', { text: here.length ? `${plural(here.length, 'requirement')} here` : 'Nothing marked here' }),
      el('ul', { class: 'mark-list' }, here.map((m) => el('li', {}, el('a', { href: requirementHref(m.requirement_id) },
        el('span', {}, m.parameter || 'In words'), valueText(m) ? el('b', { class: 'big', text: valueText(m) }) : el('span', { class: 'muted', text: m.quote }), m.review_status !== 'pending' && reviewBadge(m.review_status))))));
  }

  const toggle = hasPages && button('Show text as read', {
    kind: 'ghost', small: true,
    onclick: () => { mode = mode === 'page' ? 'text' : 'page'; toggle.textContent = mode === 'page' ? 'Show text as read' : 'Show the page'; draw(); },
  });
  const read = segments.filter((s) => s.status === 'ok');
  const methods = [...new Set(read.map((s) => READ_METHOD[s.extraction_method] || 'Digital text'))].join(' and ').toLowerCase();
  const facts = [`${read.length} of ${plural(segments.length, 'page or section', 'pages or sections')} read, ${methods || 'none'}`, `version ${document.version_number}`, fileSize(document.size_bytes),
    `uploaded ${when(document.uploaded_at)}`, document.encrypted && 'encrypted on disk'].filter(Boolean).join(' · ');
  const node = el('div', { class: 'work reader' },
    el('header', { class: 'reader-head' },
      el('div', {}, el('h1', { text: document.original_filename.replace(/\.[a-z0-9]{2,5}$/i, '') }),
        el('p', { class: 'muted', text: segments.length ? facts : 'Not read yet' })),
      el('div', { class: 'row' }, document.status !== 'ready' && documentBadge(document.status), segments.length > 0 && toggle,
        button('Download original', { icon: 'download', onclick: (e) => busy(e.currentTarget, () => api.downloadDocument(document.id, document.original_filename)) }),
        marks.length > 0 && linkButton('Review these requirements', `#/projects/${project.id}/requirements?doc=${document.id}`, { kind: 'primary' }))),
    segments.length ? [list, main, side]
      : el('div', { class: 'reader-main' }, notice(document.status === 'failed' ? `Reading failed: ${document.status_message}` : 'This document has not been read yet. Come back in a moment.', 'review')));
  if (segments.length) draw();
  node.dataset.title = document.original_filename;
  return node;
}
