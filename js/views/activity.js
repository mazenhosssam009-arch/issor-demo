import { api } from '../core/api.js';
import { el, fill } from '../core/dom.js';
import { day } from '../core/labels.js';
import { state } from '../core/state.js';
import { activityList } from '../ui/activity-list.js';
import { choice, empty, pageHead, panel } from '../ui/components.js';

const KINDS = [['', 'Everything'], ['requirement', 'Requirements'], ['document', 'Documents'], ['finding', 'Issues'], ['clarification', 'Questions'], ['export', 'Exports']];

function log(events, options) {
  let kind = '';
  const tabs = el('div');
  const body = el('div', { class: 'stack-lg' });
  const matches = (e, k) => !k || e.action.split('.')[0] === k;
  function draw() {
    fill(tabs, choice('Show', KINDS.filter(([k]) => events.some((e) => matches(e, k))).map(([k, label]) => [k, label, events.filter((e) => matches(e, k)).length]), kind, (v) => { kind = v; draw(); }));
    const days = Map.groupBy(events.filter((e) => matches(e, kind)), (e) => day(e.created_at));
    fill(body, days.size ? [...days].map(([date, items]) => panel(date, activityList(items, options))) : empty('Nothing recorded yet', 'Uploads, decisions, edits and exports are listed here with the name of the person.', { icon: 'activity' }));
  }
  draw();
  return [tabs, body];
}

export async function workspaceActivity() {
  const { workspace } = state;
  const [events, projects] = await Promise.all([api.activity(workspace.id, 200), api.projects(workspace.id)]);
  return el('div', { class: 'narrow' }, pageHead('Activity', `The latest ${events.length} entries of the audit log in ${workspace.name}. Entries cannot be edited.`),
    log(events, { projects: new Map(projects.map((p) => [p.id, p.name])) }));
}

export async function projectActivity({ project }) {
  const events = await api.history(project.id, 500);
  return el('div', { class: 'narrow' }, pageHead('Project activity', 'Who did what, and when. Entries cannot be edited.'), log(events));
}
