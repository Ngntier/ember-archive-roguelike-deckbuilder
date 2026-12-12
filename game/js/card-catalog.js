// card-catalog.js — every spell-page the keeper can draft, plus the relics.
// A card definition is plain data; combat-engine.js interprets the effect
// fields (dmg, block, draw, vuln, weak, poison, strength, ...). Upgraded
// copies read the `up` overrides instead of the base numbers.

export const CARD_TYPES = { attack: 'Attack', skill: 'Skill', power: 'Power' };

export const CARDS = {
  jab:      { name: 'Cinder Jab', cost: 1, type: 'attack', rarity: 'starter', glyph: '✦', hue: 18,
              text: 'Deal 6 damage.', dmg: 6, up: { dmg: 9, text: 'Deal 9 damage.' } },
  ward:     { name: 'Ward Page', cost: 1, type: 'skill', rarity: 'starter', glyph: '🛡', hue: 210,
              text: 'Gain 5 Block.', block: 5, up: { block: 8, text: 'Gain 8 Block.' } },
  kindle:   { name: 'Kindle', cost: 1, type: 'skill', rarity: 'starter', glyph: '🔥', hue: 32,
              text: 'Apply 2 Vulnerable. Draw 1.', vuln: 2, draw: 1, target: true,
              up: { vuln: 3, text: 'Apply 3 Vulnerable. Draw 1.' } },
  breath:   { name: 'Second Breath', cost: 0, type: 'skill', rarity: 'starter', glyph: '🌬', hue: 160,
              text: 'Draw 2 cards. Exhaust.', draw: 2, exhaust: true,
              up: { draw: 3, text: 'Draw 3 cards. Exhaust.' } },

  slash:    { name: 'Margin Slash', cost: 1, type: 'attack', rarity: 'common', glyph: '⚔', hue: 8,
              text: 'Deal 9 damage.', dmg: 9, up: { dmg: 13, text: 'Deal 13 damage.' } },
  twin:     { name: 'Twin Bookmarks', cost: 1, type: 'attack', rarity: 'common', glyph: '🔖', hue: 350,
              text: 'Deal 4 damage twice.', dmg: 4, hits: 2, up: { dmg: 6, text: 'Deal 6 damage twice.' } },
  sweep:    { name: 'Dust Sweep', cost: 1, type: 'attack', rarity: 'common', glyph: '🧹', hue: 45,
              text: 'Deal 5 damage to ALL enemies.', dmg: 5, aoe: true,
              up: { dmg: 8, text: 'Deal 8 damage to ALL enemies.' } },
  bulwark:  { name: 'Bookshelf Bulwark', cost: 2, type: 'skill', rarity: 'common', glyph: '📚', hue: 215,
              text: 'Gain 13 Block.', block: 13, up: { block: 18, text: 'Gain 18 Block.' } },
  shroud:   { name: 'Smoke Shroud', cost: 1, type: 'skill', rarity: 'common', glyph: '🌫', hue: 250,
              text: 'Gain 6 Block. Apply 1 Weak to ALL.', block: 6, weakAll: 1,
              up: { block: 9, text: 'Gain 9 Block. Apply 1 Weak to ALL.' } },
  ink:      { name: 'Bitter Ink', cost: 1, type: 'skill', rarity: 'common', glyph: '🖋', hue: 275,
              text: 'Apply 5 Poison.', poison: 5, target: true,
              up: { poison: 8, text: 'Apply 8 Poison.' } },
  stoke:    { name: 'Stoke the Wick', cost: 1, type: 'power', rarity: 'common', glyph: '🕯', hue: 38,
              text: 'Gain 2 Strength.', strength: 2, up: { strength: 3, text: 'Gain 3 Strength.' } },
  sip:      { name: 'Lantern Oil Sip', cost: 0, type: 'skill', rarity: 'common', glyph: '🏮', hue: 50,
              text: 'Gain 1 Energy. Exhaust.', energy: 1, exhaust: true,
              up: { energy: 2, text: 'Gain 2 Energy. Exhaust.' } },
  parry:    { name: 'Riposte Note', cost: 1, type: 'attack', rarity: 'common', glyph: '↩', hue: 190,
              text: 'Deal 6 damage. Gain 5 Block.', dmg: 6, block: 5,
              up: { dmg: 8, block: 8, text: 'Deal 8 damage. Gain 8 Block.' } },
  glare:    { name: 'Lantern Glare', cost: 1, type: 'skill', rarity: 'common', glyph: '☀', hue: 55,
              text: 'Apply 2 Weak.', weak: 2, target: true,
              up: { weak: 3, text: 'Apply 3 Weak.' } },

  pyre:     { name: 'Pyre Chapter', cost: 2, type: 'attack', rarity: 'uncommon', glyph: '🔥', hue: 14,
              text: 'Deal 16 damage. Apply 1 Vulnerable.', dmg: 16, vuln: 1,
              up: { dmg: 22, text: 'Deal 22 damage. Apply 1 Vulnerable.' } },
  cascade:  { name: 'Falling Shelves', cost: 2, type: 'attack', rarity: 'uncommon', glyph: '🗄', hue: 25,
              text: 'Deal 10 damage to ALL. Gain 6 Block.', dmg: 10, aoe: true, block: 6,
              up: { dmg: 14, block: 9, text: 'Deal 14 damage to ALL. Gain 9 Block.' } },
  footnote: { name: 'Footnote Flurry', cost: 1, type: 'attack', rarity: 'uncommon', glyph: '✎', hue: 330,
              text: 'Deal 3 damage 3 times.', dmg: 3, hits: 3,
              up: { dmg: 4, text: 'Deal 4 damage 3 times.' } },
  marginalia:{ name: 'Marginalia', cost: 1, type: 'skill', rarity: 'uncommon', glyph: '✍', hue: 140,
              text: 'Draw 3 cards. Discard 1 at random.', draw: 3, discardRandom: 1,
              up: { draw: 4, text: 'Draw 4 cards. Discard 1 at random.' } },
  ironbound:{ name: 'Ironbound Cover', cost: 2, type: 'power', rarity: 'uncommon', glyph: '📕', hue: 225,
              text: 'At the start of your turn, gain 4 Block.', plated: 4,
              up: { plated: 6, text: 'At the start of your turn, gain 6 Block.' } },
  siphon:   { name: 'Ink Siphon', cost: 1, type: 'attack', rarity: 'uncommon', glyph: '💧', hue: 290,
              text: 'Deal 7 damage. Heal 3 HP.', dmg: 7, heal: 3,
              up: { dmg: 10, heal: 5, text: 'Deal 10 damage. Heal 5 HP.' } },
  accelerant:{ name: 'Accelerant', cost: 0, type: 'skill', rarity: 'uncommon', glyph: '⚗', hue: 90,
              text: 'Your next Attack deals double damage. Exhaust.', doubleNext: true, exhaust: true,
              up: { cost: 0, text: 'Your next Attack deals TRIPLE damage. Exhaust.', tripleNext: true } },
  barricade:{ name: 'Reading-Room Barricade', cost: 2, type: 'skill', rarity: 'uncommon', glyph: '🚪', hue: 200,
              text: 'Gain 10 Block. Block is not removed next turn.', block: 10, keepBlock: true,
              up: { block: 15, text: 'Gain 15 Block. Block is not removed next turn.' } },
  venom:    { name: 'Venomous Verse', cost: 2, type: 'skill', rarity: 'uncommon', glyph: '🐍', hue: 120,
              text: 'Apply 9 Poison. Draw 1.', poison: 9, draw: 1, target: true,
              up: { poison: 13, text: 'Apply 13 Poison. Draw 1.' } },

  finale:   { name: 'The Burning Finale', cost: 3, type: 'attack', rarity: 'rare', glyph: '🌋', hue: 4,
              text: 'Deal 24 damage to ALL enemies. Exhaust.', dmg: 24, aoe: true, exhaust: true,
              up: { dmg: 32, text: 'Deal 32 damage to ALL enemies. Exhaust.' } },
  colossus: { name: 'Colossus of Ash', cost: 2, type: 'power', rarity: 'rare', glyph: '🗿', hue: 28,
              text: 'Gain 4 Strength. Gain 8 Block.', strength: 4, block: 8,
              up: { strength: 5, block: 12, text: 'Gain 5 Strength. Gain 12 Block.' } },
  hourglass:{ name: 'Borrowed Hour', cost: 1, type: 'skill', rarity: 'rare', glyph: '⌛', hue: 265,
              text: 'Gain 2 Energy. Draw 2. Exhaust.', energy: 2, draw: 2, exhaust: true,
              up: { energy: 3, text: 'Gain 3 Energy. Draw 2. Exhaust.' } },
  requiem:  { name: 'Requiem in Ash', cost: 2, type: 'attack', rarity: 'rare', glyph: '🎻', hue: 310,
              text: 'Deal 8 damage. +4 per Vulnerable on target.', dmg: 8, vulnBonus: 4,
              up: { dmg: 11, vulnBonus: 6, text: 'Deal 11 damage. +6 per Vulnerable on target.' } },
  phoenix:  { name: 'Phoenix Bookmark', cost: 1, type: 'power', rarity: 'rare', glyph: '🦚', hue: 42,
              text: 'Heal 4 HP at the start of your turn.', regen: 4,
              up: { regen: 6, text: 'Heal 6 HP at the start of your turn.' } },
  masterkey:{ name: 'Master Key', cost: 0, type: 'skill', rarity: 'rare', glyph: '🗝', hue: 48,
              text: 'Draw 2. Gain 1 Energy. Exhaust.', draw: 2, energy: 1, exhaust: true,
              up: { draw: 3, text: 'Draw 3. Gain 1 Energy. Exhaust.' } },
};

export const STARTER_DECK = ['jab', 'jab', 'jab', 'jab', 'ward', 'ward', 'ward', 'ward', 'kindle', 'breath'];

export const RELICS = {
  bookmark:  { name: 'Brass Bookmark', glyph: '🔖', text: 'Start each combat with 6 Block.' },
  oilflask:  { name: 'Bottomless Oil Flask', glyph: '🏮', text: 'Gain 1 extra Energy on turn 1.' },
  quill:     { name: 'Quill of Sparks', glyph: '🪶', text: 'Your first Attack each combat deals +4.' },
  teacup:    { name: 'Chipped Teacup', glyph: '🍵', text: 'Heal 5 HP after every combat.' },
  spectacles:{ name: 'Ember Spectacles', glyph: '👓', text: 'Draw 1 extra card on turn 1.' },
  coinpurse: { name: 'Moth-Eaten Purse', glyph: '👛', text: 'Gain 40% more gold.' },
  anchor:    { name: 'Paperweight Anchor', glyph: '⚓', text: 'Start each combat with 1 Strength.' },
  bell:      { name: 'Drowned Bell', glyph: '🔔', text: 'Enemies start combat with 1 Vulnerable.' },
};

let instanceSeq = 0;
export function makeCard(id, upgraded = false) {
  instanceSeq += 1;
  return { uid: instanceSeq, id, upgraded };
}

// Merge a definition with its upgrade overrides for display and play.
export function cardView(card) {
  const def = CARDS[card.id];
  if (!card.upgraded || !def.up) return { ...def, upgraded: false };
  return { ...def, ...def.up, upgraded: true };
}

export function rewardPool() {
  return Object.keys(CARDS).filter((id) => CARDS[id].rarity !== 'starter');
}

export function rollRewardChoices(rng, count = 3) {
  const pool = rewardPool();
  const picks = [];
  while (picks.length < count && pool.length > 0) {
    const roll = rng();
    const want = roll < 0.12 ? 'rare' : roll < 0.45 ? 'uncommon' : 'common';
    const tier = pool.filter((id) => CARDS[id].rarity === want && !picks.includes(id));
    const from = tier.length ? tier : pool.filter((id) => !picks.includes(id));
    picks.push(from[Math.floor(rng() * from.length)]);
  }
  return picks;
}
