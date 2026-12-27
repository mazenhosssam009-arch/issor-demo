// Session state shared by views. Project data is always read from the server, never cached here.

const WORKSPACE_KEY = 'issor.workspace';
const RANK = { viewer: 1, engineer: 2, admin: 3 };

// `demo` is set only by the recorded demo site that scripts/build_demo.py makes; the server never sends it.
export const state = { demo: false, user: null, workspaces: [], workspace: null, status: null };

export function setWorkspaces(list) {
  state.workspaces = list;
  const remembered = window.sessionStorage.getItem(WORKSPACE_KEY);
  state.workspace = list.find((w) => w.id === remembered) || list[0] || null;
}

export function selectWorkspace(id) {
  state.workspace = state.workspaces.find((w) => w.id === id) || state.workspace;
  if (state.workspace) window.sessionStorage.setItem(WORKSPACE_KEY, state.workspace.id);
}

export function can(role, workspaceId = state.workspace?.id) {
  const membership = state.workspaces.find((w) => w.id === workspaceId);
  return Boolean(membership) && RANK[membership.role] >= RANK[role];
}
