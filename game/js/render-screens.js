// render-screens.js — HTML builders for cards, fighters, intent pills, the
// branching map and the top bar. Pure string templates; main.js wires the
// clicks and owns all state.

import { cardView, RELICS } from './card-catalog.js';
import { intentLabel, intentDetail } from './enemy-catalog.js';
import { NODE_KINDS } from './map-generator.js';
import { statusPills } from './combat-engine.js';

export function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function cardHtml(card, opts = {}) {
  const v = cardView(card);
  const cls = ['card', `rarity-${v.rarity}`, opts.size || '',
    v.upgraded ? 'upgraded' : '', opts.selected ? 'selected' : '',
    opts.unaffordable ? 'unaffordable' : '', opts.pickable ? 'pickable' : ''].join(' ');
  const key = opts.keyHint ? `<span class="card-key">${opts.keyHint}</span>` : '';
  return `<div class="${cls}" style="--hue:${v.hue}" data-uid="${card.uid}" title="${esc(v.name)}">
    <div class="cost">${v.cost}</div>
    <div class="card-name">${esc(v.name)}${v.upgraded ? ' +' : ''}</div>
    <div class="card-art">${v.glyph}</div>
    <div class="card-type">${v.type}</div>
    <div class="card-text">${esc(v.text)}</div>${key}</div>`;
}

export function statusRowHtml(fighter, extra = []) {
  const pills = [...statusPills(fighter), ...extra];
  if (!pills.length) return '<div class="status-row"></div>';
  return `<div class="status-row">${pills.map((p) =>
    `<span class="status-pill ${p.cls}">${p.glyph} ${esc(p.label)}</span>`).join('')}</div>`;
}

function hpBarHtml(fighter, isPlayer) {
  const pct = Math.max(0, Math.round((fighter.hp / fighter.maxHp) * 100));
  const block = fighter.block > 0 ? `<div class="block-badge" title="Block">🛡${fighter.block}</div>` : '';
  return `<div style="position:relative">${block}
    <div class="hp-bar"><div class="hp-fill ${isPlayer ? 'player' : ''}" style="width:${pct}%"></div>
    <div class="hp-text">❤ ${fighter.hp} / ${fighter.maxHp}</div></div></div>`;
}

export function playerHtml(run, combat) {
  const extra = [];
  if (combat.plated > 0) extra.push({ glyph: '📕', label: `+${combat.plated} Block/turn`, cls: 'st-block' });
  if (combat.regen > 0) extra.push({ glyph: '🦚', label: `Heal ${combat.regen}/turn`, cls: 'st-poison' });
  if (combat.doubleNext > 1) extra.push({ glyph: '⚗', label: `Next Attack ×${combat.doubleNext}`, cls: 'st-str' });
  return `<div class="fighter-art" id="player-art">🧙‍♂️</div>
    <div class="fighter-name">🏮 The Lantern-Keeper</div>
    ${hpBarHtml({ hp: run.hp, maxHp: run.maxHp, block: combat.player.block }, true)}
    ${statusRowHtml(combat.player, extra)}`;
}

export function enemyHtml(enemy, index, targetable) {
  const intent = enemy.intent;
  const kindCls = intent ? `intent-${intent.kind}` : '';
  const intentHtml = enemy.hp > 0 && intent
    ? `<div class="intent ${kindCls}"><span class="intent-main">${esc(intentLabel(enemy))}</span>
       <span class="intent-sub">${esc(intentDetail(enemy))}</span></div>` : '';
  return `<div class="enemy ${targetable ? 'targetable' : ''} ${enemy.hp <= 0 ? 'dead' : ''} ${enemy.flash ? 'hit-flash' : ''}"
      data-enemy="${index}" title="${esc(enemy.name)}">
    ${intentHtml}
    <div class="fighter-art" style="font-size:${Math.round(118 * enemy.scale)}px">${enemy.glyph}</div>
    <div class="fighter-name" style="color:${enemy.tint}">${esc(enemy.name)}</div>
    ${hpBarHtml(enemy, false)}
    ${statusRowHtml(enemy)}
  </div>`;
}

export function topBarHtml(run) {
  const relics = run.relics.map((id) =>
    `<div class="relic-chip" title="${esc(RELICS[id].name)} — ${esc(RELICS[id].text)}">${RELICS[id].glyph}</div>`).join('');
  return `<span class="brand">🏮 EMBER ARCHIVE</span>
    <span class="stat hp">❤ ${run.hp}/${run.maxHp}</span>
    <span class="stat gold">🪙 ${run.gold} gold</span>
    <span class="stat floor">🗺 Floor ${run.floor + 1} / 11</span>
    <span class="stat">🂠 Deck ${run.deck.length}</span>
    <div id="relic-row">${relics}</div>
    <button class="bar-btn" id="btn-deck">View Deck</button>
    <button class="bar-btn" id="btn-map">Map</button>
    <button class="bar-btn" id="btn-sound">${run.muted ? '🔇 Sound' : '🔊 Sound'}</button>`;
}

// The branching stair: floors climb bottom→top into the boss room.
export function mapHtml(run) {
  const W = 1280, H = 560, topPad = 48, botPad = 46;
  const floors = run.map.floors;
  const yFor = (f) => H - botPad - (f / (floors.length - 1)) * (H - topPad - botPad);
  const pos = new Map();
  for (const row of floors) for (const n of row) pos.set(n.id, { x: n.x * W, y: yFor(n.floor) });
  let edges = '';
  for (const row of floors) for (const n of row) for (const nextId of n.next) {
    const a = pos.get(n.id), b = pos.get(nextId);
    const live = run.available.includes(nextId) && (run.currentId === n.id || run.currentId === null);
    edges += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"
      stroke="${live ? '#ffd54f' : 'rgba(128,203,196,.34)'}" stroke-width="${live ? 4.5 : 2.5}"
      stroke-dasharray="${live ? 'none' : '7 6'}" stroke-linecap="round"/>`;
  }
  let nodes = '';
  for (const row of floors) for (const n of row) {
    const p = pos.get(n.id);
    const kind = NODE_KINDS[n.kind];
    const cls = ['map-node', n.kind === 'boss' ? 'boss-node' : '',
      n.visited ? 'visited' : '', run.currentId === n.id ? 'current' : '',
      run.available.includes(n.id) ? 'available' : ''].join(' ');
    const labelled = n.kind === 'boss' || run.available.includes(n.id) || run.currentId === n.id;
    nodes += `<div class="${cls}" data-node="${n.id}" style="left:${p.x}px;top:${p.y}px;border-color:${kind.color}"
      title="${kind.label}">${kind.glyph}${labelled ? `<span class="node-label">${kind.label}</span>` : ''}</div>`;
  }
  return `<svg id="map-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${edges}</svg>${nodes}`;
}

export function mapLegendHtml() {
  const rows = Object.values(NODE_KINDS).map((k) => `${k.glyph} ${k.label}`).join('<br>');
  return `<b>THE DROWNED STAIR</b><br>${rows}<br>✨ Glowing rooms are reachable`;
}
