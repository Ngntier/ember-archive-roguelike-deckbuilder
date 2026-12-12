// combat-engine.js — the arithmetic of a fight: damage through Block,
// Vulnerable/Weak multipliers, Poison ticks, drawing through the discard
// pile. Pure helpers over plain state objects; main.js owns the flow.

import { shuffle } from './map-generator.js';

export function makeFighter(hp) {
  return { hp, maxHp: hp, block: 0, strength: 0, vuln: 0, weak: 0, poison: 0 };
}

// Deal `amount` to a fighter. Returns { dealt, blocked } for floating text.
export function dealDamage(target, amount) {
  let dmg = Math.max(0, Math.round(amount));
  if (target.vuln > 0) dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(target.block, dmg);
  target.block -= blocked;
  const dealt = dmg - blocked;
  target.hp = Math.max(0, target.hp - dealt);
  return { dealt, blocked, total: dmg };
}

export function attackDamage(base, attacker, multiplier = 1) {
  let dmg = (base + attacker.strength) * multiplier;
  if (attacker.weak > 0) dmg = Math.floor(dmg * 0.75);
  return Math.max(0, Math.round(dmg));
}

export function tickPoison(fighter) {
  if (fighter.poison <= 0 || fighter.hp <= 0) return 0;
  const dealt = Math.min(fighter.hp, fighter.poison);
  fighter.hp -= dealt;
  fighter.poison = Math.max(0, fighter.poison - 1);
  return dealt;
}

export function decayStatuses(fighter) {
  if (fighter.vuln > 0) fighter.vuln -= 1;
  if (fighter.weak > 0) fighter.weak -= 1;
}

export function drawCards(combat, count, rng) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (combat.hand.length >= 10) break;
    if (combat.drawPile.length === 0) {
      if (combat.discardPile.length === 0) break;
      combat.drawPile = shuffle(combat.discardPile, rng);
      combat.discardPile = [];
    }
    const card = combat.drawPile.pop();
    combat.hand.push(card);
    drawn.push(card);
  }
  return drawn;
}

export function livingEnemies(combat) {
  return combat.enemies.filter((e) => e.hp > 0);
}

export function statusPills(fighter) {
  const pills = [];
  if (fighter.block > 0) pills.push({ glyph: '🛡', label: `${fighter.block} Block`, cls: 'st-block' });
  if (fighter.strength > 0) pills.push({ glyph: '💪', label: `+${fighter.strength} Strength`, cls: 'st-str' });
  if (fighter.vuln > 0) pills.push({ glyph: '🎯', label: `${fighter.vuln} Vulnerable`, cls: 'st-vuln' });
  if (fighter.weak > 0) pills.push({ glyph: '🥀', label: `${fighter.weak} Weak`, cls: 'st-weak' });
  if (fighter.poison > 0) pills.push({ glyph: '☠', label: `${fighter.poison} Poison`, cls: 'st-poison' });
  return pills;
}
