// The frame around every signed-in screen: one bar across the top. Inside a project its middle is the
// project's single-line diagram, where each stage of the work is a breaker with its live count.

import { api } from '../core/api.js';
import { el, fill, svg } from '../core/dom.js';
import { selectWorkspace, state } from '../core/state.js';
import { icon } from './components.js';

const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);

function stages(project) {
  const { documents_by_status: docs, requirements_by_review_status: reqs, open_findings_by_kind: issues, clarifications_by_status: questions } = project.overview;
  const reading = (docs.queued || 0) + (docs.processing || 0);
  const documents = sum(docs);
  const requirements = sum(reqs);
  const settled = (reqs.approved || 0) + (reqs.rejected || 0);
  const open = sum(issues);
  const drafts = questions.draft || 0;
  const stage = (path, label, note, closed, tone) => ({ path, label, note, closed: Boolean(closed), tone });
  return [
    stage('documents', 'Documents', reading ? `reading ${reading} of ${documents}` : documents ? `${documents} read` : 'none yet',
      documents && !reading && !docs.failed, reading ? 'busy' : docs.failed ? 'conflict' : ''),
    stage('issues', 'Issues', open ? `${open} open` : requirements ? 'none open' : '', requirements && !open, issues.conflict ? 'conflict' : ''),
    stage('requirements', 'Requirements', requirements ? `${settled} of ${requirements} settled` : '', requirements && settled === requirements),
    stage('clarifications', 'Questions', drafts ? `${drafts} to check` : questions.approved ? `${questions.approved} approved` : '', requirements && !drafts),
    stage('report', 'Report', settled ? `${reqs.approved || 0} approved` : '', false),
  ];
}

/** One stage's piece of the busbar: conductor in, breaker blade, conductor out. */
const breaker = () => svg('svg', { viewBox: '0 0 152 24', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
  svg('path', { class: 'bus in', d: 'M-8 16H58', fill: 'none' }), svg('path', { class: 'bus out', d: 'M94 16H160', fill: 'none' }),
  svg('path', { class: 'blade', d: 'M60 16H92', fill: 'none' }),
  svg('circle', { class: 'pole', cx: 59, cy: 16, r: 4 }), svg('circle', { class: 'pole', cx: 93, cy: 16, r: 4 }));

export function buildShell({ onSignOut, onWorkspaceChange }) {
  const middle = el('div', { style: { display: 'contents' } });
  const content = el('main', { class: 'content', id: 'view', tabindex: '-1' });
  const progress = el('div', { class: 'loadline', hidden: true, role: 'status' }, el('span', { class: 'sr-only', text: 'Loading' }));
  const initials = state.user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  const account = state.demo ? el('details', { class: 'account account-demo' },
    el('summary', {}, 'Demo'),
    el('div', {}, el('p', {}, el('b', { text: 'Look-only demo' }), el('small', { text: 'A made-up tender that ISSOR has already read. Nothing here can be changed or uploaded.' })),
      el('a', { href: '#/product' }, icon('cube'), 'How ISSOR works'))) : el('details', { class: 'account' },
    el('summary', { 'aria-label': `Account of ${state.user.name}`, title: state.user.name }, initials),
    el('div', {}, el('p', {}, el('b', { text: state.user.name }), el('small', { text: state.user.email })),
      el('a', { href: '#/product' }, icon('cube'), 'How ISSOR works'),
      el('button', { type: 'button', onclick: onSignOut }, icon('signout'), 'Sign out')));
  const root = el('div', { class: 'shell' },
    el('header', { class: 'top' },
      el('a', { class: 'brand', href: '#/', 'aria-label': 'ISSOR, all projects' }, icon('mark', 28), el('span', { text: 'ISSOR' })), middle, account),
    progress, content);
  root.addEventListener('click', (event) => { if (!event.target.closest('.account') || event.target.closest('.account a')) account.open = false; });
  root.addEventListener('keydown', (event) => { if (event.key === 'Escape') account.open = false; });

  function workspaceNav(path) {
    const { workspaces, workspace } = state;
    const link = (href, label, at) => el('a', { href, 'aria-current': path === at && 'page', text: label });
    fill(middle,
      workspace && el('div', { class: 'where' }, workspaces.length > 1
        ? el('select', { class: 'select', 'aria-label': 'Workspace', value: workspace.id, onchange: (e) => { selectWorkspace(e.target.value); onWorkspaceChange(); } },
          workspaces.map((w) => el('option', { value: w.id, text: w.name })))
        : el('a', { href: '#/', text: workspace.name })),
      el('nav', { class: 'top-links', 'aria-label': 'Workspace' }, link('#/', 'Projects', '/'),
        workspace && link('#/activity', 'Activity', '/activity'), workspace && !state.demo && link('#/members', 'People and roles', '/members')));
  }

  function projectNav(project, path) {
    const base = `/projects/${project.id}`;
    const section = path.slice(base.length + 1).split('/')[0];
    let live = true;
    fill(middle,
      el('div', { class: 'where' },
        el('a', { href: `#${base}`, 'aria-current': section === '' && 'page', title: project.name, text: project.name }),
        el('small', {}, el('a', { href: '#/', text: 'All projects' }), ' · ', section === 'activity' ? 'Activity' : el('a', { href: `#${base}/activity`, text: 'Activity' }), project.is_sample && ' · Sample data')),
      el('nav', { class: 'line', 'aria-label': 'Project stages' }, stages(project).map((s) => {
        const node = el('a', { href: `#${base}/${s.path}`, 'aria-current': section === s.path && 'page', 'data-closed': String(s.closed), 'data-live': String(live), 'data-tone': s.tone || null },
          breaker(), el('b', { text: s.label }), el('small', { text: s.note || '\u00a0' }));
        live = live && s.closed;
        return node;
      })));
    middle.querySelector('.line [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  let shown = null;
  return {
    root, content,
    busy: (on) => { progress.hidden = !on; },
    navigate(path, project) {
      shown = project ? { id: project.id, path } : null;
      if (project) projectNav(project, path); else workspaceNav(path);
    },
    async refresh() {
      if (!shown) return;
      const { id } = shown;
      const project = await api.project(id).catch(() => null);
      if (project && shown?.id === id) projectNav(project, shown.path);
    },
  };
}
