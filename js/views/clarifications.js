// Questions for the customer. Drafts wait on the left. Each one an engineer approves is written into
// the letter on the right, which is exactly the text that gets copied. ISSOR never sends anything.

import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { day, plural } from '../core/labels.js';
import { projectChanged } from '../core/project-data.js';
import { can, state } from '../core/state.js';
import { busy, button, choice, clarificationBadge, empty, field, formDialog, toast } from '../ui/components.js';

export async function clarifications({ project, query }) {
  let items = await api.clarifications(project.id);
  const engineer = can('engineer', project.workspace_id);
  const target = items.find((c) => query.finding && c.finding_id === query.finding);
  let status = target?.status || 'draft';
  let justApproved = null;
  const tabs = el('div');
  const list = el('ol', { class: 'drafts' });
  const letter = el('article', { class: 'letter on-paper', 'aria-label': 'Letter with the approved questions' });

  const replace = (updated) => { items = items.map((c) => (c.id === updated.id ? updated : c)); draw(); projectChanged(); };
  const act = (call, message, approved) => (event) => busy(event.currentTarget, async () => {
    const updated = await call();
    justApproved = approved ? updated.id : null;
    replace(updated);
    toast(message);
  });
  const edit = (c) => formDialog('Edit question', [
    field('Question', 'question', { rows: 6, required: true, maxlength: 2000, value: c.question }),
    field('Internal reason, not part of the letter', 'reason', { rows: 2, maxlength: 2000, value: c.reason }),
  ], {
    submitLabel: 'Save question', intro: c.status === 'approved' ? 'Saving takes this question out of the letter until it is approved again.' : null,
    submit: async (values) => replace(await api.editClarification(c.id, values)),
  });

  const approvedItems = () => items.filter((c) => c.status === 'approved');
  const subject = [project.tender_reference, project.name].filter(Boolean).join(', ');
  const opening = 'While preparing our quotation we found the following points in the tender documents that we ask you to clarify.';

  function drawLetter() {
    const approved = approvedItems();
    fill(letter,
      el('header', {}, el('p', { text: project.customer_name || 'Customer' }), el('p', { text: day(new Date()) })),
      el('h2', { text: `${subject}: request for clarification` }),
      approved.length ? el('p', { text: opening }) : el('p', { class: 'letter-blank', text: 'The letter is empty. Approve a question and it is written here.' }),
      el('ol', {}, approved.map((c) => el('li', { class: c.id === justApproved ? 'arrives' : '' }, c.question,
        engineer && el('button', { type: 'button', class: 'letter-out', onclick: act(() => api.rejectClarification(c.id), 'Question taken out of the letter') }, 'Take out')))),
      approved.length > 0 && el('p', { text: state.workspace ? state.workspace.name : '' }));
    copyButton.disabled = !approved.length;
  }

  function draw() {
    const count = (s) => items.filter((c) => c.status === s).length;
    fill(tabs, choice('Status', [['draft', 'To check', count('draft')], ['approved', 'In the letter', count('approved')], ['rejected', 'Not needed', count('rejected')]], status, (v) => { status = v; draw(); }));
    const shown = items.filter((c) => c.status === status);
    fill(list, shown.map((c) => el('li', { class: `draft${c === target || c.id === target?.id ? ' target' : ''}` },
      el('p', { text: c.question }),
      el('div', { class: 'row' },
        engineer && c.status !== 'approved' && button('Add to the letter', { icon: 'check', small: true, onclick: act(() => api.approveClarification(c.id), 'Question approved', true) }),
        engineer && button('Edit', { icon: 'edit', small: true, onclick: () => edit(c) }),
        engineer && c.status !== 'rejected' && button('Not needed', { small: true, kind: 'ghost', onclick: act(() => api.rejectClarification(c.id), 'Question set aside') }),
        c.finding_id && el('a', { class: 'small', href: `#/projects/${project.id}/issues?id=${c.finding_id}`, text: 'See the issue' }),
        c.requirement_id && el('a', { class: 'small', href: `#/projects/${project.id}/requirements?req=${c.requirement_id}`, text: 'See the requirement' }),
        !engineer && clarificationBadge(c.status)))),
    !shown.length && el('li', {}, empty(items.length ? 'Nothing here' : 'No questions yet', items.length ? 'Every question has been moved on.' : 'Questions are drafted from contradictions and missing information, or when you choose "Ask customer" on a requirement.', { icon: 'question' })));
    drawLetter();
  }

  async function copy() {
    const approved = approvedItems();
    const text = [`${subject}: request for clarification`, opening, ...approved.map((c, i) => `${i + 1}. ${c.question}`)].join('\n\n');
    await navigator.clipboard.writeText(text);
    toast(`Letter with ${plural(approved.length, 'question')} copied`);
  }
  const copyButton = button('Copy the letter', { icon: 'copy', kind: 'primary', onclick: (e) => busy(e.currentTarget, copy) });

  draw();
  requestAnimationFrame(() => list.querySelector('.target')?.scrollIntoView({ block: 'center' }));
  return el('div', { class: 'work correspondence' },
    el('section', { class: 'drafts-side', 'aria-label': 'Questions to check' }, el('h1', { text: 'Questions for the customer' }), tabs, list),
    el('section', { class: 'letter-side' }, letter, el('div', { class: 'row-between' }, el('p', { class: 'muted small', text: 'ISSOR does not send anything. Copy the letter into your own message.' }), copyButton)));
}
