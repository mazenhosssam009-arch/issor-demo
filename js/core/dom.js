// DOM helper. Text always goes through text nodes, never innerHTML, so document names,
// quotes and requirement text coming from tender files cannot inject markup.

export function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'checked') node.checked = true;
    else if (key === 'style') Object.assign(node.style, value);
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  append(node, children);
  // Set after children exist, so a <select> can match one of its options.
  if (props && props.value !== undefined && props.value !== null) node.value = props.value;
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';

export function svg(tag, attributes, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, String(value));
  }
  return append(node, children);
}

export function append(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function fill(node, ...children) {
  node.replaceChildren();
  return append(node, children);
}

/** Text with every occurrence of `needle` wrapped in <mark>. Whitespace differences are tolerated. */
export function highlighted(text, needle) {
  const words = (needle || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { nodes: [text], found: false };
  const pattern = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  const match = new RegExp(pattern, 'i').exec(text);
  if (!match) return { nodes: [text], found: false };
  const end = match.index + match[0].length;
  return {
    nodes: [text.slice(0, match.index), el('mark', { class: 'hit', text: match[0] }), text.slice(end)],
    found: true,
  };
}
