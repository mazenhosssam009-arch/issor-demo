import { api } from '../core/api.js';
import { el } from '../core/dom.js';
import { ROLE } from '../core/labels.js';
import { can, state } from '../core/state.js';
import { busy, button, confirmDialog, field, formDialog, pageHead, panel, table, toast } from '../ui/components.js';

const RIGHTS = [
  ['Admin', 'Everything an engineer can do, plus deleting projects and documents and managing people.'],
  ['Engineer', 'Create projects, upload documents, review, edit, approve and export.'],
  ['Viewer', 'Read everything in the workspace. Cannot change or export anything.'],
];

export async function members({ reload }) {
  const { workspace, user } = state;
  const people = await api.members(workspace.id);
  const admin = can('admin');
  const roles = Object.entries(ROLE);

  const rows = people.map((m) => {
    const role = admin
      ? el('select', {
        class: 'select', 'aria-label': `Role of ${m.name}`, value: m.role,
        onchange: (event) => busy(event.target, async () => {
          try { await api.changeRole(workspace.id, m.user_id, event.target.value); toast('Role changed'); } catch (error) { event.target.value = m.role; throw error; }
        }),
      }, roles.map(([v, text]) => el('option', { value: v, text })))
      : ROLE[m.role];
    return el('tr', {}, el('td', { class: 'cell-main' }, el('b', { text: m.name }), m.user_id === user.id && el('span', { class: 'muted', text: ' (you)' })), el('td', { text: m.email }), el('td', {}, role),
      el('td', { class: 'cell-actions' }, admin && m.user_id !== user.id && button('Remove', { small: true, kind: 'ghost', icon: 'trash',
        onclick: () => confirmDialog(`Remove ${m.name}?`, 'They lose access to every project in this workspace. Decisions they recorded stay in the log.', {
          confirmLabel: 'Remove', run: async () => { await api.removeMember(workspace.id, m.user_id); toast('Person removed'); reload(); },
        }) })));
  });
  const add = admin && button('Add person', {
    icon: 'plus', kind: 'primary',
    onclick: () => formDialog('Add a person', [
      field('E-mail', 'email', { type: 'email', required: true, hint: 'They need an ISSOR account first. No invitation is sent.' }),
      field('Role', 'role', { options: roles, value: 'engineer', required: true }),
    ], { submitLabel: 'Add', submit: async ({ email, role }) => { await api.setMember(workspace.id, email, role); toast('Person added'); reload(); } }),
  });
  const password = button('Change your password', {
    onclick: () => formDialog('Change your password', [
      field('Current password', 'current', { type: 'password', required: true, autocomplete: 'current-password' }),
      field('New password', 'next', { type: 'password', required: true, minlength: 12, autocomplete: 'new-password', hint: 'At least 12 characters. You will be signed out everywhere.' }),
    ], { submitLabel: 'Change password', submit: async ({ current, next }) => { await api.changePassword(current, next); window.dispatchEvent(new Event('issor:signed-out')); } }),
  });
  return el('div', {}, pageHead('People and roles', `Only these people can open projects in ${workspace.name}.`, [password, add].filter(Boolean)),
    el('div', { class: 'main-side' }, panel(null, table(['Name', 'E-mail', 'Role', ''], rows), { flush: true }),
      panel('What each role can do', el('dl', { class: 'roles' }, RIGHTS.map(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])))));
}
