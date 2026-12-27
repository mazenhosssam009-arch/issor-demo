// Stands in for the server on the demo site. It hands back what the real ISSOR answered for the
// fictional sample tender when scripts/build_demo.py recorded it, and refuses everything else.

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
let files = null;

export async function recorded(method, path, query) {
  if (method !== 'GET') return reply({ detail: 'This is a look-only demo. Nothing can be changed or uploaded here.' }, 403);
  files ??= fetch('recorded/files.json').then((r) => r.json());
  const file = (await files)[query.has('approved_only') ? `${path}?approved_only=${query.get('approved_only')}` : path];
  const found = await fetch(file ? file.file : `recorded${path}.json`);
  if (!found.ok) return reply({ detail: 'This part of ISSOR is not in the demo.' }, 404);
  if (file) return new Response(await found.blob(), { headers: file.name ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}` } : {} });

  let data = await found.json();
  if (Array.isArray(data)) {
    for (const key of ['kind', 'status']) if (query.has(key)) data = data.filter((item) => item[key] === query.get(key));
    if (query.has('limit')) data = data.slice(0, Number(query.get('limit')));
  }
  return reply(data);
}
