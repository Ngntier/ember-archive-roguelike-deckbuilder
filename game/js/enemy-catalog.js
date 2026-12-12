// enemy-catalog.js — the ink-creatures of the drowned archive and the moves
// they telegraph. Each move becomes next turn's intent pill, so the player
// always plans against a known threat: attack, multi-hit, guard, buff, hex.

export const ENEMIES = {
  imp:      { name: 'Ink Imp', glyph: '👺', hp: [24, 30], tint: '#7c4dff', scale: 0.82,
              moves: [ { kind: 'attack', amount: 7, label: 'Scratch' },
                       { kind: 'attack', amount: 4, hits: 2, label: 'Double Scratch' },
                       { kind: 'buff', amount: 2, label: 'Sharpen Quills' } ] },
  moth:     { name: 'Lamp Moth', glyph: '🦋', hp: [20, 26], tint: '#ffb74d', scale: 0.78,
              moves: [ { kind: 'attack', amount: 6, label: 'Wing Buffet' },
                       { kind: 'hex', weak: 1, label: 'Dazzle' },
                       { kind: 'attack', amount: 10, label: 'Dive' } ] },
  wraith:   { name: 'Paper Wraith', glyph: '👻', hp: [30, 38], tint: '#b0bec5', scale: 0.95,
              moves: [ { kind: 'attack', amount: 9, label: 'Paper Cut' },
                       { kind: 'guard', amount: 10, label: 'Fold Shield' },
                       { kind: 'hex', vuln: 1, label: 'Mark Page' } ] },
  mold:     { name: 'Mold Knight', glyph: '🍄', hp: [42, 50], tint: '#66bb6a', scale: 1.0,
              moves: [ { kind: 'attack', amount: 11, label: 'Rusty Swing' },
                       { kind: 'guard', amount: 14, label: 'Spore Wall' },
                       { kind: 'attack', amount: 6, hits: 2, label: 'Twin Chop' } ] },
  scribe:   { name: 'Drowned Scribe', glyph: '🧟', hp: [34, 42], tint: '#4db6ac', scale: 0.95,
              moves: [ { kind: 'hex', poison: 3, label: 'Poison Ink' },
                       { kind: 'attack', amount: 8, label: 'Quill Stab' },
                       { kind: 'buff', amount: 2, label: 'Rewrite Self' } ] },
  gargoyle: { name: 'Shelf Gargoyle', glyph: '🗿', hp: [52, 62], tint: '#90a4ae', scale: 1.08,
              moves: [ { kind: 'attack', amount: 14, label: 'Stone Slam' },
                       { kind: 'guard', amount: 16, label: 'Petrify' },
                       { kind: 'attack', amount: 5, hits: 3, label: 'Debris Rain' } ] },
  librarian:{ name: 'The Pale Librarian', glyph: '🧙', hp: [78, 86], tint: '#ce93d8', scale: 1.12, elite: true,
              moves: [ { kind: 'attack', amount: 13, label: 'Silence!' },
                       { kind: 'hex', weak: 2, label: 'Shushing Hex' },
                       { kind: 'attack', amount: 7, hits: 2, label: 'Catalogue Blows' },
                       { kind: 'buff', amount: 3, label: 'Shelve Power' } ] },
  binder:   { name: 'The Bookbinder', glyph: '🦑', hp: [88, 96], tint: '#ef5350', scale: 1.15, elite: true,
              moves: [ { kind: 'attack', amount: 16, label: 'Press Crush' },
                       { kind: 'guard', amount: 18, label: 'Iron Binding' },
                       { kind: 'hex', vuln: 2, label: 'Stitch Mark' } ] },
  index:    { name: 'THE DROWNED INDEX', glyph: '📖', hp: [150, 150], tint: '#ffd54f', scale: 1.35, boss: true,
              moves: [ { kind: 'attack', amount: 15, label: 'Chapter Slam' },
                       { kind: 'attack', amount: 6, hits: 3, label: 'Index of Blades' },
                       { kind: 'guard', amount: 22, label: 'Close the Cover' },
                       { kind: 'buff', amount: 3, label: 'Rewrite the Ending' },
                       { kind: 'hex', weak: 2, vuln: 1, label: 'Footnote of Doom' } ] },
};

export const NORMAL_GROUPS = [
  ['imp', 'imp'], ['imp', 'moth'], ['wraith'], ['moth', 'moth', 'imp'],
  ['mold'], ['scribe', 'imp'], ['wraith', 'moth'], ['gargoyle'],
  ['mold', 'scribe'], ['wraith', 'wraith'], ['gargoyle', 'moth'], ['scribe', 'scribe'],
];
export const ELITE_GROUPS = [['librarian'], ['binder'], ['librarian', 'imp'], ['binder', 'moth']];

export function spawnEnemy(id, rng, floorScale = 0) {
  const def = ENEMIES[id];
  const hp = Math.round(def.hp[0] + rng() * (def.hp[1] - def.hp[0]) + floorScale);
  return {
    id, name: def.name, glyph: def.glyph, tint: def.tint, scale: def.scale,
    boss: !!def.boss, elite: !!def.elite,
    hp, maxHp: hp, block: 0, strength: 0,
    vuln: 0, weak: 0, poison: 0,
    moveIndex: Math.floor(rng() * def.moves.length),
    intent: null, flash: 0, dead: false,
  };
}

export function chooseIntent(enemy, rng) {
  const moves = ENEMIES[enemy.id].moves;
  // Avoid repeating the same guard/buff forever; attacks may repeat.
  let next = Math.floor(rng() * moves.length);
  if (moves[next].kind !== 'attack' && next === enemy.moveIndex) next = (next + 1) % moves.length;
  enemy.moveIndex = next;
  enemy.intent = moves[next];
  return enemy.intent;
}

export function intentLabel(enemy) {
  const m = enemy.intent;
  if (!m) return '…';
  const str = enemy.strength;
  if (m.kind === 'attack') {
    let per = m.amount + str;
    if (enemy.weak > 0) per = Math.floor(per * 0.75);
    return m.hits ? `⚔ ${per}×${m.hits}` : `⚔ ${per}`;
  }
  if (m.kind === 'guard') return `🛡 ${m.amount}`;
  if (m.kind === 'buff') return `⬆ +${m.amount} STR`;
  if (m.kind === 'hex') return '☠ Hex';
  return m.label;
}

export function intentDetail(enemy) {
  const m = enemy.intent;
  if (!m) return '';
  if (m.kind === 'attack') return `${m.label} — will attack`;
  if (m.kind === 'guard') return `${m.label} — will gain Block`;
  if (m.kind === 'buff') return `${m.label} — will gain Strength`;
  const bits = [];
  if (m.weak) bits.push(`${m.weak} Weak`);
  if (m.vuln) bits.push(`${m.vuln} Vulnerable`);
  if (m.poison) bits.push(`${m.poison} Poison`);
  return `${m.label} — applies ${bits.join(' + ')}`;
}
