// The tender at a glance: what it is, what to do next, and the switchboard with every component
// labelled by what the documents say about it.

import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { day, FINDING, FINDING_ORDER, plural } from '../core/labels.js';
import { allRequirements, nextStep, watchDocuments } from '../core/project-data.js';
import { go } from '../core/router.js';
import { can } from '../core/state.js';
import { DRAWN, PARTS, partStates, STATE } from '../cabinet/parts.js';
import { createBench } from '../ui/bench.js';
import { busy, button, confirmDialog, linkButton, toast } from '../ui/components.js';
import { projectDialog } from '../ui/project-form.js';

// From the top of the cabinet to the bottom, so the leader lines do not cross.
const TOP_DOWN = ['busbar', 'control', 'barriers', 'incomer', 'feeders', 'nameplate', 'supply', 'enclosure'];
const SHORT = { conflict: 'contradictions', missing: 'not stated', unclear: 'unclear', engineering_risk: 'risks', review: 'to check' };

function sampleNote(project, history, reload) {
  const simulated = history.some((e) => e.action === 'sample.review');
  const docs = project.overview.documents_by_status;
  return el('div', {}, el('p', {}, el('b', { text: 'Sample data. ' }), 'The customer, site and documents are fictional. The reading, the issues and the exports are real.',
    simulated && ' Some decisions were added by "Sample reviewer (simulated)", which is not a person.'),
  !simulated && !docs.queued && !docs.processing && can('engineer', project.workspace_id) && button('Add a few simulated decisions', {
    small: true, kind: 'ghost', onclick: (event) => busy(event.currentTarget, async () => {
      const { applied } = await api.addSampleReview(project.id);
      toast(`${applied} simulated decisions added`);
      reload();
    }),
  }));
}

function note({ total, settled, conflicts, missing }) {
  return [conflicts && plural(conflicts, 'contradiction'), missing && 'not stated in the tender', total && `${settled} of ${total} settled`].filter(Boolean).join(', ') || 'nothing found';
}

export async function overview({ project, signal, reload }) {
  const [requirements, findings, documents, history] = await Promise.all([
    allRequirements(project.id), api.findings(project.id), api.documents(project.id), api.history(project.id, 60),
  ]);
  const engineer = can('engineer', project.workspace_id);
  watchDocuments(project.id, documents, () => reload(), signal);

  const states = partStates(requirements, findings);
  const open = (id) => go(states[id].missing && !states[id].total ? `/projects/${project.id}/issues?kind=missing` : `/projects/${project.id}/requirements?part=${id}`);
  const callouts = new Map();
  const point = (id) => {
    for (const [key, node] of callouts) node.classList.toggle('hover', key === id);
    for (const wire of bench.wires.children) wire.classList.toggle('dim', Boolean(id) && wire.dataset.part !== id);
    bench.light(id);
  };
  const bench = createBench({ states, view: requirements.length ? 'open' : 'whole', signal, onselect: (id) => (states[id].total || states[id].missing) && open(id), onhover: point });
  for (const id of requirements.length ? TOP_DOWN.filter((p) => DRAWN.includes(p)) : []) {
    const info = states[id];
    callouts.set(id, el('div', { 'data-state': info.state, onmouseenter: () => point(id), onmouseleave: () => point(null) },
      el('button', { type: 'button', disabled: !info.total && !info.missing, onclick: () => open(id), onfocus: () => point(id), onblur: () => point(null) },
        el('b', { text: PARTS[id].label }), el('small', { text: note(info) }), el('span', { class: 'sr-only', text: STATE[info.state].label }))));
  }

  const step = nextStep(project);
  const counts = project.overview.open_findings_by_kind;
  const settled = requirements.filter((r) => ['approved', 'rejected'].includes(r.review_status)).length;
  const edit = engineer && button('Edit details', { small: true, kind: 'ghost', icon: 'edit', onclick: () => projectDialog('Edit project details', project, 'Save', async (data) => { await api.updateProject(project.id, data); reload(); }) });
  const remove = can('admin', project.workspace_id) && button('Delete project', {
    small: true, kind: 'ghost', icon: 'trash',
    onclick: () => confirmDialog('Delete this project?', `"${project.name}" will be deleted for everyone, with its documents, requirements, comments and questions. This cannot be undone.`, {
      confirmLabel: 'Delete project', run: async () => { await api.deleteProject(project.id); toast('Project deleted'); go('/'); },
    }),
  });

  const view = el('div', { class: 'work work-overview' }, bench.host,
    el('div', { class: 'brief' },
      el('div', {}, el('h1', { text: project.name }),
        el('p', { class: 'brief-meta', text: [project.customer_name, project.tender_reference, project.due_date && `quotation due ${day(project.due_date)}`].filter(Boolean).join(' · ') })),
      el('div', { class: 'next-step' }, el('p', { text: step.text }), linkButton(step.label, `#${step.href}`, { kind: 'primary' })),
      requirements.length > 0 && el('nav', { class: 'tally', 'aria-label': 'Where the tender stands' },
        el('a', { href: `#/projects/${project.id}/requirements` }, el('b', { text: `${settled}/${requirements.length}` }), el('span', { text: 'settled' })),
        FINDING_ORDER.filter((k) => counts[k]).slice(0, 3).map((k) => el('a', { href: `#/projects/${project.id}/issues?kind=${k}`, title: FINDING[k].plural }, el('b', { class: `ink-${FINDING[k].tone}`, text: counts[k] }), el('span', { text: SHORT[k] })))),
      el('div', { class: 'brief-foot' }, project.description && el('p', { text: project.description }), project.is_sample && sampleNote(project, history, reload), el('div', { class: 'row' }, edit, remove))),
    bench.free, el('div', { class: 'callouts' }, [...callouts.values()]), bench.wires,
    el('p', { class: 'caveat', text: 'A generic switchboard for finding your way around, not the equipment being quoted.' }));
  bench.connect([...callouts].map(([id, node], i) => ({
    part: id, lane: (i < 4 ? i : 7 - i) * 7, tone: { conflict: 'conflict', missing: 'info', done: 'copper' }[states[id].state] || 'quiet', target: () => node.querySelector('b'),
  })));
  fill(view.querySelector('.callouts'), [...callouts.values()]);
  return view;
}
