// The review bench. The register on the left, the switchboard in the middle, the tender page on the
// right, and a wire from the component to the sentence that specifies it. Each approval turns a
// further share of that component from drawing into metal.

import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { CATEGORY, headline, locationText, parameterText, plural, REVIEW } from '../core/labels.js';
import { allRequirements, projectChanged, shortNames } from '../core/project-data.js';
import { setQuery } from '../core/router.js';
import { can } from '../core/state.js';
import { meets, PARTS, partOf, partStates } from '../cabinet/parts.js';
import { button, choice, empty, icon, linkButton, openDialog, pageHead } from '../ui/components.js';
import { createBench } from '../ui/bench.js';
import { createEvidence } from '../ui/evidence.js';

const WINDOW = 120;
const HINT = 'issor.component-hint';
const PART_ORDER = Object.keys(PARTS);
const GROUPS = {
  part: ['Component', (r) => PARTS[partOf(r)].label],
  document: ['Document', (r) => r.source.document_name],
  category: ['Kind', (r) => CATEGORY[r.category]],
};
const SHORTCUTS = [
  ['J or ↓', 'Next requirement'], ['K or ↑', 'Previous requirement'], ['A', 'Approve'], ['C', 'Ask the customer'],
  ['F', 'Mark for investigation'], ['X', 'Reject'], ['E', 'Edit'], ['/', 'Search'],
];

export async function requirements({ project, query, signal }) {
  const [loaded, findings] = await Promise.all([allRequirements(project.id), api.findings(project.id, { status: 'open' })]);
  let items = loaded;
  if (!items.length) {
    return el('div', {}, pageHead('Requirements'), empty('No requirements yet', 'They appear here once a document has been read.', {
      icon: 'document', action: linkButton('Go to documents', `#/projects/${project.id}/documents`, { kind: 'primary' }),
    }));
  }
  const names = shortNames(items.map((r) => r.source.document_name));
  const filters = { q: query.q || '', status: query.status || '', part: query.part || '', doc: query.doc || '', only: query.only || '', group: query.group || 'part' };
  let selected = query.req || null;
  let limit = WINDOW;
  let visible = [];
  let open = findings;

  const list = el('div', { class: 'reqs' });
  const statusBar = el('div');
  const applied = el('div', { class: 'applied' });
  const scope = el('div', { class: 'scope' });

  const conflictOf = (r) => open.find((f) => f.kind === 'conflict' && f.requirement_ids.includes(r.id));
  const evidence = createEvidence({
    canReview: can('engineer', project.workspace_id),
    onready: () => bench.lay(),
    contradiction(r) {
      const conflict = conflictOf(r);
      if (!conflict) return null;
      const other = items.find((o) => conflict.requirement_ids.includes(o.id) && headline(o) !== headline(r));
      return other && { href: `#/projects/${project.id}/issues?id=${conflict.id}`, text: `${headline(other)} in ${names.get(other.source.document_name)}, ${locationText(other.source)}` };
    },
    onchange: async (updated, { stay } = {}) => {
      const index = visible.findIndex((r) => r.id === updated.id);
      const following = [...visible.slice(index + 1), ...visible.slice(0, Math.max(index, 0))].find((r) => r.review_status === 'pending');
      items = items.map((r) => (r.id === updated.id ? updated : r));
      open = await api.findings(project.id, { status: 'open' });
      bench.setStates(partStates(items, open));
      projectChanged();
      const advance = !stay && updated.review_status !== 'pending' && following;
      draw();
      await select(updated.id, { still: true });
      if (!advance) return;
      // Let the metal arrive before moving on. Pressing a key goes on at once.
      const at = selected;
      setTimeout(() => { if (!signal.aborted && selected === at) select(following.id, { scroll: true }); }, 1100);
    },
  });

  const bench = createBench({
    states: partStates(items, open), view: 'open', signal,
    onselect: (part) => window.localStorage.setItem(HINT, 'seen') || update({ part: filters.part === part ? '' : part }, { jump: true }),
    onhover: (part) => bench.light(part || shownPart()),
  });
  const shownPart = () => { const r = items.find((i) => i.id === selected); return r ? partOf(r) : filters.part || null; };

  const matches = (r, ignoreStatus) => {
    if (!ignoreStatus && filters.status && r.review_status !== filters.status) return false;
    if (filters.part && partOf(r) !== filters.part) return false;
    if (filters.doc && r.document_id !== filters.doc) return false;
    if (filters.only === 'doubt' && !r.uncertainty_flags.length) return false;
    if (filters.only === 'ai' && r.extraction_method !== 'ai') return false;
    if (filters.only === 'standard' && !r.standard_ref) return false;
    const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
    const text = `${r.code} ${r.parameter} ${r.value} ${r.unit} ${r.equipment} ${r.standard_ref} ${CATEGORY[r.category]} ${r.source.quote}`.toLowerCase();
    return words.every((w) => text.includes(w));
  };

  const condition = (r) => (conflictOf(r) ? 'conflict' : ['approved', 'rejected'].includes(r.review_status) ? 'done' : 'review');
  function row(r) {
    const at = condition(r);
    return el('button', { type: 'button', class: 'req', 'data-id': r.id, 'data-status': r.review_status, 'aria-current': String(r.id === selected), onclick: () => select(r.id) },
      el('span', { class: `state-dot state-${at}`, title: at === 'conflict' ? 'Contradicted by another document' : REVIEW[r.review_status].label }),
      el('span', { class: 'req-text' }, el('b', { text: parameterText(r) }), el('small', { text: r.source.quote })),
      el('span', { class: 'req-value', text: headline(r) }),
      el('span', { class: 'sr-only', text: `${r.code}, ${REVIEW[r.review_status].label}` }));
  }

  function draw() {
    const inScope = items.filter((r) => matches(r, true));
    const keyOf = GROUPS[filters.group][1];
    const rank = (r) => (filters.group === 'part' ? PART_ORDER.indexOf(partOf(r)) : 0);
    visible = items.filter((r) => matches(r)).map((r, i) => [rank(r), keyOf(r), i, r])
      .sort((a, b) => a[0] - b[0] || (filters.group === 'category' ? a[1].localeCompare(b[1]) : 0) || a[2] - b[2]).map((entry) => entry[3]);
    const at = visible.findIndex((r) => r.id === selected);
    if (at >= limit) limit = at + WINDOW;

    const rows = [];
    let group = null;
    for (const r of visible.slice(0, limit)) {
      const name = keyOf(r);
      if (name !== group) {
        group = name;
        const all = items.filter((v) => keyOf(v) === name);
        const settled = all.filter((v) => ['approved', 'rejected'].includes(v.review_status)).length;
        rows.push(el('h2', { class: 'req-group' }, filters.group === 'document' ? names.get(name) : name, el('span', { class: 'num', text: `${settled}/${all.length}` })));
      }
      rows.push(row(r));
    }
    fill(list, rows, !visible.length ? empty('Nothing matches', 'Remove a filter or change the search.', { icon: 'search', action: button('Clear filters', { onclick: clear }) })
      : visible.length > limit && button(`Show ${Math.min(WINDOW, visible.length - limit)} more`, { onclick: () => { limit += WINDOW; draw(); } }));
    const count = (status) => inScope.filter((r) => !status || r.review_status === status).length;
    fill(statusBar, choice('Status', [['', 'All', count()], ...Object.entries(REVIEW).filter(([code]) => count(code) || filters.status === code).map(([code, s]) => [code, s.label, count(code)])], filters.status, (v) => update({ status: v })));
    // Filters set in the panel stay visible once it is closed.
    fill(applied, ['doc', 'only'].filter((name) => filters[name]).map((name) => el('button', { type: 'button', class: 'chip', title: 'Remove this filter', onclick: () => update({ [name]: '' }) },
      controls[name].selectedOptions[0].textContent, icon('close', 13))));
    fill(scope, filters.part ? el('button', { type: 'button', class: 'chip', title: 'Show every component', onclick: () => update({ part: '' }) }, PARTS[filters.part].label, icon('close', 13))
      : !window.localStorage.getItem(HINT) && el('span', { class: 'chip chip-hint', text: 'Click a component to see only its requirements' }));
  }

  function update(changes, { jump } = {}) {
    Object.assign(filters, changes);
    limit = WINDOW;
    setQuery({ ...changes, group: filters.group === 'part' ? '' : filters.group });
    for (const [name, control] of Object.entries(controls)) control.value = filters[name];
    draw();
    if (jump && filters.part && visible[0]) select((visible.find((r) => r.review_status === 'pending') || visible[0]).id, { scroll: true });
    else if ('part' in changes && !filters.part) bench.focus('open');
  }
  const clear = () => update({ q: '', status: '', part: '', doc: '', only: '' });

  async function select(id, { scroll, still } = {}) {
    selected = id;
    setQuery({ req: id });
    for (const node of list.querySelectorAll('[data-id]')) {
      const on = node.dataset.id === id;
      node.setAttribute('aria-current', String(on));
      if (on && scroll) node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    work.classList.add('has-selection');
    const requirement = items.find((r) => r.id === id);
    const part = partOf(requirement);
    if (!still) {
      bench.connect([]);
      bench.focus(part);
    }
    bench.light(part);
    await evidence.show(id);
    if (selected !== id) return;
    const tone = { approved: 'copper', rejected: 'quiet' }[requirement.review_status] || (conflictOf(requirement) ? 'conflict' : 'marker');
    bench.connect([{ part: meets(part), tone, target: () => evidence.paper.querySelector('.mark.active, .hit') }]);
  }

  const dropdown = (name, label, options) => el('select', { class: 'select', 'aria-label': label, value: filters[name], onchange: (e) => update({ [name]: e.target.value }) },
    options.map(([v, text]) => el('option', { value: v, text })));
  const present = new Set(items.map(partOf));
  const docs = new Map(items.map((r) => [r.document_id, r.source.document_name]));
  const controls = {
    q: el('input', { type: 'search', class: 'input', placeholder: `Search ${plural(items.length, 'requirement')}`, 'aria-label': 'Search requirements', value: filters.q, oninput: (e) => update({ q: e.target.value }) }),
    part: dropdown('part', 'Component', [['', 'Every component'], ...PART_ORDER.filter((id) => present.has(id)).map((id) => [id, PARTS[id].label])]),
    doc: dropdown('doc', 'Document', [['', 'Every document'], ...[...docs].map(([id, name]) => [id, names.get(name)])]),
    only: dropdown('only', 'Show', [['', 'Any origin'], ['doubt', 'With notes to check'], ['standard', 'Naming a standard'], ['ai', 'Read by AI']]),
    group: dropdown('group', 'Group by', Object.entries(GROUPS).map(([id, [label]]) => [id, `By ${label.toLowerCase()}`])),
  };

  const work = el('div', { class: 'work work-review' }, bench.host,
    el('section', { class: 'work-list', 'aria-label': 'Requirement register' },
      el('div', { class: 'work-tools' },
        el('div', { class: 'search' }, icon('search', 15), controls.q),
        el('details', { class: 'filters' }, el('summary', { title: 'Filter and group' }, icon('settings', 17), el('span', { class: 'sr-only', text: 'Filter and group' })),
          el('div', {}, controls.part, controls.doc, controls.only, controls.group))),
      statusBar, applied, list),
    el('div', { class: 'work-mid' }, evidence.head, bench.free, scope, evidence.bar),
    el('aside', { class: 'work-paper', 'aria-label': 'Tender page and review' },
      button('Back to the list', { icon: 'back', kind: 'ghost', small: true, onclick: () => work.classList.remove('has-selection') }), evidence.paper),
    bench.wires,
    el('button', { type: 'button', class: 'keys-hint', onclick: () => openDialog('Keyboard shortcuts', el('div', { class: 'modal-body' }, el('dl', { class: 'shortcuts' }, SHORTCUTS.map(([k, v]) => [el('dt', {}, el('kbd', { text: k })), el('dd', { text: v })])))) }, 'Keyboard shortcuts'));

  const step = (delta) => {
    const at = visible.findIndex((r) => r.id === selected);
    const next = visible[Math.max(0, Math.min(visible.length - 1, at + delta))];
    if (next && next.id !== selected) select(next.id, { scroll: true });
  };
  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
    if (event.target.closest('input, textarea, select')) { if (event.key === 'Escape') event.target.blur(); return; }
    const key = event.key.toLowerCase();
    const action = { j: () => step(1), k: () => step(-1), arrowdown: () => step(1), arrowup: () => step(-1), '/': () => controls.q.focus(), ...evidence.keys }[key];
    if (!action || (evidence.keys[key] && !selected)) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  }, { signal, capture: true });

  draw();
  const first = selected && items.some((r) => r.id === selected) ? selected : (visible.find((r) => r.review_status === 'pending') || visible[0])?.id;
  const wide = !window.matchMedia('(max-width: 960px)').matches;
  if (first && (query.req || wide)) {
    select(first);
    requestAnimationFrame(() => list.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' }));
  }
  return work;
}
