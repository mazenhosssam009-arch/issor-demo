import { el } from '../core/dom.js';
import { actionLabel, ago, eventDetail, when } from '../core/labels.js';

function target(event) {
  if (event.entity_type === 'requirement' && event.entity_label) {
    return el('a', { href: `#/projects/${event.project_id}/requirements?req=${event.entity_id}`, class: 'mono', text: event.entity_label });
  }
  return null;
}

/** Audit events as sentences: who did what, to which requirement, when. */
export function activityList(events, { projects } = {}) {
  return el('ol', { class: 'activity' }, events.map((event) => {
    const project = projects?.get(event.project_id);
    const detail = eventDetail(event);
    return el('li', {},
      el('p', {}, el('b', { text: event.actor_name || 'ISSOR' }), ` ${actionLabel(event.action).replace(/^./, (c) => c.toLowerCase())} `, target(event)),
      detail && el('p', { class: 'activity-detail', text: detail }),
      el('p', { class: 'activity-meta' },
        el('time', { datetime: event.created_at, title: when(event.created_at), text: ago(event.created_at) }),
        project && [' in ', el('a', { href: `#/projects/${event.project_id}`, text: project })]));
  }));
}
