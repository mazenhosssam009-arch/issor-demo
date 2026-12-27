// Every label shown for a code the API returns, in one place, so wording stays consistent.

export const REVIEW = {
  pending: { label: 'To review', tone: 'neutral', fill: 'pending' },
  approved: { label: 'Approved', tone: 'verified', fill: 'verified' },
  flagged: { label: 'Investigating', tone: 'review', fill: 'review' },
  needs_clarification: { label: 'Question raised', tone: 'info', fill: 'info' },
  rejected: { label: 'Rejected', tone: 'rejected', fill: 'rejected' },
};

export const DOCUMENT_STATUS = {
  queued: { label: 'Waiting', tone: 'neutral' },
  processing: { label: 'Reading', tone: 'info' },
  ready: { label: 'Read', tone: 'verified' },
  needs_review: { label: 'Read with problems', tone: 'review' },
  failed: { label: 'Failed', tone: 'conflict' },
};

export const SEGMENT_STATUS = {
  ok: 'Read',
  no_text: 'No text found',
  ocr_unavailable: 'Not read: scanned page and no text recognition installed',
  error: 'Not read: error',
};

export const READ_METHOD = { text: 'Digital text', native: 'Digital text', ocr: 'Text recognition' };

export const ROLE = { admin: 'Admin', engineer: 'Engineer', viewer: 'Viewer' };

export const FILE_KIND = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', image: 'Image' };

export const CATEGORY = {
  electrical_rating: 'Electrical rating',
  equipment_specification: 'Equipment specification',
  enclosure: 'Enclosure',
  protection: 'Protection',
  standard: 'Standard',
  testing: 'Testing',
  documentation: 'Documentation',
  quantity_scope: 'Quantity and scope',
  environment: 'Operating conditions',
  mechanical: 'Mechanical',
  other: 'Other',
};

export const MANDATORY = { mandatory: 'Mandatory', optional: 'Optional', unknown: 'Not stated' };

export const FLAG = {
  ambiguous_wording: 'The wording is open-ended',
  parameter_not_identified: 'A value is given without naming the parameter',
  value_removed_not_in_source: 'AI value removed: it is not in the source text',
  unit_removed_not_in_source: 'AI unit removed: it is not in the source text',
  standard_removed_not_in_source: 'AI standard removed: it is not in the source text',
  mandatory_not_stated_in_source: 'AI called it mandatory or optional; the source does not say so',
  ai_uncertain: 'The AI reported doubt about its reading',
  source_not_verified: 'The quote was not found word for word in the source',
  rule_based_sentence: 'Matched by requirement wording; no value was read',
  read_from_column: 'Read under a column heading; check that it is the right column',
  ocr_text: 'Read from a scan; compare it with the page image',
  ocr_low_confidence: 'Text recognition was unsure about this line',
  value_entered_by_engineer: 'Value entered by an engineer; the source does not state it',
};

// Findings come from the analysis step. The "why" and "needed" text explains each kind of
// finding in general terms; the specific evidence is always the server's own detail text.
export const FINDING = {
  missing: {
    label: 'Missing', plural: 'Missing information', tone: 'info',
    why: 'The factory checklist expects this item, and no processed document states it. A rating or scope decision would rest on an assumption.',
    needed: 'The value from the customer, or confirmation that it does not apply.',
    review: 'Yes, before design freeze',
  },
  conflict: {
    label: 'Conflict', plural: 'Conflicting requirements', tone: 'conflict',
    why: 'The documents give different values for one parameter. Building to the wrong one changes the equipment rating.',
    needed: 'Which document governs, or a corrected value.',
    review: 'Yes, an engineer must choose',
  },
  unclear: {
    label: 'Unclear', plural: 'Unclear specifications', tone: 'review',
    why: 'The wording is open-ended or incomplete, so two readers could price and build different things.',
    needed: 'A definite value or wording from the customer.',
    review: 'Yes, interpret or clarify',
  },
  engineering_risk: {
    label: 'Engineering risk', plural: 'Engineering risks', tone: 'conflict',
    why: 'The value falls outside a limit in the factory\'s own rule file.',
    needed: 'An engineer\'s judgement on whether the limit applies here.',
    review: 'Yes. This is a prompt, not a confirmed non-compliance',
  },
  review: {
    label: 'Check source', plural: 'Source checks', tone: 'neutral',
    why: 'The item was not backed by an exact, stated value, so it may be misread.',
    needed: 'A check of the quoted text against the document.',
    review: 'Yes, check before approving',
  },
};

export const FINDING_ORDER = ['conflict', 'missing', 'unclear', 'engineering_risk', 'review'];

export const CLARIFICATION = {
  draft: { label: 'Draft', tone: 'neutral' },
  approved: { label: 'Approved to send', tone: 'verified' },
  rejected: { label: 'Not needed', tone: 'rejected' },
};

const ACTIONS = {
  'project.create': 'Project created',
  'project.update': 'Project details changed',
  'document.upload': 'Document uploaded',
  'document.view': 'Document opened',
  'document.reprocess': 'Document sent for reprocessing',
  'document.delete': 'Document deleted',
  'requirement.approve': 'Requirement approved',
  'requirement.reject': 'Requirement rejected',
  'requirement.flag': 'Requirement flagged for investigation',
  'requirement.clarify': 'Clarification requested on requirement',
  'requirement.reset': 'Requirement returned to pending',
  'requirement.edit': 'Requirement edited',
  'requirement.comment': 'Comment added',
  'finding.resolve': 'Issue resolved',
  'finding.decide': 'Conflict decided',
  'finding.dismiss': 'Issue dismissed',
  'finding.reopen': 'Issue reopened',
  'clarification.edit': 'Clarification question edited',
  'clarification.approve': 'Clarification question approved',
  'clarification.reject': 'Clarification question marked not needed',
  'analysis.refresh': 'Analysis recalculated',
  'sample.review': 'Simulated review added',
  'workspace.member_set': 'Person added or role set',
  'workspace.role_change': 'Role changed',
  'workspace.member_remove': 'Person removed',
  'user.password_change': 'Password changed',
  'workspace.create': 'Workspace created',
  'project.delete': 'Project deleted',
  export: 'Report exported',
};

const humanise = (code) => String(code || '').replace(/[._]/g, ' ').replace(/^./, (c) => c.toUpperCase());

export const flagLabel = (flag) => FLAG[flag] || humanise(flag);
export const actionLabel = (action) => ACTIONS[action] || humanise(action);

/** One line describing what an audit event changed, built only from the recorded data. */
export function eventDetail(event) {
  const { before, after, action } = event;
  if (action === 'document.upload' && after) return `${after.filename}, version ${after.version}`;
  if (action === 'document.delete' && before) return `${before.filename}, version ${before.version}`;
  if (action === 'export' && after) {
    return `${String(after.format).toUpperCase()}, ${after.requirements} requirement(s), ${after.approved_only ? 'approved only' : 'including unapproved'}`;
  }
  if (action === 'requirement.edit' && after) {
    return Object.keys(after).map((k) => `${humanise(k)}: ${before?.[k] ?? 'empty'} → ${after[k] ?? 'empty'}`).join('; ');
  }
  if (after?.comment) return after.comment;
  if (after?.note) return after.note;
  return event.detail || '';
}

export function when(iso) {
  if (!iso) return 'Not set';
  const date = new Date(iso);
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "5 minutes ago" for the last week, a date after that. */
export function ago(iso) {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(seconds) >= size) {
      return unit === 'day' && Math.abs(seconds) > 7 * size ? day(iso) : relative.format(Math.round(seconds / size), unit);
    }
  }
  return 'just now';
}

export function day(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return value || '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const valueText = (r) => [r.value, r.unit].filter(Boolean).join(' ');
export const locationText = (s) => (s.page ? `page ${s.page}` : s.location || '');
/** The headline of a requirement: its value, else the standard it names, else its kind. */
export const headline = (r) => valueText(r) || r.standard_ref || '';
export const parameterText = (r) => r.parameter || (r.category === 'other' && valueText(r) ? 'Value in this sentence' : '') || CATEGORY[r.category] || 'Requirement';

/** What an issue is about, without the prefix that names its kind. */
export const subjectOf = (f) => f.title.replace(/^(Conflicting values|Missing information|Unclear requirement|Check source): /, '').replace(/ \(equipment not stated\)$/, '').replace(/^./, (c) => c.toUpperCase());
