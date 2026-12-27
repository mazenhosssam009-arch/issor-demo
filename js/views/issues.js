// Issues, one at a time. For a contradiction the pages that disagree stand on either side of the
// component they are about, each wired to it, and choosing the side that governs settles all of it.

import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { CATEGORY, FINDING, FINDING_ORDER, headline, plural, subjectOf, when } from '../core/labels.js';
import { allRequirements, projectChanged } from '../core/project-data.js';
import { setQuery } from '../core/router.js';
import { can } from '../core/state.js';
import { meets, partOf, partOfFinding, partStates } from '../cabinet/parts.js';
import { busy, button, choice, empty, field, formDialog, linkButton, pageHead, toast } from '../ui/components.js';
import { createBench } from '../ui/bench.js';
import { sourceCaption, sourceSheet } from '../ui/evidence.js';

const TONE = { conflict: 'conflict', missing: 'info' };

/** Requirements grouped by the statement they come from: "-5 °C to 45 °C" is one side, not two. */
function sidesOf(requirements) {
  const statements = [...Map.groupBy(requirements, (r) => `${r.document_id}|${r.source.quote}`).values()];
  const values = Map.groupBy(statements, (items) => items.map(headline).join(' / '));
  return [...values].map(([value, groups]) => ({ value: value.replace(/^(-?[\d.]+) (\S+) \/ (-?[\d.]+) \2$/, '$1 to $3 $2'), statements: groups.map((g) => g[0]), ids: groups.flat().map((r) => r.id) }));
}

export async function issues({ project, query, signal }) {
  const [list, loaded] = await Promise.all([api.findings(project.id), allRequirements(project.id)]);
  let findings = list;
  let requirements = loaded;
  let byId = new Map(requirements.map((r) => [r.id, r]));
  if (!findings.length) {
    return el('div', {}, pageHead('Issues'), empty('No issues', requirements.length
      ? 'Nothing in the documents contradicts, is missing or needs interpretation.' : 'Issues are found by comparing the documents with each other. Upload the tender package first.', { icon: 'check' }));
  }
  const engineer = can('engineer', project.workspace_id);
  let kind = query.kind || '';
  let closed = query.closed === '1' || !findings.some((f) => f.status === 'open');
  let selected = query.id || null;
  let shown = [];

  const tabs = el('div');
  const rows = el('div', { class: 'reqs' });
  const face = el('div', { class: 'face' });
  const states = () => partStates(requirements, findings);
  const bench = createBench({ states: states(), view: 'open', signal,
    onselect: (part) => { const next = shown.find((f) => partOfFinding(f, byId) === part); if (next) select(next.id); },
    onhover: (part) => bench.light(part || lit) });
  let lit = null;

  async function refresh(keep) {
    [findings, requirements] = await Promise.all([api.findings(project.id), allRequirements(project.id)]);
    byId = new Map(requirements.map((r) => [r.id, r]));
    bench.setStates(states());
    projectChanged();
    const at = shown.findIndex((f) => f.id === keep);
    const next = [...shown.slice(at + 1), ...shown.slice(0, Math.max(0, at))].find((f) => findings.some((x) => x.id === f.id && x.status === 'open'));
    draw();
    await show(findings.find((f) => f.id === keep), { still: true });
    if (next) setTimeout(() => { if (!signal.aborted && selected === keep) select(next.id); }, 2200);
  }

  const close = (f, action, title, label, hint, done) => () => formDialog(title, field('Note', 'note', { rows: 3, required: true, minlength: 3, maxlength: 2000, hint }), {
    submitLabel: label, intro: subjectOf(f), submit: async ({ note }) => { await api[action](f.id, note); toast(done); await refresh(f.id); },
  });

  /** Which statement governs. The others are rejected with the reason, each with its own audit entry. */
  function govern(f, side, sides) {
    const flagged = side.ids.some((id) => { const r = byId.get(id); return r.uncertainty_flags.length || !r.source.verified; });
    formDialog(`${side.value} governs?`, [
      el('p', {}, `Approves ${side.ids.map((id) => byId.get(id).code).join(', ')} and rejects ${sides.filter((s) => s !== side).flatMap((s) => s.ids).map((id) => byId.get(id).code).join(', ')}.`),
      field('Who or what decides this', 'note', { rows: 3, required: true, minlength: 3, maxlength: 1500, hint: 'For example: the specification takes precedence over the RFQ, confirmed by the customer on 4 January.' }),
      flagged && el('label', { class: 'checkbox' }, el('input', { type: 'checkbox', name: 'checked', value: 'yes', required: true }), 'I compared the marked wording with the page and it is read correctly.'),
    ], {
      submitLabel: `${side.value} governs`,
      submit: async ({ note, checked }) => {
        await api.decideFinding(f.id, { requirement_ids: side.ids, note: note.trim(), acknowledge_flags: checked === 'yes' });
        toast(`Settled: ${side.value} governs`);
        await refresh(f.id);
      },
    });
  }

  function sideNode(f, side, sides) {
    const papers = side.statements.map((r) => {
      const holder = el('div', { class: 'stack' });
      api.requirement(r.id).then((full) => { if (!signal.aborted) fill(holder, sourceCaption(full), sourceSheet(full, { zoom: 1.5, onready: () => bench.lay(), })); })
        .catch(() => fill(holder, el('blockquote', { class: 'quote', text: r.source.quote })));
      return holder;
    });
    const decided = f.status !== 'open' && side.ids.map((id) => byId.get(id)?.review_status);
    const governs = decided && decided.every((s) => s === 'approved') ? 'true' : decided && decided.every((s) => s === 'rejected') ? 'false' : null;
    return el('section', { class: `versus-side${papers.length > 1 ? ' several' : ''}`, 'data-governs': governs },
      f.kind === 'conflict' && el('p', { class: `rating${side.value.length > 8 ? ' long' : ''}`, text: side.value }),
      f.kind === 'conflict' && f.status === 'open' && engineer && button('This one governs', { icon: 'check', kind: 'primary', onclick: () => govern(f, side, sides) }), papers);
  }

  /** What the whole screen says about an issue that is not a contradiction. */
  function heading(f, related) {
    if (f.kind === 'review' && related.length > 1) return `${related.length} statements to read`;
    if (f.kind !== 'unclear' && f.kind !== 'review') return subjectOf(f);
    const name = related[0] && (headline(related[0]) || CATEGORY[related[0].category]);
    return name ? `${name}: ${f.kind === 'unclear' ? 'open to interpretation' : 'check the reading'}` : subjectOf(f);
  }

  async function show(f, { still, at = 0 } = {}) {
    if (!f) { bench.connect([]); fill(face, bench.free); bench.focus('open'); lit = null; bench.light(null); return; }
    const info = FINDING[f.kind];
    const open = f.status === 'open';
    const related = f.requirement_ids.map((id) => byId.get(id)).filter(Boolean);
    const sides = f.kind === 'missing' ? [] : sidesOf(f.kind === 'conflict' ? related : related.slice(at, at + 1));
    const part = partOfFinding(f, byId);
    lit = part;
    const nodes = sides.map((s) => sideNode(f, s, sides));
    const others = f.kind !== 'conflict' && related.length > 1 && el('div', { class: 'pick' }, related.map((r, i) =>
      el('button', { type: 'button', 'aria-current': String(i === at), onclick: () => show(f, { still: true, at: i }) }, r.source.quote)));
    const blank = f.kind === 'missing' && el('div', { class: 'paper-blank' }, el('b', { text: 'No page says this' }), el('span', { text: 'None of the documents read so far states it.' }));
    const col = (...content) => el('div', { class: 'versus-col', 'data-frame': true }, content);
    face.dataset.kind = f.kind;
    fill(face,
      el('header', {}, el('h1', { text: heading(f, related) }),
        el('p', { text: !open ? (f.status === 'resolved' ? 'Settled' : 'Closed as not applicable') : f.kind === 'conflict' ? `${sides.length === 2 ? 'Two statements disagree' : `${sides.length} statements disagree`}. Which one governs?` : f.kind === 'missing' ? 'On your checklist, not in the tender.' : f.detail.split(' Source: ')[0].replace(/^.*?: (REQ-\d+(, )?)+\. /, '') })),
      el('div', { class: `versus${sides.length > 1 ? '' : ' versus-one'}` }, sides.length > 1 && col(nodes.filter((_, i) => i % 2 === 0)), bench.free,
        sides.length > 1 ? col(nodes.filter((_, i) => i % 2 === 1)) : col(blank || nodes, others)),
      el('footer', {},
        el('div', { class: 'face-why' }, open ? [el('p', {}, el('b', { text: 'Why it matters. ' }), info.why), el('p', {}, el('b', { text: 'What is needed. ' }), info.needed)]
          : el('p', {}, el('b', { text: `${f.status === 'resolved' ? 'Resolved' : 'Closed'} ${when(f.resolved_at)}. ` }), f.resolution_note || '')),
        el('div', { class: 'row' },
          related.length > 0 && f.kind !== 'conflict' && linkButton('Review requirement', `#/projects/${project.id}/requirements?req=${related[at].id}`, { kind: open ? 'primary' : 'secondary' }),
          (f.kind === 'conflict' || f.kind === 'missing') && linkButton('Drafted question', `#/projects/${project.id}/clarifications?finding=${f.id}`, { kind: f.kind === 'missing' && open ? 'primary' : 'secondary' }),
          open && engineer && button('Resolve with a note', { onclick: close(f, 'resolveFinding', 'Resolve this issue', 'Resolve', 'Say what applies and who confirmed it.', 'Issue resolved') }),
          open && engineer && button('Does not apply', { kind: 'ghost', onclick: close(f, 'dismissFinding', 'Close as not applicable', 'Close issue', 'Say why this is not a problem for this tender.', 'Issue closed') }),
          !open && engineer && button('Reopen', { icon: 'refresh', onclick: (e) => busy(e.currentTarget, async () => { await api.reopenFinding(f.id); await refresh(f.id); }) }))));
    if (!still) bench.focus(part);
    bench.light(part);
    const tone = open ? TONE[f.kind] || 'marker' : 'copper';
    bench.connect(blank ? [{ part: meets(part), tone, target: () => blank }]
      : nodes.map((node, i) => ({ part: meets(part), lane: Math.floor(i / 2) * 6, tone: !open && node.dataset.governs === 'false' ? 'quiet' : tone, target: () => node.querySelector('.mark.active, .hit') })));
  }

  function select(id) {
    selected = id;
    setQuery({ id });
    for (const node of rows.querySelectorAll('.issue')) node.setAttribute('aria-current', String(node.dataset.id === id));
    show(findings.find((f) => f.id === id));
    if (window.matchMedia('(max-width: 960px)').matches) work.scrollIntoView();
  }

  function draw() {
    const inScope = findings.filter((f) => (f.status === 'open') !== closed);
    const kinds = FINDING_ORDER.filter((k) => inScope.some((f) => f.kind === k));
    if (kind && !kinds.includes(kind)) kind = '';
    setQuery({ kind, closed: closed ? '1' : '' });
    fill(tabs, choice('State', [['open', 'Open', findings.filter((f) => f.status === 'open').length], ['closed', 'Closed', findings.filter((f) => f.status !== 'open').length]], closed ? 'closed' : 'open',
      (v) => { closed = v === 'closed'; kind = ''; draw(); if (shown[0]) select(shown[0].id); }));
    shown = kinds.filter((k) => !kind || k === kind).flatMap((k) => inScope.filter((f) => f.kind === k));
    fill(rows, kinds.filter((k) => !kind || k === kind).map((k) => [
      el('h2', { class: 'req-group' }, FINDING[k].plural, el('span', { class: 'num', text: inScope.filter((f) => f.kind === k).length })),
      inScope.filter((f) => f.kind === k).map((f) => {
        const first = byId.get(f.requirement_ids[0]);
        return el('button', { type: 'button', class: 'issue', 'data-id': f.id, 'aria-current': String(f.id === selected), onclick: () => select(f.id) },
          el('span', { class: `state-dot state-${!('open' === f.status) ? 'done' : { conflict: 'conflict', missing: 'missing' }[f.kind] || 'review'}` }),
          el('b', { text: k === 'review' && f.requirement_ids.length > 1 ? `${f.requirement_ids.length} statements to read` : k === 'unclear' || k === 'review' ? (first ? headline(first) || CATEGORY[first.category] : subjectOf(f)) : subjectOf(f) }),
          el('small', { text: k === 'conflict' ? sidesOf(f.requirement_ids.map((id) => byId.get(id)).filter(Boolean)).map((s) => s.value).join(' or ') : k === 'review' && first ? first.source.document_name : first ? first.source.quote : 'Not stated anywhere' }));
      })]), !shown.length && empty(closed ? 'Nothing closed yet' : 'Nothing open', closed ? 'Issues you settle are kept here with their reasons.' : 'Every issue has been settled.', { icon: 'check' }),
    kind && el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { kind = ''; draw(); } }, 'Show every kind of issue'));
  }

  const work = el('div', { class: 'work work-issues' }, bench.host,
    el('section', { class: 'work-list', 'aria-label': plural(findings.length, 'issue') }, el('div', { class: 'work-tools', style: { paddingLeft: '14px', paddingBottom: 0 } }, tabs), rows), face, bench.wires);
  draw();
  const asked = findings.find((f) => f.id === selected);
  if (asked && !shown.includes(asked)) { closed = asked.status !== 'open'; kind = ''; draw(); }
  if (asked || shown[0]) select((asked || shown[0]).id); else show(null);
  return work;
}
