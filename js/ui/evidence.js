// Everything about one requirement: what the tender says, how ISSOR read it, what an engineer
// decided. The three are kept apart on purpose, so a reading is never mistaken for a decision.

import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { CATEGORY, eventDetail, actionLabel, FLAG, flagLabel, headline, locationText, MANDATORY, parameterText, READ_METHOD, REVIEW, when } from '../core/labels.js';
import { badge, busy, button, field, formDialog, icon, openDialog, reviewBadge, toast } from './components.js';
import { pageCrop, pageSheet, textSheet } from './page-view.js';

const DOUBTS = new Set(['rule_based_sentence', 'ocr_text', 'source_not_verified', 'read_from_column', 'ocr_low_confidence']);

export function sourceDialog(requirement) {
  const { document, source_region: region, source } = requirement;
  openDialog(`${document.original_filename}, page ${region.page}`, el('div', { class: 'modal-body sheet-scroll' },
    pageSheet({ documentId: document.id, page: region.page, alt: `Page ${region.page} of ${document.original_filename}`, marks: [{ boxes: region.boxes, active: true, title: source.quote }] })), { wide: true });
}

/** The piece of the tender a requirement stands on, on paper, with its sentence marked. */
export function sourceSheet(r, { onready, zoom, height } = {}) {
  const { source, segment, document, source_region: region } = r;
  if (region?.boxes.length) {
    return el('button', { type: 'button', class: 'paper-page', title: 'Open the full page', onclick: () => sourceDialog(r) },
      pageCrop({ documentId: document.id, page: region.page, boxes: region.boxes, alt: `${document.original_filename}, page ${region.page}, around: ${source.quote}`, zoom, height, onready }));
  }
  const text = el('div', { class: 'paper-page paper-text on-paper', 'data-frame': true, tabindex: '0', style: height ? { height: `${height}px` } : {} }, textSheet(segment?.text || source.quote || 'No quote was recorded.', [source.quote]));
  requestAnimationFrame(() => {
    const hit = text.querySelector('.hit');
    if (hit) text.scrollTop += hit.getBoundingClientRect().top - text.getBoundingClientRect().top - text.clientHeight / 2;
    onready?.();
  });
  return text;
}

export function sourceCaption(r) {
  const { source, segment, document } = r;
  const place = [locationText(source), document?.version_number > 1 && `version ${document.version_number}`, READ_METHOD[segment?.extraction_method] || 'Digital text'].filter(Boolean).join(' · ');
  return el('div', { class: 'paper-cap' }, el('b', { text: (document?.original_filename || source.document_name).replace(/\.[a-z0-9]{2,5}$/i, '') }), el('span', { text: place }));
}

function readingBlock(r, edit) {
  const flags = r.uncertainty_flags;
  const ai = r.extraction_method === 'ai';
  return el('section', {},
    el('h3', {}, 'How ISSOR read it', el('span', { class: 'spacer' }), edit && button('Edit', { icon: 'edit', small: true, kind: 'ghost', title: 'Correct the reading (E)', onclick: edit }), badge(ai ? 'AI interpretation' : 'By rule', 'neutral', ai ? `Extracted by ${r.model_name}` : 'Extracted by a fixed rule, no AI involved')),
    el('dl', { class: 'facts' },
      [['Kind', CATEGORY[r.category]], ['Equipment', r.equipment], ['Parameter', r.parameter], ['Value', [r.value, r.unit].filter(Boolean).join(' ')], ['Standard', r.standard_ref], ['Wording', MANDATORY[r.mandatory]], ['Confidence', r.confidence]]
        .filter(([, v]) => v).map(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
    ai && r.description && el('p', { class: 'small', text: r.description }),
    !r.source.verified && el('p', { class: 'small ink-conflict', text: 'This wording was not found in the source text. Open the document and check it.' }),
    flags.length > 0 && el('ul', { class: 'flags' }, flags.map((flag) =>
      el('li', { class: DOUBTS.has(flag) ? '' : 'strong-flag' }, icon('alert', 14), flagLabel(flag)))));
}

/**
 * Three pieces a screen can place where it needs them: `head` names the requirement and its value,
 * `paper` is the tender page with everything known about the reading, `bar` holds the decisions.
 */
export function createEvidence({ canReview, onchange, onready, contradiction }) {
  const head = el('div', { class: 'reading-head', 'aria-live': 'polite' });
  const pane = el('div', { class: 'paper' });
  const bar = el('div', { class: 'decide' });
  let current = null;

  const placeholder = () => {
    fill(head);
    fill(bar);
    fill(pane, el('div', { class: 'paper-empty' }, el('p', { class: 'strong', text: 'Select a requirement' }),
      el('p', { class: 'muted', text: 'The tender page it stands on appears here.' })));
  };

  async function show(id) {
    if (!id) { current = null; placeholder(); return; }
    pane.classList.add('stale');
    try {
      const requirement = await api.requirement(id);
      current = requirement;
      draw(requirement);
    } catch (error) {
      fill(pane, el('p', { class: 'field-error pad', role: 'alert', text: error.message }));
    } finally {
      pane.classList.remove('stale');
    }
  }

  async function decide(data, message) {
    const updated = await api.reviewRequirement(current.id, data);
    toast(message);
    await onchange(updated);
  }

  async function approve() {
    if (!current || !canReview || current.review_status === 'approved') return;
    try {
      await decide({ action: 'approve' }, `${current.code} approved`);
    } catch (error) {
      if (error.status !== 409 || !error.detail?.flags) { toast(error.message, 'error'); return; }
      formDialog(`Approve ${current.code}?`, [
        el('ul', { class: 'flags' }, error.detail.flags.map((flag) => el('li', { class: 'strong-flag' }, icon('alert', 14), FLAG[flag] || flag))),
        el('blockquote', { class: 'quote', text: current.source.quote }),
        el('label', { class: 'checkbox' }, el('input', { type: 'checkbox', required: true }), 'I compared this with the document and it is correct as recorded.'),
        field('Note', 'comment', { rows: 2, maxlength: 4000 }),
      ], { submitLabel: 'Approve', submit: (v) => decide({ action: 'approve', acknowledge_flags: true, comment: v.comment || null }, `${current.code} approved`) });
    }
  }

  const ask = (action, title, label, fieldLabel, options, message) => () => {
    if (!current || !canReview) return;
    const { code } = current;
    formDialog(`${title} ${code}`, field(fieldLabel, 'comment', { rows: 3, maxlength: 4000, ...options }), {
      submitLabel: label, submit: ({ comment }) => decide({ action, comment: comment.trim() || null }, `${code} ${message}`),
    });
  };
  const reject = ask('reject', 'Reject', 'Reject', 'Reason', { required: true, hint: 'For example: not a requirement, duplicate, or read incorrectly.' }, 'rejected');
  const investigate = ask('flag', 'Investigate', 'Mark for investigation', 'What needs checking', {}, 'marked for investigation');
  const clarify = ask('clarify', 'Ask the customer about', 'Add question', 'Question', { hint: 'Goes to the question list as a draft. Leave empty to use the quoted text.' }, 'added to the questions');

  function edit() {
    if (!current || !canReview) return;
    const r = current;
    const value = (name, label, options = {}) => field(label, name, { value: r[name], maxlength: 200, ...options });
    formDialog(`Edit ${r.code}`, [
      el('blockquote', { class: 'quote', text: r.source.quote }),
      el('div', { class: 'form-grid' }, value('parameter', 'Parameter'), value('equipment', 'Equipment'), value('value', 'Value'), value('unit', 'Unit', { maxlength: 40 }),
        field('Kind', 'category', { value: r.category, options: Object.entries(CATEGORY), required: true }),
        field('Wording', 'mandatory', { value: r.mandatory, options: Object.entries(MANDATORY), required: true })),
      value('standard_ref', 'Standard'),
      value('description', 'Interpretation', { rows: 2, maxlength: 2000 }),
      r.review_status === 'approved' && el('p', { class: 'small ink-review', text: 'This requirement is approved. Editing it returns it to review.' }),
    ], {
      submitLabel: 'Save changes',
      submit: async (values) => {
        const changes = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim() || (k === 'description' ? '' : null)])
          .filter(([k, v]) => (r[k] || null) !== (v || null)));
        if (!Object.keys(changes).length) return;
        const updated = await api.editRequirement(r.id, changes);
        toast(`${r.code} saved`);
        await onchange(updated, { stay: true });
      },
    });
  }

  async function reset() {
    await decide({ action: 'reset' }, `${current.code} returned to review`).catch((e) => toast(e.message, 'error'));
  }

  function decisionBlock(r) {
    const settled = r.review_status === 'approved' || r.review_status === 'rejected';
    const comment = el('textarea', { class: 'textarea', name: 'body', rows: 2, required: true, maxlength: 4000, 'aria-label': 'Comment', placeholder: 'Comment for your colleagues' });
    return el('section', {},
      el('h3', {}, 'Engineer\'s decision', reviewBadge(r.review_status)),
      r.review_status === 'approved' && el('p', { class: 'small', text: `Approved by ${r.approved_by_name || 'an engineer'}, ${when(r.approved_at)}` }),
      r.uncertainty_flags.includes('value_entered_by_engineer') && el('p', { class: 'small', text: 'The value is an engineering decision. The tender does not state it.' }),
      r.comments.map((c) => el('div', { class: 'comment' }, el('p', { text: c.body }), el('p', { class: 'small muted', text: `${c.author_name || 'Unknown'}, ${when(c.created_at)}` }))),
      canReview && el('form', {
        class: 'comment-form',
        onsubmit: (event) => {
          event.preventDefault();
          busy(event.submitter, async () => { await api.commentRequirement(r.id, comment.value.trim()); await show(r.id); });
        },
      }, comment, el('div', { class: 'row' }, settled && button('Return to review', { small: true, kind: 'ghost', icon: 'refresh', onclick: reset }), button('Comment', { small: true, type: 'submit', icon: 'comment' }))));
  }

  function draw(r) {
    const key = (letter) => el('kbd', { text: letter, 'aria-hidden': 'true' });
    const value = headline(r);
    const [figure, unit] = r.value && r.unit && value === `${r.value} ${r.unit}` ? [r.value, r.unit] : [value, ''];
    const other = contradiction?.(r);
    fill(head,
      el('p', { class: 'reading-code' }, el('span', { class: 'mono', text: r.code }), r.equipment && el('span', { text: r.equipment }), r.review_status !== 'pending' && reviewBadge(r.review_status)),
      el('h1', { class: value ? '' : 'long', text: value ? parameterText(r) : `${parameterText(r)}, in words only` }),
      figure && el('p', { class: `rating${figure.length > 9 ? ' long' : ''}` }, figure, unit && el('small', { text: unit })),
      other && el('a', { class: 'contradicted', href: other.href }, icon('alert', 15), el('span', { text: other.text }), el('b', { text: canReview ? 'Settle it' : 'Compare them' })));
    fill(pane,
      sourceCaption(r), sourceSheet(r, { onready, zoom: 1.32 }),
      el('div', { class: 'paper-notes' },
        r.superseded && el('p', { class: 'small ink-review', text: 'A newer version of this document replaced this requirement.' }),
        readingBlock(r, canReview && !r.superseded && edit), decisionBlock(r),
        r.history.length > 0 && el('details', { class: 'history' }, el('summary', { text: `History, ${r.history.length} entries` }),
          el('ol', {}, r.history.map((e) => el('li', {}, el('b', { text: `${actionLabel(e.action)} ` }), el('span', { class: 'muted', text: `${e.actor_name || 'ISSOR'}, ${when(e.created_at)}` }), eventDetail(e) && el('p', { text: eventDetail(e) })))))));
    const act = (label, letter, onclick) => el('button', { type: 'button', class: 'btn btn-secondary', onclick }, label, key(letter));
    fill(bar, canReview && !r.superseded && [
      el('button', { type: 'button', class: 'btn btn-approve', disabled: r.review_status === 'approved', onclick: approve }, icon('check', 18), r.review_status === 'approved' ? 'Approved' : ['Approve', key('A')]),
      act('Ask customer', 'C', clarify), act('Investigate', 'F', investigate), act('Reject', 'X', reject)]);
    pane.scrollTop = 0;
  }

  placeholder();
  return { head, paper: pane, bar, show, keys: { a: approve, c: clarify, f: investigate, x: reject, e: edit } };
}
