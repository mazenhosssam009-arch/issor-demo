// Front elevation of the illustrative switchboard with its doors removed, drawn from the same
// dimensions as the 3D model. It is the version shown when 3D is unavailable or not wanted.

import { svg } from '../core/dom.js';
import { LAYOUT, PARTS, SIZE } from './parts.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);

/** @param {{states?: object, selected?: string, onselect?: (id: string) => void, dimensions?: boolean}} options */
export function elevation({ states = {}, selected, onselect, dimensions = true } = {}) {
  const Y = (y) => SIZE.h - y;
  const rect = (b, attributes = {}, inset = 0) => svg('rect', {
    x: b.x + inset, y: Y(b.y + b.h) + inset, width: b.w - inset * 2, height: b.h - inset * 2, ...attributes,
  });
  const line = (x1, y1, x2, y2, attributes = {}) => svg('line', { x1, y1: Y(y1), x2, y2: Y(y2), ...attributes });

  const part = (id, ...shapes) => {
    const state = states[id]?.state;
    const group = svg('g', {
      class: `part${selected === id ? ' selected' : ''}`, 'data-part': id, 'data-state': state,
      ...(onselect ? { tabindex: 0, role: 'button', 'aria-label': PARTS[id].label, 'aria-pressed': String(selected === id) } : {}),
    }, svg('title', { text: PARTS[id].label }), shapes);
    if (onselect) {
      group.addEventListener('click', () => onselect(id));
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onselect(id); }
      });
    }
    return group;
  };

  const { incomer, metering, cables, feeders, alley, bars } = LAYOUT;
  const enclosure = part('enclosure',
    rect({ x: 0, y: 0, w: SIZE.w, h: SIZE.plinth }, { class: 'plinth' }),
    rect({ x: 0, y: SIZE.plinth, w: SIZE.w, h: SIZE.h - SIZE.plinth }, { class: 'shell' }),
    line(SIZE.split, SIZE.plinth, SIZE.split, SIZE.h, { class: 'edge' }));

  const barriers = part('barriers',
    [metering.y, incomer.y].map((y) => rect({ x: 14, y: y - 12, w: SIZE.split - 28, h: 12 }, { class: 'fillable' })),
    feeders.slice(1).map((f) => rect({ x: f.x, y: f.y - 7, w: f.w, h: 9 }, { class: 'fillable' })),
    rect({ x: 14, y: 1828, w: SIZE.w - 28, h: 12 }, { class: 'fillable' }));

  const busbar = part('busbar',
    bars.map((y) => rect({ x: 40, y: y - 20, w: SIZE.w - 80, h: 40 }, { class: 'copper fillable' })),
    [200, 800, 1400].map((x) => rect({ x: x - 16, y: 1880, w: 32, h: 280 }, { class: 'insulator' })));

  const cx = incomer.x + incomer.w / 2;
  const breaker = { x: cx - 230, y: incomer.y + 70, w: 460, h: 460 };
  const incoming = part('incomer',
    rect(breaker, { class: 'device fillable' }),
    rect({ x: breaker.x + 60, y: breaker.y + 170, w: 200, h: 210 }, { class: 'detail' }),
    rect({ x: breaker.x + 300, y: breaker.y + 260, w: 100, h: 120 }, { class: 'detail' }),
    svg('circle', { cx: breaker.x + 320, cy: Y(breaker.y + 200), r: 20, class: 'detail' }),
    svg('circle', { cx: breaker.x + 380, cy: Y(breaker.y + 200), r: 20, class: 'detail' }),
    range(3).map((i) => rect({ x: breaker.x + 95 + i * 110, y: breaker.y + breaker.h, w: 50, h: 440 }, { class: 'riser' })));

  const control = part('control',
    rect({ x: 60, y: metering.y + 60, w: 210, h: 210 }, { class: 'device fillable' }),
    rect({ x: 85, y: metering.y + 130, w: 160, h: 110 }, { class: 'detail' }),
    range(3).map((i) => svg('circle', { cx: 350 + i * 70, cy: Y(metering.y + 230), r: 20, class: 'detail' })),
    range(9).map((i) => rect({ x: 330 + i * 38, y: metering.y + 70, w: 30, h: 80 }, { class: 'device fillable' })));

  const supply = part('supply',
    range(4).map((i) => rect({ x: 170 + i * 130, y: cables.y + 470, w: 70, h: 110 }, { class: 'copper fillable' })),
    range(4).map((i) => rect({ x: 182 + i * 130, y: cables.y, w: 46, h: 470 }, { class: 'cable' })));

  const outgoing = part('feeders', feeders.map((f) => [
    rect({ x: f.x + 110, y: f.y + 45, w: 270, h: 185 }, { class: 'device fillable' }),
    rect({ x: f.x + 205, y: f.y + 95, w: 80, h: 85 }, { class: 'detail' }),
    range(3).map((i) => line(f.x + 380, f.y + 95 + i * 42, alley.x + 40 + i * 50, f.y + 95 + i * 42, { class: 'wire' })),
  ]), range(3).map((i) => line(alley.x + 40 + i * 50, alley.y, alley.x + 40 + i * 50, feeders[5].y + 95 + i * 42, { class: 'wire' })));

  const nameplate = part('nameplate',
    rect({ x: 560, y: cables.y + 610, w: 190, h: 70 }, { class: 'plate fillable' }),
    range(3).map((i) => line(580, cables.y + 662 - i * 18, 580 + [150, 110, 130][i], cables.y + 662 - i * 18, { class: 'edge' })));

  const measure = dimensions && svg('g', { class: 'dimension', 'aria-hidden': 'true' },
    line(-90, 0, -90, SIZE.h), line(-120, 0, -20, 0), line(-120, SIZE.h, -20, SIZE.h),
    svg('text', { x: -110, y: SIZE.h / 2, transform: `rotate(-90 -110 ${SIZE.h / 2})`, 'text-anchor': 'middle', text: `${SIZE.h}` }),
    line(0, -90, SIZE.w, -90), line(0, -20, 0, -120), line(SIZE.w, -20, SIZE.w, -120),
    svg('text', { x: SIZE.w / 2, y: SIZE.h + 160, 'text-anchor': 'middle', text: `${SIZE.w}` }));

  return svg('svg', {
    class: 'elevation', viewBox: dimensions ? `-170 -40 ${SIZE.w + 200} ${SIZE.h + 230}` : `-20 -20 ${SIZE.w + 40} ${SIZE.h + 40}`,
    role: onselect ? 'group' : 'img', 'aria-label': 'Illustrative front view of a switchboard with the doors removed',
  }, enclosure, barriers, busbar, incoming, control, supply, outgoing, nameplate, measure);
}
