// Hash router: "#/projects/:id/analysis?req=..." so the server only ever serves index.html.

const routes = [];

export function route(pattern, view) {
  const names = [];
  const source = pattern.replace(/:([a-z]+)/gi, (_, name) => {
    names.push(name);
    return '([^/]+)';
  });
  routes.push({ regex: new RegExp(`^${source}$`), names, view });
}

export function current() {
  const [path, query = ''] = (window.location.hash.replace(/^#/, '') || '/').split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(query)) };
}

/** The view for the current address, or for `at` when given. */
export function match(at) {
  const { path, query } = at ? { path: at, query: {} } : current();
  for (const { regex, names, view } of routes) {
    const found = regex.exec(path);
    if (found) {
      const params = Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(found[i + 1])]));
      return { view, params, query, path };
    }
  }
  return { view: null, params: {}, query, path };
}

export function go(path) {
  window.location.hash = path;
}

/** Update the query without re-rendering the view, so a selected row survives reload and sharing. */
export function setQuery(changes) {
  const { path, query } = current();
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, ...changes })) {
    if (value !== null && value !== undefined && value !== '') next.set(key, value);
  }
  window.history.replaceState(null, '', `#${path}${next.size ? `?${next}` : ''}`);
}
