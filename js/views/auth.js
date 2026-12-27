import { api } from '../core/api.js';
import { el } from '../core/dom.js';
import { current } from '../core/router.js';
import { state } from '../core/state.js';
import { button, field, icon } from '../ui/components.js';
import { partStates } from '../cabinet/parts.js';
import { createBench } from '../ui/bench.js';

function page(signal, { title, intro, fields, submitLabel, submit, other }) {
  const error = el('p', { class: 'field-error', role: 'alert' });
  const confirm = button(submitLabel, { kind: 'primary', type: 'submit' });
  const form = el('form', {
    class: 'auth-form',
    onsubmit: async (event) => {
      event.preventDefault();
      error.textContent = '';
      confirm.disabled = true;
      try {
        await submit(Object.fromEntries(new FormData(form)));
        window.dispatchEvent(new Event('issor:signed-in'));
      } catch (failed) {
        error.textContent = failed.message;
        confirm.disabled = false;
      }
    },
  }, el('h1', { text: title }), intro && el('p', { class: 'muted', text: intro }), fields, error, confirm, other);
  const bench = createBench({ states: partStates([], []), view: 'whole', signal, parallax: 1 });
  return el('div', { class: 'work auth' }, bench.host,
    el('main', { class: 'auth-main', id: 'view' },
      el('a', { class: 'brand', href: '#/product' }, icon('mark', 28), el('span', { text: 'ISSOR' })), form),
    bench.free);
}

const next = () => (current().query.next ? `?next=${encodeURIComponent(current().query.next)}` : '');

export async function signIn({ signal }) {
  return page(signal, {
    title: 'Sign in',
    fields: [
      field('E-mail', 'email', { type: 'email', required: true, autocomplete: 'username' }),
      field('Password', 'password', { type: 'password', required: true, autocomplete: 'current-password' }),
    ],
    submitLabel: 'Sign in',
    submit: ({ email, password }) => api.login(email, password),
    other: state.allowRegistration === false
      ? el('p', { class: 'muted', text: 'Accounts are created by your administrator.' })
      : el('p', {}, 'No account yet? ', el('a', { href: `#/register${next()}`, text: 'Create one' })),
  });
}

export async function register({ signal }) {
  return page(signal, {
    title: 'Create an account',
    intro: 'Your name appears next to every decision you record.',
    fields: [
      field('Full name', 'name', { required: true, maxlength: 120, autocomplete: 'name' }),
      field('E-mail', 'email', { type: 'email', required: true, autocomplete: 'username' }),
      field('Password', 'password', { type: 'password', required: true, minlength: 12, autocomplete: 'new-password', hint: 'At least 12 characters.' }),
    ],
    submitLabel: 'Create account',
    submit: ({ name, email, password }) => api.register(name, email, password),
    other: el('p', {}, 'Already registered? ', el('a', { href: `#/sign-in${next()}`, text: 'Sign in' })),
  });
}
