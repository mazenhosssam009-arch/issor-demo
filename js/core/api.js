// Client for the ISSOR JSON API. The session lives in an HttpOnly cookie that scripts cannot read.

import { recorded } from './recorded.js';

export class ApiError extends Error {
  constructor(status, message, detail) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

function describe(status, detail) {
  if (typeof detail === 'string' && detail) return detail;
  if (Array.isArray(detail)) return detail.map((d) => d.msg).filter(Boolean).join('. ') || 'Some values are not valid.';
  if (detail?.errors?.length) return `${detail.message} ${detail.errors.map((e) => `${e.file}: ${e.error}`).join('. ')}`;
  if (detail && detail.message) return detail.message;
  if (status >= 500) return 'The server could not complete this request. Try again, and check the server log if it repeats.';
  return `The request failed (${status}).`;
}

async function send(method, path, { body, form, params } = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  }
  const url = `/api${path}${query.size ? `?${query}` : ''}`;
  const init = { method, credentials: 'same-origin', headers: {} };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  if (form) init.body = form;

  let response;
  try {
    response = await recorded(method, path, query);
  } catch {
    throw new ApiError(0, 'Cannot reach the ISSOR server. Check that it is running, then retry.', null);
  }
  if (response.ok) return response;

  let detail = null;
  try {
    detail = (await response.json()).detail;
  } catch {
    // Not a JSON error body; the status alone describes the failure.
  }
  if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('issor:signed-out'));
  throw new ApiError(response.status, describe(response.status, detail), detail);
}

async function json(method, path, options) {
  const response = await send(method, path, options);
  return response.status === 204 ? null : response.json();
}

async function download(path, params, fallback) {
  const response = await send('GET', path, { params });
  const header = response.headers.get('Content-Disposition') || '';
  const plain = /filename="([^"]+)"/.exec(header);
  const encoded = /filename\*=UTF-8''([^;]+)/.exec(header);
  const name = encoded ? decodeURIComponent(encoded[1]) : plain ? plain[1] : fallback;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return name;
}

// Page images are rendered on request and never stored by the browser, so a few are kept in memory
// while the engineer moves between requirements on the same pages.
const PAGE_CACHE_SIZE = 16;
const pages = new Map();

function pageImage(documentId, page) {
  const key = `${documentId}/${page}`;
  let entry = pages.get(key);
  if (entry) pages.delete(key);
  else {
    entry = send('GET', `/documents/${documentId}/pages/${page}/image`).then(async (r) => URL.createObjectURL(await r.blob()));
    entry.catch(() => pages.delete(key));
  }
  pages.set(key, entry);
  if (pages.size > PAGE_CACHE_SIZE) {
    const [oldest, value] = pages.entries().next().value;
    pages.delete(oldest);
    value.then((url) => URL.revokeObjectURL(url), () => {});
  }
  return entry;
}

/** Forget page images when the user signs out. */
export function clearPageImages() {
  for (const value of pages.values()) value.then((url) => URL.revokeObjectURL(url), () => {});
  pages.clear();
}

export const api = {
  session: () => json('GET', '/auth/session'),
  changePassword: (current, next) => json('POST', '/auth/change-password', { body: { current_password: current, new_password: next } }),
  login: (email, password) => json('POST', '/auth/login', { body: { email, password } }),
  register: (name, email, password) => json('POST', '/auth/register', { body: { name, email, password } }),
  logout: () => json('POST', '/auth/logout'),
  systemStatus: () => json('GET', '/system/status'),

  workspaces: () => json('GET', '/workspaces'),
  createWorkspace: (name) => json('POST', '/workspaces', { body: { name } }),
  members: (id) => json('GET', `/workspaces/${id}/members`),
  setMember: (id, email, role) => json('POST', `/workspaces/${id}/members`, { body: { email, role } }),
  changeRole: (id, userId, role) => json('PATCH', `/workspaces/${id}/members/${userId}`, { body: { role } }),
  removeMember: (id, userId) => json('DELETE', `/workspaces/${id}/members/${userId}`),

  projects: (workspaceId) => json('GET', `/workspaces/${workspaceId}/projects`),
  activity: (workspaceId, limit) => json('GET', `/workspaces/${workspaceId}/activity`, { params: { limit } }),
  loadSampleProject: (workspaceId) => json('POST', `/workspaces/${workspaceId}/sample-project`),
  addSampleReview: (projectId) => json('POST', `/projects/${projectId}/sample-review`),
  createProject: (workspaceId, data) => json('POST', `/workspaces/${workspaceId}/projects`, { body: data }),
  project: (id) => json('GET', `/projects/${id}`),
  updateProject: (id, data) => json('PATCH', `/projects/${id}`, { body: data }),
  deleteProject: (id) => json('DELETE', `/projects/${id}`),
  history: (id, limit) => json('GET', `/projects/${id}/history`, { params: { limit } }),

  documents: (projectId) => json('GET', `/projects/${projectId}/documents`),
  uploadDocuments: (projectId, files) => {
    const form = new FormData();
    for (const file of files) form.append('files', file, file.name);
    return json('POST', `/projects/${projectId}/documents`, { form });
  },
  document: (id) => json('GET', `/documents/${id}`),
  segments: (id) => json('GET', `/documents/${id}/segments`, { params: { limit: 500 } }),
  reprocess: (id) => json('POST', `/documents/${id}/reprocess`),
  deleteDocument: (id) => json('DELETE', `/documents/${id}`),
  downloadDocument: (id, name) => download(`/documents/${id}/file`, {}, name),
  marks: (id) => json('GET', `/documents/${id}/marks`),
  pageImage,

  requirements: (projectId, params) => json('GET', `/projects/${projectId}/requirements`, { params }),
  requirement: (id) => json('GET', `/requirements/${id}`),
  editRequirement: (id, data) => json('PATCH', `/requirements/${id}`, { body: data }),
  reviewRequirement: (id, data) => json('POST', `/requirements/${id}/review`, { body: data }),
  commentRequirement: (id, body) => json('POST', `/requirements/${id}/comments`, { body: { body } }),

  findings: (projectId, params) => json('GET', `/projects/${projectId}/findings`, { params }),
  resolveFinding: (id, note) => json('POST', `/findings/${id}/resolve`, { body: { note } }),
  decideFinding: (id, data) => json('POST', `/findings/${id}/decide`, { body: data }),
  dismissFinding: (id, note) => json('POST', `/findings/${id}/dismiss`, { body: { note } }),
  reopenFinding: (id) => json('POST', `/findings/${id}/reopen`),

  clarifications: (projectId) => json('GET', `/projects/${projectId}/clarifications`),
  editClarification: (id, data) => json('PATCH', `/clarifications/${id}`, { body: data }),
  approveClarification: (id) => json('POST', `/clarifications/${id}/approve`),
  rejectClarification: (id) => json('POST', `/clarifications/${id}/reject`),

  exportReport: (projectId, format, approvedOnly) =>
    download(`/projects/${projectId}/exports/${format}`, { approved_only: approvedOnly }, `ISSOR_report.${format}`),
};
