// One description of the illustrative switchboard, shared by the 3D model and the flat drawing, and
// the rule that decides which part of it a requirement belongs to.
//
// The switchboard is a generic two-section assembly. It is a way to navigate requirements, never a
// picture of the equipment being quoted, and the interface says so wherever it appears.

/** Millimetres. x runs left to right, y up from the floor, z from the back to the front. */
export const SIZE = { w: 1600, h: 2200, d: 600, plinth: 100, split: 800 };

export const LAYOUT = {
  busChamber: { x: 0, y: 1840, w: 1600, h: 360 },
  metering: { x: 0, y: 1430, w: 800, h: 400 },
  incomer: { x: 0, y: 820, w: 800, h: 600 },
  cables: { x: 0, y: 110, w: 800, h: 700 },
  feeders: Array.from({ length: 6 }, (_, i) => ({ x: 810, y: 110 + i * 287, w: 550, h: 280 })),
  alley: { x: 1370, y: 110, w: 220, h: 1715 },
  bars: [1915, 1985, 2055, 2125],
};

export const PARTS = {
  busbar: { label: 'Main busbar', holds: 'Rated current, short-time and peak withstand' },
  incomer: { label: 'Incomer and coupler', holds: 'Main breakers and their protection' },
  feeders: { label: 'Outgoing feeders', holds: 'Feeder ratings and protection' },
  supply: { label: 'Supply terminals', holds: 'Voltage, frequency, insulation, fault level' },
  control: { label: 'Control and metering', holds: 'Control supply, meters, communication' },
  barriers: { label: 'Internal separation', holds: 'Form of separation between compartments' },
  enclosure: { label: 'Enclosure', holds: 'Degree of protection, construction, cable entry' },
  nameplate: { label: 'Standards', holds: 'Standards the tender names' },
  site: { label: 'Site conditions', holds: 'Temperature and surroundings' },
  scope: { label: 'Scope, tests, documents', holds: 'Quantities, testing, documentation' },
  general: { label: 'General', holds: 'Not tied to one part' },
};

/** Where a wire meets the cabinet. What concerns the whole assembly meets it at its nameplate. */
export const meets = (part) => ({ site: 'enclosure', scope: 'nameplate', general: 'nameplate' }[part] || part);

/** Parts drawn on the cabinet; the others are listed beside it. */
export const DRAWN = ['busbar', 'incomer', 'feeders', 'supply', 'control', 'barriers', 'enclosure', 'nameplate'];

const BY_EQUIPMENT = [
  [/busbar/i, 'busbar'], [/incom|coupler/i, 'incomer'], [/feeder|outgoing|mccb/i, 'feeders'], [/control|meter/i, 'control'],
];
const BY_PARAMETER = {
  rated_current: 'busbar', short_circuit_withstand: 'busbar', peak_withstand: 'busbar',
  breaking_capacity: 'incomer', rated_voltage: 'supply', rated_frequency: 'supply', insulation_voltage: 'supply',
  impulse_withstand: 'supply', fault_level: 'supply', ip_rating: 'enclosure', form_of_separation: 'barriers',
  ambient_temperature: 'site', quantity: 'scope', applicable_standard: 'nameplate',
};
const BY_CATEGORY = {
  electrical_rating: 'supply', enclosure: 'enclosure', mechanical: 'enclosure', protection: 'feeders',
  standard: 'nameplate', environment: 'site', testing: 'scope', documentation: 'scope', quantity_scope: 'scope',
};

export function partOf(requirement) {
  const named = BY_EQUIPMENT.find(([pattern]) => pattern.test(requirement.equipment || ''));
  if (named) return named[1];
  if (/meter|control system/i.test(requirement.source?.quote || '') && requirement.category === 'equipment_specification') return 'control';
  return BY_PARAMETER[requirement.parameter_key] || BY_CATEGORY[requirement.category] || 'general';
}

/** The part an issue is about: that of its first requirement, or the one its parameter belongs to. */
export function partOfFinding(finding, byId) {
  const first = finding.requirement_ids.map((id) => byId.get(id)).find(Boolean);
  return first ? partOf(first) : BY_PARAMETER[finding.subject] || BY_CATEGORY[finding.subject] || 'general';
}

export const STATE = {
  conflict: { label: 'Conflict open', tone: 'conflict' },
  missing: { label: 'Information missing', tone: 'info' },
  review: { label: 'To review', tone: 'neutral' },
  done: { label: 'Settled', tone: 'verified' },
  none: { label: 'Nothing found', tone: 'neutral' },
};

/** What the project's own requirements and open findings say about each part. */
export function partStates(requirements, findings) {
  const states = Object.fromEntries(Object.keys(PARTS).map((id) => [id, { total: 0, settled: 0, conflicts: 0, missing: 0 }]));
  const byId = new Map();
  for (const r of requirements) {
    const part = states[partOf(r)];
    byId.set(r.id, partOf(r));
    part.total += 1;
    if (r.review_status === 'approved' || r.review_status === 'rejected') part.settled += 1;
  }
  for (const f of findings) {
    if (f.status !== 'open') continue;
    if (f.kind === 'missing') states[BY_PARAMETER[f.subject] || BY_CATEGORY[f.subject] || 'general'].missing += 1;
    if (f.kind === 'conflict') states[byId.get(f.requirement_ids[0]) || BY_PARAMETER[f.subject] || 'general'].conflicts += 1;
  }
  for (const part of Object.values(states)) {
    part.state = part.conflicts ? 'conflict' : part.missing ? 'missing' : !part.total ? 'none'
      : part.settled === part.total ? 'done' : 'review';
  }
  return states;
}
