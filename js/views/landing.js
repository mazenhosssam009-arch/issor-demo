// The product page: one tender goes through ISSOR while the visitor scrolls. A finished switchboard
// dissolves into the drawing it is before anyone has read the tender, and earns its metal back.
//
// Every value, page and mark comes from web/data/story.json, which scripts/export_story.py writes by
// running the fictional sample tender through the real pipeline. What is acted out on this page
// instead of recorded there says so on the page.

import { el } from '../core/dom.js';
import { headline } from '../core/labels.js';
import { shortNames } from '../core/project-data.js';
import { state } from '../core/state.js';
import { meets, PARTS, partOf, partOfFinding, partStates } from '../cabinet/parts.js';
import { createBench } from '../ui/bench.js';
import { button, icon, linkButton } from '../ui/components.js';
import { pageCrop, pageMarks, textSheet } from '../ui/page-view.js';

const PARTS_SHOWN = ['busbar', 'control', 'incomer', 'feeders', 'supply', 'enclosure'];
const ALL = Object.keys(PARTS);
const metal = (level) => Object.fromEntries(ALL.map((id) => [id, { total: 1, settled: level, level, state: 'done' }]));
const pageUrl = (id, page) => `data/pages/${id}-${page}.webp`;

export async function landing({ signal }) {
  const response = await fetch('data/story.json');
  if (!response.ok) throw new Error('The product page could not be loaded. Reload to try again.');
  const story = await response.json();
  const { documents, requirements, findings, questions } = story;
  const byId = new Map(requirements.map((r) => [r.id, r]));
  const documentOf = new Map(documents.map((d) => [d.id, d]));
  const names = shortNames(documents.map((d) => d.name));
  const nameOf = (r) => names.get(documentOf.get(r.document).name);
  const conflicts = findings.filter((f) => f.kind === 'conflict');
  const missing = findings.filter((f) => f.kind === 'missing');
  const busbar = conflicts.find((f) => f.subject === 'rated_current');
  const read = partStates(requirements, findings);
  const blank = partStates([], []);

  const bench = createBench({ states: metal(1), view: 'open', signal, parallax: 0.5,
    onhover: (part) => { if (beat === 'ties') point(part); } });
  let beat = 'hero';
  let governs = null;

  // ---------- the six files ----------
  const sheets = documents.map((d, i) => el('div', { class: 'file', style: { '--i': i } },
    el('div', { class: 'file-page on-paper' }, d.cover
      ? pageMarks({ src: pageUrl(d.id, d.cover), boxes: d.pages[d.cover].boxes, alt: '' })
      : textSheet(d.text, d.quotes, { lines: 34 })),
    el('p', {}, names.get(d.name), el('b', { class: 'file-count', text: d.found }))));

  // ---------- one value per component ----------
  const callouts = new Map(PARTS_SHOWN.map((id) => {
    const contested = conflicts.find((f) => partOfFinding(f, byId) === id);
    const own = requirements.filter((r) => partOf(r) === id);
    const about = contested ? byId.get(contested.requirement_ids[0]) : own.find((r) => r.value && r.parameter) || own.find((r) => r.value) || own[0];
    const alike = contested ? contested.requirement_ids.map((q) => byId.get(q)) : own.filter((r) => r.parameter_key && r.parameter_key === about.parameter_key && r.unit === about.unit);
    const values = [...new Set((alike.length ? alike : [about]).map(headline))];
    const numbers = alike.map((r) => Number(r.value));
    const text = contested ? values.join(' or ') : values.length > 1 ? `${Math.min(...numbers)} to ${Math.max(...numbers)} ${about.unit}` : values[0];
    const label = [PARTS[id].label, about.parameter && !about.parameter.startsWith(PARTS[id].label) && `${about.parameter[0].toLowerCase()}${about.parameter.slice(1)}`].filter(Boolean).join(', ');
    return [id, el('li', { 'data-state': contested ? 'conflict' : 'review', onmouseenter: () => point(id), onmouseleave: () => point(null) },
      el('span', { text: contested || about.parameter ? (about.parameter?.startsWith(PARTS[id].label) ? about.parameter : label) : PARTS[id].label }), el('b', { text }),
      el('small', { text: contested ? 'the documents disagree' : `${nameOf(about)}${about.page ? `, page ${about.page}` : ''}` }))];
  }));
  function point(id) {
    for (const [key, node] of callouts) node.classList.toggle('hover', key === id);
    for (const wire of bench.wires.children) wire.classList.toggle('dim', Boolean(id) && wire.dataset.part !== id);
    bench.light(id);
  }

  // ---------- the contradiction, to try ----------
  const sides = [...Map.groupBy(busbar.requirement_ids.map((id) => byId.get(id)), headline)].map(([value, [r]]) => ({ value, r }));
  const verdict = el('p', { class: 'verdict', role: 'status' });
  const sideNodes = sides.map(({ value, r }) => el('div', { class: 'versus-side' },
    el('p', { class: 'rating', text: value }),
    el('div', { class: 'paper-cap' }, el('b', { text: nameOf(r) }), el('span', { text: `page ${r.page}` })),
    el('div', { class: 'paper-page' }, pageCrop({ src: pageUrl(r.document, r.page), boxes: r.boxes, alt: `${nameOf(r)}, page ${r.page}: ${r.quote}`, zoom: 1.5, onready: () => bench.lay() })),
    button('This one governs', { icon: 'check', kind: 'primary', onclick: () => decide(governs === value ? null : value) })));
  function decide(value) {
    governs = value;
    sides.forEach((s, i) => {
      const node = sideNodes[i];
      if (value) node.dataset.governs = String(s.value === value); else delete node.dataset.governs;
      node.querySelector('.btn').lastChild.textContent = s.value === value ? 'Take it back' : 'This one governs';
    });
    verdict.textContent = value ? `${value} it is, and the busbar turns to copper. In the workspace you also note who decided and why, and both statements stay on record.` : 'Try it: choose the value that applies.';
    show();
  }

  // ---------- what each stretch of the story shows ----------
  const wiresFor = {
    ties: () => [...callouts].map(([id, node], i) => ({ part: id, lane: Math.min(i, 5 - i) * 8, tone: node.dataset.state === 'conflict' ? 'conflict' : 'quiet', target: () => node.querySelector('b') })),
    conflict: () => sides.map((s, i) => ({ part: 'busbar', tone: !governs ? 'conflict' : governs === s.value ? 'copper' : 'quiet', target: () => sideNodes[i].querySelector('.mark') })),
    missing: () => missing.map((f, i) => ({ part: meets(partOfFinding(f, byId)), tone: 'info', lane: i * 10, target: () => gaps[i] })),
  };
  const gaps = missing.map((f) => el('li', {}, el('b', { text: f.title.replace('Missing information: ', '') }), el('p', { text: questions[f.id] })));
  const look = {
    hero: () => ['open', metal(1), null],
    arrive: () => ['whole', blank, null],
    read: () => ['whole', blank, null],
    ties: () => ['exploded', read, null],
    conflict: () => ['busbar', governs ? { ...read, busbar: { ...read.busbar, state: 'done', level: 1 } } : read, 'busbar'],
    missing: () => ['barriers', read, 'barriers'],
    settled: () => ['open', metal(progress), null],
  };
  let progress = 0;
  function show() {
    root.dataset.beat = beat;
    const [view, states, lit] = look[beat]();
    bench.setStates(states);
    bench.focus(view);
    bench.light(lit);
    bench.place();
    bench.connect([]);
    // The wires follow once the cabinet and the paper have arrived.
    clearTimeout(show.timer);
    if (wiresFor[beat]) show.timer = setTimeout(() => { if (!signal.aborted) bench.connect(wiresFor[beat]()); }, 650);
  }

  // ---------- page ----------
  const signedIn = Boolean(state.user);
  const enter = () => (state.demo ? linkButton('Open the demo', '#/', { kind: 'primary' }) : signedIn ? linkButton('Open your workspace', '#/', { kind: 'primary' })
    : state.allowRegistration === false ? linkButton('Sign in', '#/sign-in', { kind: 'primary' }) : linkButton('Create an account', '#/register', { kind: 'primary' }));
  const step = (name, ...content) => el('section', { class: `beat beat-${name}`, 'data-beat': name }, el('div', { class: 'beat-text' }, content));
  const total = el('b', { class: 'count', text: '0' });

  const stage = el('div', { class: 'story-stage' }, bench.host, bench.free,
    el('div', { class: 'files', 'aria-hidden': 'true' }, sheets),
    el('ul', { class: 'story-callouts' }, [...callouts.values()]),
    el('div', { class: 'story-versus' }, sideNodes),
    el('ul', { class: 'story-gaps' }, gaps), bench.wires);
  const root = el('div', { class: 'landing', 'data-beat': 'hero' },
    el('header', { class: 'land-top' },
      el('a', { class: 'brand', href: '#/product', 'aria-label': 'ISSOR' }, icon('mark', 28), el('span', { text: 'ISSOR' })),
      el('nav', { 'aria-label': 'Account' }, !signedIn && el('a', { href: '#/sign-in', text: 'Sign in' }), enter())),
    el('main', { id: 'view', class: 'story' }, stage,
      step('hero', el('h1', {}, `The tender says ${sides[0].value}.`, el('br'), `It also says ${sides[1].value}.`),
        el('p', { text: 'ISSOR reads the whole tender package for switchgear manufacturers, ties every rating to the line it came from, and shows your engineers where the documents disagree.' }),
        el('div', { class: 'row' }, enter(), el('a', { class: 'btn btn-secondary', href: '#', onclick: (event) => { event.preventDefault(); root.querySelector('.beat-arrive').scrollIntoView({ behavior: 'smooth' }); } }, 'Watch it read one'))),
      step('arrive', el('h2', { text: 'All you really have is six files.' }),
        el('p', { text: 'A request for quotation, a specification, a single-line diagram, an equipment schedule, test requirements, and an addendum somebody printed, stamped and scanned.' })),
      step('read', el('h2', {}, total, ' requirements were in them.'),
        el('p', { text: 'Each line that asks something of the switchboard is marked where it stands. Scanned pages go through text recognition first, and are flagged so an engineer checks them.' })),
      step('ties', el('h2', { text: 'Every value goes to the part it rates.' }),
        el('p', { text: 'Pick a component and see what the tender asks of it, in which document, on which page.' })),
      step('conflict', el('h2', { text: 'Two documents, two busbars.' }), verdict),
      step('missing', el('h2', { text: 'Some things nobody wrote down.' }),
        el('p', { text: 'ISSOR does not fill them in. It drafts the question, and an engineer decides whether it goes to the customer.' })),
      step('settled', el('h2', { text: 'What your engineers settle turns to metal.' }),
        el('p', { text: 'Nothing is approved on its own. Each decision carries a name, a time and its source line, and goes into the report that way.' }),
        el('p', { class: 'small', text: 'Acted out here as you scroll. In the workspace it follows your engineers\' own decisions.' }))),
    el('section', { class: 'land-end' },
      el('div', {}, el('h2', { text: 'What you get back' }),
        el('ul', {}, ['A register of requirements, each linked to its page', 'Contradictions between documents, side by side', 'What your checklist expects and the tender never states', 'Questions for the customer, drafted and waiting for approval', 'A PDF or Excel report with sources and decisions'].map((text) => el('li', { text })))),
      el('div', {}, el('h2', { text: 'What it leaves to you' }),
        el('ul', {}, ['It does not judge compliance with a standard', 'It does not guess a value the tender leaves out', 'It does not approve anything', 'It does not send anything to your customer'].map((text) => el('li', { text })))),
      el('div', { class: 'land-start' }, state.demo
        ? [el('h2', { text: 'Look through this tender' }), el('p', { text: 'Open every requirement, its source page, the contradictions and the finished report. This demo is look-only: it takes no uploads and saves nothing.' })]
        : [el('h2', { text: 'Try it on this tender' }), el('p', { text: 'The sample package is built in. Load it into a workspace and settle the busbar yourself.' })], enter())),
    el('footer', { class: 'land-foot' },
      el('p', {}, `${story.project.name}, ${story.project.customer_name} and all six documents are made up for this demonstration. The marks, values, contradictions and gaps are what ISSOR's fixed rules found in them, without an AI model. The switchboard is a generic illustration.`)));
  decide(null);

  // ---------- scrolling ----------
  const beats = [...root.querySelectorAll('.beat')];
  let counted = false;
  function count() {
    if (counted) return;
    counted = true;
    const from = performance.now();
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = (now) => {
      const t = calm ? 1 : Math.min(1, (now - from) / 1100);
      total.textContent = Math.round(requirements.length * (1 - (1 - t) ** 3));
      if (t < 1 && !signal.aborted) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function follow() {
    const middle = window.innerHeight * 0.55;
    const at = beats.findLast((b) => b.getBoundingClientRect().top < middle) || beats[0];
    const name = at.dataset.beat;
    if (name === 'settled') {
      const box = at.getBoundingClientRect();
      const next = Math.max(0, Math.min(1, (middle - box.top) / (box.height * 0.62)));
      if (Math.abs(next - progress) > 0.004) { progress = next; if (beat === name) bench.setStates(metal(progress)); }
    }
    if (name === beat) return;
    beat = name;
    if (name === 'read') count();
    show();
  }
  window.addEventListener('scroll', follow, { passive: true, signal });
  window.addEventListener('resize', () => bench.place(), { signal });
  return root;
}
