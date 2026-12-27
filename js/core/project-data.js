// Reads shared by several project screens. Nothing is cached between screens: another engineer may
// have changed it.

import { api } from './api.js';
import { plural } from './labels.js';
import { can } from './state.js';

const PAGE = 1000;

/** Every active requirement of a project, fetched in pages. */
export async function allRequirements(projectId) {
  const first = await api.requirements(projectId, { limit: PAGE });
  const items = first.items;
  while (items.length < first.total) {
    const next = await api.requirements(projectId, { limit: PAGE, offset: items.length });
    if (!next.items.length) break;
    items.push(...next.items);
  }
  return items;
}

const waiting = (d) => d.status === 'queued' || d.status === 'processing';

/** Call `onchange(documents)` while documents are being read, and once more when all are finished. */
export function watchDocuments(projectId, documents, onchange, signal) {
  let snapshot = JSON.stringify(documents);
  let active = documents.some(waiting);
  const poll = async () => {
    if (signal.aborted || !active) return;
    try {
      const latest = await api.documents(projectId);
      if (signal.aborted) return;
      active = latest.some(waiting);
      const next = JSON.stringify(latest);
      if (next !== snapshot) {
        snapshot = next;
        onchange(latest);
        projectChanged();
      }
    } catch {
      // A failed poll is retried; the screen keeps showing the last known state.
    }
    setTimeout(poll, 900);
  };
  setTimeout(poll, 500);
}

/** Tell the frame that counts in the navigation may be out of date. */
export const projectChanged = () => window.dispatchEvent(new Event('issor:project-changed'));

/** Shorter document names: drops the extension and a prefix every document shares. */
export function shortNames(names) {
  const stems = [...new Set(names)].map((name) => [name, name.replace(/\.[a-z0-9]{2,5}$/i, '')]);
  let prefix = stems.length > 1 ? stems[0][1] : '';
  for (const [, stem] of stems) while (prefix && !stem.startsWith(prefix)) prefix = prefix.slice(0, -1);
  prefix = prefix.slice(0, prefix.lastIndexOf(' ') + 1);
  return new Map(stems.map(([name, stem]) => [name, stem.slice(prefix.length) || stem]));
}

/** What the project needs next, worked out from its counts. */
export function nextStep(project) {
  const { documents_by_status: docs, requirements_by_review_status: reqs, open_findings_by_kind: findings, clarifications_by_status: questions } = project.overview;
  const total = Object.values(docs).reduce((a, b) => a + b, 0);
  const reading = (docs.queued || 0) + (docs.processing || 0);
  const toReview = (reqs.pending || 0) + (reqs.flagged || 0);
  const base = `/projects/${project.id}`;
  const acts = can('engineer', project.workspace_id); // viewers are shown the same place, not told to act
  if (!total) return { text: acts ? 'Upload the tender documents to begin.' : 'No tender documents yet.', label: acts ? 'Upload documents' : 'See documents', href: `${base}/documents` };
  if (reading) return { text: `${reading} of ${total} documents still being read.`, label: 'Watch progress', href: `${base}/documents`, busy: true };
  if (docs.failed) return { text: `${plural(docs.failed, 'document')} could not be read.`, label: 'See documents', href: `${base}/documents`, tone: 'conflict' };
  if (findings.conflict) return { text: `The documents contradict each other in ${plural(findings.conflict, 'place')}.${acts ? ' Settle that first.' : ''}`, label: `${acts ? 'Settle' : 'See'} ${findings.conflict === 1 ? 'it' : 'them'}`, href: `${base}/issues?kind=conflict`, tone: 'conflict' };
  if (toReview) return { text: `${plural(toReview, 'requirement')} waiting for an engineer.`, label: acts ? 'Continue review' : 'See requirements', href: `${base}/requirements?status=pending`, tone: 'review' };
  if (findings.missing) return { text: `${plural(findings.missing, 'checklist item')} not found in the documents.`, label: 'See what is missing', href: `${base}/issues?kind=missing`, tone: 'info' };
  if (questions.draft) return { text: `${plural(questions.draft, 'question')} for the customer still to check.`, label: acts ? 'Check questions' : 'See questions', href: `${base}/clarifications`, tone: 'info' };
  return { text: 'Every requirement is settled. The report is ready to export.', label: 'Open report', href: `${base}/report`, tone: 'verified' };
}
