import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { CATEGORY, day, FINDING, FINDING_ORDER, headline, locationText, MANDATORY, parameterText, plural, REVIEW, subjectOf } from '../core/labels.js';
import { allRequirements, shortNames } from '../core/project-data.js';
import { can, state } from '../core/state.js';
import { busy, button, choice, icon, keyValues, reviewBar, table, toast } from '../ui/components.js';

const FORMATS = [
  ['pdf', 'PDF report', 'To read, print and attach to the quotation file.'],
  ['excel', 'Excel workbook', 'Every requirement as a row, with issues, standards and the review log on separate sheets.'],
  ['csv', 'CSV', 'The requirement rows only, for other systems.'],
];

/** What a reader of the exported file would trip over. */
function readiness(project, requirements, findings, questions) {
  const open = (kind) => findings.filter((f) => f.kind === kind && f.status === 'open').length;
  const waiting = requirements.filter((r) => !['approved', 'rejected'].includes(r.review_status)).length;
  const row = (count, bad, good, href) => el('li', { class: count ? 'off' : 'on' }, icon(count ? 'alert' : 'check', 15), count ? el('a', { href: `#/projects/${project.id}/${href}`, text: bad }) : el('span', { text: good }));
  const drafts = questions.filter((q) => q.status === 'draft').length;
  return el('ul', { class: 'capabilities' },
    row(waiting, `${plural(waiting, 'requirement')} without a decision`, 'Every requirement has a decision', 'requirements?status=pending'),
    row(open('conflict'), `${plural(open('conflict'), 'open conflict')}`, 'No open conflicts', 'issues?kind=conflict'),
    row(open('missing'), `${plural(open('missing'), 'checklist item')} not found in the tender`, 'Nothing on the checklist is missing', 'issues?kind=missing'),
    row(drafts, `${plural(drafts, 'question')} still in draft`, 'No draft questions', 'clarifications'));
}

export async function report({ project }) {
  const [requirements, findings, questions] = await Promise.all([allRequirements(project.id), api.findings(project.id), api.clarifications(project.id)]);
  const names = shortNames(requirements.map((r) => r.source.document_name));
  const counts = project.overview.requirements_by_review_status;
  let scope = counts.approved ? 'approved' : 'all';
  const paper = el('article', { class: 'report on-paper', 'aria-label': 'Report preview' });

  const byId = new Map(requirements.map((r) => [r.id, r]));
  const sides = (f) => el('ul', { class: 'report-sides' }, f.requirement_ids.map((id) => byId.get(id)).filter(Boolean).map((r) =>
    el('li', {}, el('b', { text: headline(r) }), el('span', { class: 'small', text: `${names.get(r.source.document_name)}, ${locationText(r.source)}` }), el('span', { class: 'small muted', text: r.code }))));

  function draw() {
    const rows = requirements.filter((r) => (scope === 'approved' ? r.review_status === 'approved' : r.review_status !== 'rejected'));
    const open = findings.filter((f) => f.status === 'open');
    const standards = Map.groupBy(rows.filter((r) => r.standard_ref), (r) => r.standard_ref);
    const shownQuestions = questions.filter((q) => q.status === 'approved' || (scope === 'all' && q.status === 'draft'));
    let section = 0;
    const part = (title, ...content) => { section += 1; return el('section', {}, el('h2', {}, el('span', { class: 'num', text: section }), title), content); };
    const none = (text) => el('p', { class: 'muted', text });
    fill(paper,
      el('header', {}, el('div', {}, el('p', { class: 'report-brand' }, icon('mark', 18), 'ISSOR tender review'), el('h1', { text: project.name })),
        el('p', { class: 'small muted nowrap', text: `Preview, ${day(new Date())}` })),
      project.is_sample && el('p', { class: 'report-sample', text: 'Sample data. Fictional customer and project.' }),
      part('Overview', keyValues([['Customer', project.customer_name], ['Reference', project.tender_reference], ['Quotation due', project.due_date && day(project.due_date)],
        ['In this report', scope === 'approved' ? `${rows.length} approved of ${requirements.length} requirements` : `${rows.length} requirements, including items no engineer has approved`]]),
      reviewBar(counts)),
      part('Requirements and parameters', rows.length ? [...Map.groupBy(rows, (r) => r.category)].map(([category, items]) => [
        el('h3', { text: CATEGORY[category] }),
        table(['No.', 'Requirement', 'Value', 'Wording', 'Source', 'Status'], items.map((r) => el('tr', {},
          el('td', { class: 'mono', text: r.code }),
          el('td', { class: 'cell-main' }, parameterText(r), r.equipment && `, ${r.equipment.toLowerCase()}`, !headline(r) && el('div', { class: 'small muted', text: r.source.quote })),
          el('td', { class: 'cell-value', text: headline(r) }), el('td', { text: MANDATORY[r.mandatory] }),
          el('td', { class: 'small', text: `${names.get(r.source.document_name)}, ${locationText(r.source)}` }),
          el('td', { class: 'small', text: r.review_status === 'approved' && r.approved_by_name ? `Approved by ${r.approved_by_name}` : REVIEW[r.review_status].label })))),
      ]) : none('No requirement is approved yet. Switch to "Everything" to see the working list.')),
      part('Standards the tender names', standards.size ? el('ul', { class: 'plain' }, [...standards].map(([ref, items]) => el('li', {}, el('b', { text: ref }), ` in ${[...new Set(items.map((r) => names.get(r.source.document_name)))].join(', ')}`)))
        : none('None in this scope.'), standards.size > 0 && el('p', { class: 'small muted', text: 'Listed as written in the tender. ISSOR does not assess compliance.' })),
      FINDING_ORDER.map((kind) => {
        const items = open.filter((f) => f.kind === kind);
        return part(FINDING[kind].plural, items.length ? el('ul', { class: 'plain' }, items.map((f) => el('li', {}, el('b', { text: subjectOf(f) }), kind === 'conflict' ? sides(f) : el('p', { class: 'small', text: f.detail }))))
          : none(kind === 'engineering_risk' ? 'None. This check runs only against limits your factory has entered in its rule file.' : 'None open.'));
      }),
      part('Questions for the customer', shownQuestions.length ? el('ol', { class: 'plain' }, shownQuestions.map((q) => el('li', {}, q.question, q.status === 'draft' && el('span', { class: 'muted', text: ' (draft)' }))))
        : none('No approved questions.')));
  }

  const status = el('p', { class: 'small muted', role: 'status' });
  const exportAs = (format) => (event) => busy(event.currentTarget, async () => {
    status.textContent = 'Preparing the file…';
    try {
      const name = await api.exportReport(project.id, format, scope === 'approved');
      status.textContent = `Saved ${name}`;
      toast('Report exported');
    } catch (error) {
      status.textContent = '';
      throw error;
    }
  });
  draw();
  return el('div', {},
    el('div', { class: 'report-layout' }, paper,
      el('div', { class: 'report-side' },
        el('div', {}, el('h1', { text: 'Report' }), el('p', { class: 'page-sub', text: 'What leaves the building. Each line names its source and who approved it.' })),
        el('section', {}, el('div', { class: 'stack' }, choice('Contents', [['approved', 'Approved only'], ['all', 'Everything']], scope, (v) => { scope = v; draw(); }),
            state.demo || can('engineer', project.workspace_id) ? FORMATS.map(([format, label, text]) => el('div', { class: 'export-row' }, el('div', {}, el('b', { text: label }), el('p', { class: 'small muted', text })), button('Export', { icon: 'download', kind: format === 'pdf' ? 'primary' : 'secondary', title: `Export ${label}`, onclick: exportAs(format) }))) : el('p', { class: 'small muted', text: 'Viewers can read the report here. Ask an engineer or an admin for the file.' }), status)),
        el('section', {}, el('h2', { text: 'Before you send it' }), readiness(project, requirements, findings, questions)),
        !state.status.ai_provider_configured && el('p', { class: 'small muted', text: 'Extracted by rules only. No AI model is connected to this server.' }))));
}
