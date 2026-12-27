// Entry point: session, routes and moving between screens.

import { api, clearPageImages } from './core/api.js';
import { el, fill } from './core/dom.js';
import { go, match, route } from './core/router.js';
import { setWorkspaces, state } from './core/state.js';
import { failure, toast } from './ui/components.js';
import { buildShell } from './ui/shell.js';

const load = (file, name) => async (context) => (await import(`./views/${file}.js`))[name](context);

// Views are async functions of { params, query, project, signal, reload } that return a node.
// `signal` aborts when the user leaves the screen.
const PUBLIC = { public: true };
route('/product', Object.assign(load('landing', 'landing'), PUBLIC));
route('/sign-in', Object.assign(load('auth', 'signIn'), PUBLIC, { title: 'Sign in' }));
route('/register', Object.assign(load('auth', 'register'), PUBLIC, { title: 'Create an account' }));
route('/', Object.assign(load('home', 'home'), { title: 'Projects' }));
route('/activity', Object.assign(load('activity', 'workspaceActivity'), { title: 'Activity' }));
route('/members', Object.assign(load('members', 'members'), { title: 'People and roles' }));
route('/projects/:id', Object.assign(load('overview', 'overview'), { title: 'Overview' }));
route('/projects/:id/documents', Object.assign(load('documents', 'documents'), { title: 'Documents' }));
route('/projects/:id/documents/:doc', Object.assign(load('document', 'documentView'), { title: 'Document' }));
route('/projects/:id/requirements', Object.assign(load('requirements', 'requirements'), { title: 'Requirements' }));
route('/projects/:id/issues', Object.assign(load('issues', 'issues'), { title: 'Issues' }));
route('/projects/:id/clarifications', Object.assign(load('clarifications', 'clarifications'), { title: 'Questions' }));
route('/projects/:id/report', Object.assign(load('report', 'report'), { title: 'Report' }));
route('/projects/:id/activity', Object.assign(load('activity', 'projectActivity'), { title: 'Project activity' }));

const app = document.getElementById('app');
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
let shell = null;
let leaving = new AbortController();

async function swap(update) {
  if (!document.startViewTransition || still.matches || document.hidden) { update(); return; }
  const transition = document.startViewTransition(update);
  // A second navigation during the fade skips it. That is expected, not an error.
  transition.ready.catch(() => {});
  transition.finished.catch(() => {});
  await transition.updateCallbackDone;
}

async function signOut() {
  await api.logout().catch(() => {});
  state.user = null;
  clearPageImages();
  go('/product');
}

async function render() {
  leaving.abort();
  leaving = new AbortController();
  const { signal } = leaving;
  const found = match();
  const signedOutHome = found.path === '/' && (!state.user || (state.demo && !window.location.hash));
  const view = signedOutHome ? match('/product').view : found.view;

  if (view?.public) {
    const node = await view({ ...found, signal }).catch((error) => failure(error, render));
    if (signal.aborted) return;
    shell = null;
    await swap(() => { fill(app, node); window.scrollTo(0, 0); });
    document.title = view.title ? `${view.title} · ISSOR` : 'ISSOR · Tender review for switchgear manufacturers';
    return;
  }
  if (!state.user) {
    window.history.replaceState(null, '', `#/sign-in?next=${encodeURIComponent(window.location.hash.slice(1))}`);
    render();
    return;
  }
  if (!shell) {
    shell = buildShell({ onSignOut: signOut, onWorkspaceChange: () => (match().path === '/' ? render() : go('/')) });
    fill(app, shell.root);
  }

  const slow = setTimeout(() => shell?.busy(true), 120);
  let project = null;
  let node;
  try {
    if (found.params.id) project = await api.project(found.params.id);
    if (signal.aborted) return;
    node = view
      ? await view({ ...found, project, signal, reload: render })
      : failure(new Error('This address does not lead to a screen in ISSOR.'));
  } catch (error) {
    if (signal.aborted || error.status === 401) return;
    node = failure(error, render);
  } finally {
    clearTimeout(slow);
    if (!signal.aborted) shell?.busy(false);
  }
  if (signal.aborted) return;

  const title = node.dataset?.title || view?.title || 'Not found';
  await swap(() => {
    shell.navigate(found.path, project);
    fill(shell.content, node);
    window.scrollTo(0, 0);
  });
  document.title = [title, project?.name, 'ISSOR'].filter(Boolean).join(' · ');
  if (document.activeElement === document.body) shell.content.focus({ preventScroll: true });
}

window.addEventListener('hashchange', render);
// The address after # is the route, so the skip link moves focus itself instead of navigating.
document.querySelector('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  const main = document.getElementById('view');
  if (!main) return;
  main.tabIndex = -1;
  main.focus();
});
window.addEventListener('issor:project-changed', () => shell?.refresh());
window.addEventListener('issor:signed-in', async () => {
  await loadSession();
  go(match().query.next || '/');
});
window.addEventListener('issor:signed-out', () => {
  if (!state.user) return;
  state.user = null;
  clearPageImages();
  toast('Your session ended. Sign in to continue.', 'error');
  render();
});

async function loadSession() {
  const session = await api.session();
  state.user = session.user;
  state.allowRegistration = session.allow_registration;
  state.demo = Boolean(session.demo);
  if (!state.user) return;
  const [workspaces, status] = await Promise.all([api.workspaces(), api.systemStatus()]);
  setWorkspaces(workspaces);
  state.status = status;
}

try {
  await loadSession();
  await render();
} catch (error) {
  fill(app, el('div', { class: 'boot' }, failure(error, () => window.location.reload())));
}
