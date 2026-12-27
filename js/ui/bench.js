// The workbench: the switchboard in the middle of a screen, with wires that tie its components to
// whatever stands beside it, such as the sentence in the tender that specifies them.
//
// The 3D cabinet is loaded after the screen is usable. Without WebGL the flat drawing takes its place
// and everything else, wires included, works the same.

import { el, fill, svg } from '../core/dom.js';
import { elevation } from '../cabinet/elevation.js';

const RADIUS = 9;

/** A wire with square, rounded bends: out of the component, along the gutter, into its target. */
function route(from, to, gutter) {
  const way = Math.sign(to.y - from.y) || 1;
  const r = Math.min(RADIUS, Math.abs(to.y - from.y) / 2, Math.abs(gutter - from.x) / 2, Math.abs(to.x - gutter));
  const [a, b] = [Math.sign(gutter - from.x) || 1, Math.sign(to.x - gutter) || 1];
  return `M${from.x} ${from.y}H${gutter - a * r}Q${gutter} ${from.y} ${gutter} ${from.y + way * r}V${to.y - way * r}Q${gutter} ${to.y} ${gutter + b * r} ${to.y}H${to.x}`;
}

/**
 * @param {{states: object, view?: string, signal: AbortSignal, onselect?: Function, onhover?: Function, parallax?: number, turnable?: boolean}} options
 */
export function createBench({ states, view = 'whole', signal, onselect, onhover, parallax = 0, turnable = true }) {
  const host = el('div', { class: 'work-stage' });
  const free = el('div', { class: 'work-free' });
  const wires = svg('svg', { class: 'wires', 'aria-hidden': 'true' });
  let stage = null;
  let drawing = null;
  let list = [];
  let current = { states, view, lit: null };

  const anchor = (part) => {
    if (stage) return stage.anchor(part);
    const node = drawing?.querySelector(`[data-part="${part}"] .fillable, [data-part="${part}"] .shell`);
    if (!node) return null;
    const [box, base] = [node.getBoundingClientRect(), host.getBoundingClientRect()];
    return { x: box.left + box.width / 2 - base.left, y: box.top + Math.min(box.height / 2, 40) - base.top };
  };

  function lay() {
    if (!host.isConnected || !list.length) return;
    const base = host.getBoundingClientRect();
    for (const wire of list) {
      const target = wire.target();
      const from = target && anchor(wire.part);
      const box = target?.getBoundingClientRect();
      const frame = target?.closest('[data-frame]')?.getBoundingClientRect();
      const y = box && box.top + box.height / 2;
      const hidden = !from || !box?.width || (frame && (y < frame.top + 2 || y > frame.bottom - 2));
      wire.group.style.opacity = hidden ? 0 : 1;
      if (hidden) continue;
      const edge = frame || box;
      const right = edge.left - base.left > from.x;
      const to = { x: (right ? Math.max(box.left, edge.left) : Math.min(box.right, edge.right)) - base.left, y: y - base.top };
      const gutter = (right ? edge.left - base.left - 20 : edge.right - base.left + 20) + (wire.lane || 0) * (right ? -1 : 1);
      wire.path.setAttribute('d', route(from, to, gutter));
      wire.start.setAttribute('cx', from.x);
      wire.start.setAttribute('cy', from.y);
      wire.end.setAttribute('cx', to.x);
      wire.end.setAttribute('cy', to.y);
    }
  }

  function insets() {
    const [a, b] = [host.getBoundingClientRect(), free.getBoundingClientRect()];
    if (!b.width || !b.height) return {};
    return { left: b.left - a.left, right: a.right - b.right, top: b.top - a.top, bottom: a.bottom - b.bottom };
  }

  function drawFlat() {
    stage = null;
    drawing = elevation({ states: current.states, onselect, dimensions: false });
    drawing.addEventListener('pointerover', (event) => onhover?.(event.target.closest('.part')?.dataset.part || null));
    drawing.addEventListener('pointerleave', () => onhover?.(null));
    const place = insets();
    fill(host, el('div', { class: 'work-drawing', style: Object.fromEntries(Object.entries(place).map(([k, v]) => [k, `${v}px`])) }, drawing));
    lay();
  }

  async function begin() {
    try {
      const { theStage } = await import('../cabinet/stage.js');
      if (signal.aborted) return;
      const next = theStage();
      next.mount(host, { insets: insets(), onselect, onhover, onframe: lay, onlost: drawFlat, parallax, turnable });
      stage = next;
      signal.addEventListener('abort', () => next.release(host), { once: true });
      stage.setStates(current.states);
      stage.focus(current.view);
      stage.light(current.lit);
    } catch (error) {
      if (signal.aborted) return;
      console.info('3D is unavailable here, so the flat drawing is shown:', error.message);
      drawFlat();
    }
  }

  const sizes = new ResizeObserver(() => { if (stage) stage.setInsets(insets()); else if (drawing) drawFlat(); lay(); });
  sizes.observe(host);
  sizes.observe(free);
  document.addEventListener('scroll', lay, { capture: true, passive: true, signal });
  signal.addEventListener('abort', () => sizes.disconnect(), { once: true });
  // Wait until the screen is in the page, so the cabinet knows where it stands.
  requestAnimationFrame(function ready() {
    if (signal.aborted) return;
    if (host.isConnected) begin(); else requestAnimationFrame(ready);
  });

  return {
    host, free, wires, lay,
    /** The free space moved without changing its size. */
    place() { stage?.setInsets(insets()); lay(); },
    focus(next) { current.view = next; stage?.focus(next); },
    light(part) {
      current.lit = part;
      stage?.light(part);
      drawing?.querySelectorAll('.part').forEach((n) => n.classList.toggle('hover', n.dataset.part === part));
    },
    setStates(next) {
      current.states = next;
      if (stage) stage.setStates(next); else if (drawing) drawFlat();
    },
    /** Replace the wires. Each is { part, target: () => Element, tone, lane, quiet }. */
    connect(next) {
      list = next.map((wire) => {
        const path = svg('path', { class: 'wire', pathLength: 1 });
        const start = svg('circle', { class: 'wire-start', r: 5 });
        const end = svg('circle', { class: 'wire-end', r: 3.5 });
        return { ...wire, path, start, end, group: svg('g', { class: `wire-group wire-${wire.tone || 'marker'}`, 'data-part': wire.part }, path, start, end) };
      });
      wires.replaceChildren(...list.map((w) => w.group));
      lay();
    },
  };
}
