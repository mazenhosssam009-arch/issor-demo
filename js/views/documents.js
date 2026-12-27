// The tender package laid out on a light table: the real first pages, with the lines that became
// requirements already marked on them.

import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { FILE_KIND, fileSize, plural, when } from '../core/labels.js';
import { projectChanged, watchDocuments } from '../core/project-data.js';
import { can, state } from '../core/state.js';
import { busy, confirmDialog, documentBadge, icon, iconButton, linkButton, notice, pageHead, toast } from '../ui/components.js';
import { pagePreview } from '../ui/page-view.js';

const ACCEPT = '.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.tif,.tiff';
const STAGE = {
  reading: (p) => `Reading page ${Math.min(p.done + 1, p.total)} of ${p.total}`,
  extracting: (p) => `Extracting requirements, part ${Math.min(p.done + 1, p.total)} of ${p.total}`,
  saving: () => 'Checking and saving',
};
const active = (d) => d.status === 'queued' || d.status === 'processing';

/** How far the reading is, as the server reports it. */
function reading({ progress, status }) {
  if (status === 'queued') return el('p', { class: 'muted', text: 'Waiting its turn' });
  const share = progress?.total ? { reading: 0, extracting: 0.6, saving: 0.95 }[progress.stage] + (progress.done / progress.total) * { reading: 0.6, extracting: 0.35, saving: 0.05 }[progress.stage] : 0;
  return el('div', {}, el('p', { text: progress?.total ? STAGE[progress.stage](progress) : 'Starting' }),
    el('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Reading progress', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(share * 100) },
      el('span', { style: { transform: `scaleX(${share})` } })));
}

function uploader(project, onDone) {
  const input = el('input', { type: 'file', multiple: true, accept: ACCEPT, class: 'sr-only', id: 'upload', onchange: () => send([...input.files]) });
  const status = el('p', { class: 'muted small', text: `PDF, Word, Excel or images, up to ${state.status.max_upload_mb} MB each. A file with the same name becomes a new version.` });
  const errors = el('div', { role: 'alert' });
  const zone = el('div', {
    class: 'dropzone',
    ondragover: (e) => { e.preventDefault(); zone.classList.add('dragging'); },
    ondragleave: () => zone.classList.remove('dragging'),
    ondrop: (e) => { e.preventDefault(); zone.classList.remove('dragging'); send([...e.dataTransfer.files]); },
  }, input, el('label', { for: 'upload' }, icon('upload', 26), el('b', { text: 'Add documents' }), el('span', { text: 'Choose files, or drop them here' })), status, errors);

  async function send(files) {
    if (!files.length) return;
    fill(errors);
    zone.classList.add('sending');
    status.textContent = `Uploading ${plural(files.length, 'file')}…`;
    try {
      const added = await api.uploadDocuments(project.id, files);
      toast(`${plural(added.length, 'document')} uploaded`);
      onDone();
    } catch (error) {
      fill(errors, el('p', { class: 'field-error', text: error.message }));
      status.textContent = 'Fix the problem and choose the files again.';
    } finally {
      zone.classList.remove('sending');
      input.value = '';
    }
  }
  return zone;
}

export async function documents({ project, signal, reload }) {
  const engineer = can('engineer', project.workspace_id);
  const admin = can('admin', project.workspace_id);
  const base = `#/projects/${project.id}`;
  const grid = el('ul', { class: 'papers' });
  const older = el('div');
  const cards = new Map();

  function card(d) {
    const page = el('a', { class: 'doc-page on-paper', href: `${base}/documents/${d.id}`, 'aria-label': `Open ${d.original_filename}` });
    const facts = el('div', { class: 'doc-facts-small' });
    const node = el('li', { class: `doc${d.is_latest ? '' : ' is-old'}` }, page, facts);
    return { node, page, facts, count: el('div', { class: 'doc-count' }), status: null };
  }

  async function update(entry, d) {
    const reread = entry.status !== null && entry.status !== d.status;
    const first = entry.status === null;
    entry.status = d.status;
    entry.page.classList.toggle('reading-now', d.status === 'processing');
    const actions = el('div', { class: 'row' },
      engineer && !active(d) && d.is_latest && iconButton('refresh', `Read ${d.original_filename} again`, {
        onclick: (e) => busy(e.currentTarget, async () => { await api.reprocess(d.id); toast('Queued for reading'); reload(); }) }),
      admin && !active(d) && iconButton('trash', `Delete ${d.original_filename}`, {
        onclick: () => confirmDialog('Delete this document?', `"${d.original_filename}" version ${d.version_number} and the requirements taken from it will be deleted. This cannot be undone.`, {
          confirmLabel: 'Delete document', run: async () => { await api.deleteDocument(d.id); toast('Document deleted'); projectChanged(); reload(); },
        }) }));
    fill(entry.facts,
      el('a', { class: 'doc-name', href: `${base}/documents/${d.id}`, text: d.original_filename }),
      active(d) ? reading(d) : [entry.count, d.status !== 'ready' && el('div', {}, documentBadge(d.status), el('p', { class: 'small muted', text: d.status_message || '' }))],
      el('div', { class: 'doc-row' }, el('span', { class: 'small muted', title: `Uploaded ${when(d.uploaded_at)}`, text: [FILE_KIND[d.file_kind], fileSize(d.size_bytes), d.version_number > 1 && `version ${d.version_number}`].filter(Boolean).join(' · ') }), actions));
    if (!first && !reread) return;
    const marks = active(d) ? [] : await api.marks(d.id).catch(() => []);
    if (signal.aborted) return;
    fill(entry.count, marks.length ? el('a', { href: `${base}/requirements?doc=${d.id}` }, el('b', { text: marks.length }), marks.length === 1 ? ' requirement' : ' requirements') : el('span', { class: 'muted', text: d.is_latest ? 'No requirements found' : 'Replaced by a newer version' }));
    pagePreview(entry.page, d, marks);
  }

  function draw(items) {
    for (const [id, entry] of cards) if (!items.some((d) => d.id === id)) { entry.node.remove(); cards.delete(id); }
    for (const d of items) {
      if (!cards.has(d.id)) cards.set(d.id, card(d));
      update(cards.get(d.id), d);
    }
    const nodes = (list) => list.map((d) => cards.get(d.id).node);
    const old = items.filter((d) => !d.is_latest);
    fill(grid, nodes(items.filter((d) => d.is_latest)), engineer && el('li', { class: 'doc' }, adder));
    fill(older, old.length > 0 && el('details', { class: 'older' }, el('summary', { text: `${plural(old.length, 'replaced version')} kept for reference` }), el('ul', { class: 'papers' }, nodes(old))));
  }

  const adder = engineer && uploader(project, reload);
  const items = await api.documents(project.id);
  draw(items);
  watchDocuments(project.id, items, draw, signal);
  const read = items.filter((d) => d.is_latest && !active(d)).length;

  return el('div', { class: 'light-table' },
    pageHead('Documents', items.length ? 'Yellow marks the lines ISSOR turned into requirements.' : 'Add the whole tender package. Contradictions are found by comparing the documents with each other.',
      read > 0 && [linkButton('See what they contradict', `${base}/issues`, { kind: 'primary' })]),
    !state.status.ocr_engine && notice('Text recognition is not installed on this server. Scanned pages will be reported as unread.', 'review'),
    grid, older);
}
