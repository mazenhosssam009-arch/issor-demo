// Tenders under review, one wide plate each, the ones that need an engineer first.

import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { ago, day, plural } from '../core/labels.js';
import { nextStep } from '../core/project-data.js';
import { go } from '../core/router.js';
import { can, setWorkspaces, state } from '../core/state.js';
import { partStates } from '../cabinet/parts.js';
import { activityList } from '../ui/activity-list.js';
import { createBench } from '../ui/bench.js';
import { button, busy, choice, empty, field, formDialog, icon, linkButton, pageHead } from '../ui/components.js';
import { projectDialog } from '../ui/project-form.js';

const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
const RANK = { conflict: 0, review: 1, info: 2, verified: 4 };

/** Before there is any work to show: the empty switchboard, and the one thing to do. */
function start(signal, { title, text, actions, foot }) {
  const bench = createBench({ states: partStates([], []), view: 'whole', signal, parallax: 1 });
  return el('div', { class: 'work work-overview work-start' }, bench.host,
    el('div', { class: 'brief' }, el('h1', { text: title }), el('div', { class: 'next-step' }, el('p', { text }), el('div', { class: 'row' }, actions)), foot && el('div', { class: 'brief-foot' }, foot)),
    bench.free);
}

const createWorkspace = (reload) => formDialog('Create workspace', field('Workspace name', 'name', { required: true, maxlength: 160, placeholder: 'For example, LV panel quotations' }), {
  submitLabel: 'Create workspace',
  submit: async ({ name }) => {
    await api.createWorkspace(name.trim());
    setWorkspaces(await api.workspaces());
    reload();
  },
});

function plate(project, step) {
  const { documents_by_status: docs, requirements_by_review_status: reqs, open_findings_by_kind: issues } = project.overview;
  const total = sum(reqs);
  const settled = (reqs.approved || 0) + (reqs.rejected || 0);
  const figure = (value, label, tone) => el('div', { class: tone ? `ink-${tone}` : '' }, el('b', { text: value }), el('span', { text: label }));
  const days = project.due_date ? Math.ceil((new Date(project.due_date) - new Date()) / 86_400_000) : null;
  return el('li', { class: 'plate' },
    el('div', { class: 'plate-name' }, el('h2', {}, el('a', { href: `#/projects/${project.id}`, text: project.name })),
      el('p', { class: 'muted', text: [project.customer_name, project.tender_reference, sum(docs) ? plural(sum(docs), 'document') : 'no documents yet', project.is_sample && 'sample data'].filter(Boolean).join(' · ') })),
    el('div', { class: 'plate-figures' },
      total > 0 && figure(`${settled}/${total}`, 'settled'),
      issues.conflict > 0 && figure(issues.conflict, issues.conflict === 1 ? 'contradiction' : 'contradictions', 'conflict'),
      days !== null && figure(days < 0 ? 'past' : days, days < 0 ? 'due date' : days === 1 ? 'day left' : 'days left', days < 7 ? 'review' : '')),
    el('div', { class: 'plate-next' }, el('p', { class: 'small', text: step.text }), linkButton(step.label, `#${step.href}`, { small: true, kind: step.tone === 'verified' ? 'secondary' : 'primary' })),
    el('div', { class: 'plate-metal', 'aria-hidden': 'true' }, el('span', { style: { transform: `scaleX(${total ? settled / total : 0})` } })),
    el('span', { class: 'sr-only', text: `Last change ${ago(project.updated_at)}, due ${project.due_date ? day(project.due_date) : 'not set'}` }));
}

function capabilities({ ai_provider_configured: ai, ai_model: model, ocr_engine: ocr, storage_encryption: encrypted }) {
  const row = (on, label, text) => el('li', { class: on ? 'on' : 'off' }, icon(on ? 'check' : 'close', 14), el('div', {}, el('b', { text: label }), el('p', { text })));
  return el('ul', { class: 'capabilities' },
    row(true, 'Engineering rules', 'Read ratings, standards and requirement wording. Always on.'),
    row(ai, 'AI extraction', ai ? `Documents are also read by ${model}. Quotes are checked against the source.` : 'Not connected. Set ANTHROPIC_API_KEY on the server to add it.'),
    row(Boolean(ocr), 'Text recognition for scans', ocr ? 'Runs on this server. Scanned values are marked for checking.' : 'Not installed. Scanned pages are reported as unread.'),
    row(encrypted, 'Encrypted file storage', encrypted ? 'Uploaded files are encrypted on disk.' : 'Off. Set STORAGE_ENCRYPTION_KEY before using customer files.'));
}

export async function home({ reload, signal }) {
  const { workspace } = state;
  if (!workspace) {
    return start(signal, {
      title: 'Set up your workspace', text: 'It holds your factory\'s tenders. Only people you add can open them.',
      actions: button('Create workspace', { icon: 'plus', kind: 'primary', onclick: () => createWorkspace(reload) }),
    });
  }
  const [projects, events] = await Promise.all([api.projects(workspace.id), api.activity(workspace.id, 6)]);
  const engineer = can('engineer');

  const create = engineer && button('New project', {
    icon: 'plus', kind: projects.length ? 'primary' : 'secondary',
    onclick: () => projectDialog('New project', null, 'Create project', async (data) => go(`/projects/${(await api.createProject(workspace.id, data)).id}/documents`)),
  });
  const sample = engineer && !projects.some((p) => p.is_sample) && button('Load the sample tender', {
    icon: 'document', kind: projects.length ? 'ghost' : 'primary', title: 'Six fictional documents, processed here by the same steps as your own',
    onclick: (event) => busy(event.currentTarget, async () => go(`/projects/${(await api.loadSampleProject(workspace.id)).id}/documents`)),
  });
  if (!projects.length) {
    return start(signal, {
      title: 'No tenders yet',
      text: engineer ? 'Load the sample to see ISSOR work: a fictional pumping-station switchboard with contradictions, gaps and a scanned addendum to find.' : 'An engineer or admin of this workspace creates the first project.',
      actions: [sample, create].filter(Boolean), foot: capabilities(state.status),
    });
  }

  const ordered = projects.map((project) => ({ project, step: nextStep(project) })).sort((a, b) => (RANK[a.step.tone] ?? 3) - (RANK[b.step.tone] ?? 3));
  const filter = { q: '', only: '' };
  const list = el('ul', { class: 'plates' });
  const draw = () => {
    const shown = ordered.filter(({ project: p, step }) => (!filter.only || step.tone !== 'verified')
      && `${p.name} ${p.customer_name || ''} ${p.tender_reference || ''}`.toLowerCase().includes(filter.q.toLowerCase()));
    fill(list, shown.map(({ project, step }) => plate(project, step)), !shown.length && el('li', {}, empty('Nothing matches', 'Change the search.', { icon: 'search' })));
  };
  const tools = projects.length > 5 && el('div', { class: 'row-between' },
    choice('Show', [['', 'All', ordered.length], ['work', 'Need an engineer', ordered.filter(({ step }) => step.tone !== 'verified').length]], '', (v) => { filter.only = v; draw(); }),
    el('div', { class: 'search' }, icon('search', 15), el('input', { type: 'search', class: 'input', 'aria-label': 'Search projects', placeholder: 'Search projects', oninput: (e) => { filter.q = e.target.value; draw(); } })));
  draw();
  return el('div', {},
    pageHead('Tenders under review', null, [sample, create].filter(Boolean)), tools, list,
    el('div', { class: 'below' },
      el('section', {}, el('h2', { text: 'Lately' }), activityList(events, { projects: new Map(projects.map((p) => [p.id, p.name])) }), el('p', {}, el('a', { href: '#/activity', text: 'All activity' }))),
      state.demo
        ? el('section', {}, el('h2', { text: 'About this demo' }), el('p', { text: 'The customer and all six documents are made up. ISSOR read them with its fixed rules, without an AI model, and this site shows what it answered. You can open everything, but not change it or upload your own files.' }))
        : el('section', {}, el('h2', { text: 'How documents are read here' }), capabilities(state.status))));
}
