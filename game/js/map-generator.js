// map-generator.js — seeded randomness and the branching stair map.
// A run is 11 floors of rooms (combat / elite / rest / shop / event) that
// converge on the boss at the top; every seed grows a different road.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const NODE_KINDS = {
  combat: { glyph: '⚔', label: 'Combat', color: '#ef5350' },
  elite:  { glyph: '💀', label: 'Elite', color: '#ab47bc' },
  rest:   { glyph: '🔥', label: 'Rest', color: '#ffb74d' },
  shop:   { glyph: '🪙', label: 'Shop', color: '#ffd54f' },
  event:  { glyph: '❓', label: 'Mystery', color: '#4db6ac' },
  boss:   { glyph: '👑', label: 'BOSS', color: '#ff7043' },
};

const FLOORS = 11;

function kindForFloor(floor, rng) {
  if (floor === 0) return 'combat';
  if (floor === FLOORS - 2) return rng() < 0.6 ? 'rest' : 'shop'; // breather before the boss
  const roll = rng();
  if (floor >= 3 && roll < 0.16) return 'elite';
  if (roll < 0.30) return 'event';
  if (roll < 0.42) return 'rest';
  if (roll < 0.54) return 'shop';
  return 'combat';
}

// Returns { floors: [[node,...],...], boss } — node: {id,floor,col,kind,x,y,next:[ids]}
export function generateMap(rng) {
  const floors = [];
  let seq = 0;
  for (let f = 0; f < FLOORS - 1; f++) {
    const count = f === 0 ? 3 : 3 + (rng() < 0.45 ? 1 : 0);
    const row = [];
    for (let c = 0; c < count; c++) {
      seq += 1;
      row.push({
        id: `n${seq}`, floor: f, col: c, kind: kindForFloor(f, rng),
        x: count === 1 ? 0.5 : 0.16 + (0.68 * c) / (count - 1) + (rng() - 0.5) * 0.05,
        next: [], visited: false,
      });
    }
    floors.push(row);
  }
  const boss = { id: 'boss', floor: FLOORS - 1, col: 0, kind: 'boss', x: 0.5, next: [], visited: false };
  floors.push([boss]);

  // Wire each room to 1–2 rooms on the floor above (nearest columns first),
  // then guarantee every room above has at least one road leading into it.
  for (let f = 0; f < floors.length - 1; f++) {
    const row = floors[f];
    const above = floors[f + 1];
    for (const node of row) {
      const sorted = [...above].sort((a, b) => Math.abs(a.x - node.x) - Math.abs(b.x - node.x));
      node.next.push(sorted[0].id);
      if (above.length > 1 && rng() < 0.55) {
        const second = sorted.find((n) => !node.next.includes(n.id));
        if (second) node.next.push(second.id);
      }
    }
    for (const up of above) {
      if (!row.some((n) => n.next.includes(up.id))) {
        const nearest = [...row].sort((a, b) => Math.abs(a.x - up.x) - Math.abs(b.x - up.x))[0];
        nearest.next.push(up.id);
      }
    }
  }
  return { floors, boss };
}

export function findNode(map, id) {
  for (const row of map.floors) for (const node of row) if (node.id === id) return node;
  return null;
}
