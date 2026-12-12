// main.js — Ember Archive game flow: title → branching map → turn-based
// card combat (energy, hand, intents) → rewards, shop, rest, events → boss.
// Owns all mutable run/combat state and every click/keyboard handler.

import { CARDS, RELICS, STARTER_DECK, makeCard, cardView, rollRewardChoices } from './card-catalog.js';
import { NORMAL_GROUPS, ELITE_GROUPS, spawnEnemy, chooseIntent } from './enemy-catalog.js';
import { makeRng, shuffle, generateMap, findNode } from './map-generator.js';
import { makeFighter, dealDamage, attackDamage, tickPoison, decayStatuses, drawCards, livingEnemies } from './combat-engine.js';
import { cardHtml, playerHtml, enemyHtml, topBarHtml, mapHtml, esc } from './render-screens.js';
import { sfx, setMuted } from './sound-synth.js';

const app = document.getElementById('app');
const topbar = document.getElementById('topbar');
const overlay = document.getElementById('deck-overlay');
const toastEl = document.getElementById('toast');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let run = null;      // persistent run state (hp, gold, deck, relics, map)
let combat = null;   // current fight, or null between rooms
let screen = 'title';
let floaters = [];
let floaterSeq = 0;

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2200);
}

function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  document.getElementById('stage').style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);

// ---------------------------------------------------------------- run setup
function newRun(seed) {
  const rng = makeRng(seed);
  run = {
    seed, rng, hp: 75, maxHp: 75, gold: 60,
    deck: STARTER_DECK.map((id) => makeCard(id)),
    relics: [], map: generateMap(rng),
    currentId: null, floor: 0, muted: false,
    available: [], pending: null, stats: { kills: 0, combats: 0, cardsPlayed: 0 },
  };
  run.available = run.map.floors[0].map((n) => n.id);
  combat = null;
  screen = 'map';
  render();
}

function advanceFrom(node) {
  run.currentId = node.id;
  run.floor = node.floor;
  node.visited = true;
  run.available = [...node.next];
  screen = 'map';
  combat = null;
  render();
}

function enterNode(id) {
  const node = findNode(run.map, id);
  if (!node || !run.available.includes(id)) return;
  run.currentId = id;
  run.floor = node.floor;
  node.visited = true;
  run.available = [...node.next];
  if (node.kind === 'combat' || node.kind === 'elite' || node.kind === 'boss') startCombat(node);
  else if (node.kind === 'shop') openShop(node);
  else if (node.kind === 'rest') { screen = 'rest'; run.pending = { node }; render(); }
  else openEvent(node);
}

// ------------------------------------------------------------------- combat
function pickGroup(kind) {
  if (kind === 'boss') return ['index'];
  if (kind === 'elite') return ELITE_GROUPS[Math.floor(run.rng() * ELITE_GROUPS.length)];
  const reach = Math.min(NORMAL_GROUPS.length, 4 + run.floor);
  return NORMAL_GROUPS[Math.floor(run.rng() * reach)];
}

function startCombat(node) {
  const scale = Math.floor(run.floor * 1.6);
  const enemies = pickGroup(node.kind).map((id) => spawnEnemy(id, run.rng, node.kind === 'boss' ? 0 : scale));
  combat = {
    node, kind: node.kind, enemies,
    player: makeFighter(run.hp),
    drawPile: shuffle(run.deck, run.rng), hand: [], discardPile: [], exhaustPile: [],
    energy: 3, maxEnergy: 3, turn: 0, selectedUid: null, busy: false,
    plated: 0, regen: 0, doubleNext: 1, keepBlock: false, firstAttackUsed: false,
    log: node.kind === 'boss' ? '👑 <b>THE DROWNED INDEX</b> opens its cover…' : 'Enemies approach — read their <b>intents</b>, then play your pages!',
  };
  combat.player.maxHp = run.maxHp;
  if (run.relics.includes('bookmark')) combat.player.block += 6;
  if (run.relics.includes('anchor')) combat.player.strength += 1;
  if (run.relics.includes('bell')) enemies.forEach((e) => { e.vuln += 1; });
  enemies.forEach((e) => chooseIntent(e, run.rng));
  run.stats.combats += 1;
  screen = 'combat';
  startPlayerTurn(true);
}

function startPlayerTurn(first = false) {
  combat.turn += 1;
  if (!combat.keepBlock) combat.player.block = first ? combat.player.block : 0;
  combat.keepBlock = false;
  combat.energy = combat.maxEnergy + (first && run.relics.includes('oilflask') ? 1 : 0);
  if (combat.plated > 0) combat.player.block += combat.plated;
  if (combat.regen > 0) healPlayer(combat.regen);
  const poison = tickPoison(combat.player);
  if (poison > 0) addFloater(18, 38, `☠ -${poison}`, '');
  syncHp();
  const drawCount = 5 + (first && run.relics.includes('spectacles') ? 1 : 0);
  drawCards(combat, drawCount, run.rng);
  combat.selectedUid = null;
  if (!first) combat.log = `Turn ${combat.turn} — <b>your move</b>. Energy refilled, 5 pages drawn.`;
  sfx.draw();
  render();
  if (run.hp <= 0) defeat();
}

function syncHp() { run.hp = Math.max(0, combat.player.hp); }
function healPlayer(amount) {
  combat.player.hp = Math.min(run.maxHp, combat.player.hp + amount);
  syncHp();
}

function addFloater(xPct, yPct, text, cls) {
  floaterSeq += 1;
  const f = { id: floaterSeq, xPct, yPct, text, cls };
  floaters.push(f);
  setTimeout(() => {
    floaters = floaters.filter((x) => x.id !== f.id);
    const el = document.getElementById(`float-${f.id}`);
    if (el) el.remove();
  }, 1100);
}

function enemyFloater(index, text, cls) {
  const total = combat.enemies.length;
  addFloater(88 - (total - 1 - index) * 17, 34, text, cls);
}

function needsTarget(view) {
  return !view.aoe && (view.type === 'attack' || view.target);
}

function clickCard(uid) {
  if (!combat || combat.busy || screen !== 'combat') return;
  const card = combat.hand.find((c) => c.uid === uid);
  if (!card) return;
  const view = cardView(card);
  if (view.cost > combat.energy) { toast(`Not enough Energy — ${view.name} costs ${view.cost} ⚡`); return; }
  if (needsTarget(view)) {
    combat.selectedUid = combat.selectedUid === uid ? null : uid;
    sfx.select();
    if (combat.selectedUid) combat.log = `<b>${esc(view.name)}</b> ready — click an enemy to strike!`;
    render();
  } else {
    playCard(card, null);
  }
}

function clickEnemy(index) {
  if (!combat || combat.busy || combat.selectedUid == null) return;
  const card = combat.hand.find((c) => c.uid === combat.selectedUid);
  const enemy = combat.enemies[index];
  if (card && enemy && enemy.hp > 0) playCard(card, enemy);
}

function hitEnemy(enemy, base, multiplier = 1) {
  const index = combat.enemies.indexOf(enemy);
  let dmg = attackDamage(base, combat.player, multiplier);
  if (!combat.firstAttackUsed && run.relics.includes('quill')) dmg += 4;
  combat.firstAttackUsed = true;
  const res = dealDamage(enemy, dmg);
  enemy.flash = 1;
  setTimeout(() => { enemy.flash = 0; }, 420);
  if (res.dealt > 0) enemyFloater(index, `-${res.dealt}`, '');
  if (res.blocked > 0) enemyFloater(index, `🛡 ${res.blocked}`, 'blocked');
  if (res.total >= 18) sfx.heavyHit(); else sfx.hit();
  return res;
}

function playCard(card, target) {
  const view = cardView(card);
  combat.energy -= view.cost;
  combat.hand = combat.hand.filter((c) => c.uid !== card.uid);
  combat.selectedUid = null;
  run.stats.cardsPlayed += 1;
  sfx.playCard();
  const targets = view.aoe ? livingEnemies(combat) : target ? [target] : [];
  let logBits = [];

  if (view.dmg) {
    const mult = view.type === 'attack' ? combat.doubleNext : 1;
    if (view.type === 'attack') combat.doubleNext = 1;
    for (const t of targets) {
      const hits = view.hits || 1;
      for (let h = 0; h < hits && t.hp > 0; h++) {
        const bonus = view.vulnBonus ? view.vulnBonus * t.vuln : 0;
        const res = hitEnemy(t, view.dmg + bonus, mult);
        logBits.push(`${t.name} takes ${res.total}`);
      }
    }
  }
  for (const t of targets) {
    if (view.vuln) { t.vuln += view.vuln; logBits.push(`${t.name} +${view.vuln} Vulnerable 🎯`); }
    if (view.weak) { t.weak += view.weak; logBits.push(`${t.name} +${view.weak} Weak 🥀`); }
    if (view.poison) { t.poison += view.poison; logBits.push(`${t.name} +${view.poison} Poison ☠`); }
  }
  if (view.weakAll) livingEnemies(combat).forEach((e) => { e.weak += view.weakAll; });
  if (view.block) { combat.player.block += view.block; sfx.block(); logBits.push(`+${view.block} Block 🛡`); }
  if (view.strength) { combat.player.strength += view.strength; logBits.push(`+${view.strength} Strength 💪`); }
  if (view.plated) combat.plated += view.plated;
  if (view.regen) combat.regen += view.regen;
  if (view.energy) { combat.energy += view.energy; logBits.push(`+${view.energy} Energy ⚡`); }
  if (view.heal) { healPlayer(view.heal); addFloater(18, 36, `+${view.heal} ❤`, 'good'); }
  if (view.doubleNext) combat.doubleNext = 2;
  if (view.tripleNext) combat.doubleNext = 3;
  if (view.keepBlock) combat.keepBlock = true;
  if (view.draw) drawCards(combat, view.draw, run.rng);
  if (view.discardRandom && combat.hand.length) {
    const i = Math.floor(run.rng() * combat.hand.length);
    combat.discardPile.push(combat.hand.splice(i, 1)[0]);
  }
  if (view.type === 'power' || view.exhaust) combat.exhaustPile.push(card);
  else combat.discardPile.push(card);

  combat.log = `<b>${esc(view.name)}</b>${logBits.length ? ' — ' + esc(logBits.join(' · ')) : ''}`;
  syncHp();
  render();
  checkVictory();
}

async function endTurn() {
  if (!combat || combat.busy || screen !== 'combat') return;
  combat.busy = true;
  combat.selectedUid = null;
  combat.discardPile.push(...combat.hand);
  combat.hand = [];
  decayStatuses(combat.player);
  sfx.endTurn();
  combat.log = 'Enemy turn — their <b>intents</b> resolve…';
  render();
  await sleep(620);

  for (const enemy of combat.enemies) {
    if (enemy.hp <= 0) continue;
    const poison = tickPoison(enemy);
    if (poison > 0) { enemyFloater(combat.enemies.indexOf(enemy), `☠ -${poison}`, ''); render(); await sleep(480); }
    if (enemy.hp <= 0) { run.stats.kills += 1; continue; }
    enemy.block = 0;
    const move = enemy.intent;
    if (move.kind === 'attack') {
      const hits = move.hits || 1;
      for (let h = 0; h < hits; h++) {
        const dmg = attackDamage(move.amount, enemy);
        const res = dealDamage(combat.player, dmg);
        if (res.dealt > 0) { addFloater(18, 36, `-${res.dealt}`, ''); sfx.hurt(); }
        if (res.blocked > 0) { addFloater(18, 44, `🛡 ${res.blocked}`, 'blocked'); sfx.block(); }
        combat.log = `<b>${esc(enemy.name)}</b> uses ${esc(move.label)} — ${res.total} damage${res.blocked ? ` (${res.blocked} blocked)` : ''}!`;
        syncHp(); render(); await sleep(560);
        if (run.hp <= 0) { defeat(); return; }
      }
    } else if (move.kind === 'guard') {
      enemy.block += move.amount;
      combat.log = `<b>${esc(enemy.name)}</b> uses ${esc(move.label)} — gains ${move.amount} Block 🛡.`;
      sfx.block(); render(); await sleep(520);
    } else if (move.kind === 'buff') {
      enemy.strength += move.amount;
      combat.log = `<b>${esc(enemy.name)}</b> uses ${esc(move.label)} — +${move.amount} Strength 💪!`;
      render(); await sleep(520);
    } else if (move.kind === 'hex') {
      if (move.weak) combat.player.weak += move.weak;
      if (move.vuln) combat.player.vuln += move.vuln;
      if (move.poison) combat.player.poison += move.poison;
      combat.log = `<b>${esc(enemy.name)}</b> casts ${esc(move.label)} on you!`;
      sfx.hurt(); render(); await sleep(560);
    }
    decayStatuses(enemy);
    chooseIntent(enemy, run.rng);
  }
  combat.busy = false;
  if (checkVictory()) return;
  startPlayerTurn();
}

function checkVictory() {
  if (!combat || livingEnemies(combat).length > 0) return false;
  run.stats.kills += combat.enemies.length;
  if (combat.kind === 'boss') { screen = 'victory'; sfx.victory(); render(); return true; }
  const base = combat.kind === 'elite' ? 55 : 22;
  let gold = base + Math.floor(run.rng() * 18);
  if (run.relics.includes('coinpurse')) gold = Math.round(gold * 1.4);
  run.gold += gold;
  if (run.relics.includes('teacup')) run.hp = Math.min(run.maxHp, run.hp + 5);
  let relic = null;
  if (combat.kind === 'elite') {
    const unowned = Object.keys(RELICS).filter((id) => !run.relics.includes(id));
    if (unowned.length) { relic = unowned[Math.floor(run.rng() * unowned.length)]; run.relics.push(relic); }
  }
  run.pending = { node: combat.node, gold, relic, choices: rollRewardChoices(run.rng) };
  screen = 'reward';
  sfx.coin();
  render();
  return true;
}

function defeat() {
  screen = 'defeat';
  sfx.defeat();
  render();
}

// ------------------------------------------------------- shop / rest / event
function openShop(node) {
  const cards = rollRewardChoices(run.rng, 4).map((id) => ({
    id, price: CARDS[id].rarity === 'rare' ? 150 : CARDS[id].rarity === 'uncommon' ? 95 : 55, sold: false,
  }));
  const unowned = Object.keys(RELICS).filter((id) => !run.relics.includes(id));
  const relic = unowned.length ? { id: unowned[Math.floor(run.rng() * unowned.length)], price: 160, sold: false } : null;
  run.pending = { node, cards, relic, removePrice: 75, removed: false };
  screen = 'shop';
  render();
}

const EVENTS = [
  { title: '📜 The Whispering Shelf', text: 'A shelf of unsorted letters whispers your name. One envelope glows amber; another smells of rain and old coins.',
    choices: [
      { label: 'Open the amber envelope — gain a random card', apply() {
          const id = rollRewardChoices(run.rng, 1)[0];
          run.deck.push(makeCard(id)); return `You draft ${CARDS[id].name} into your deck!`; } },
      { label: 'Take the rainy envelope — gain 70 gold', apply() { run.gold += 70; return '+70 gold 🪙'; } },
    ] },
  { title: '🕯 The Candle Shrine', text: 'A shrine of a hundred candles, one unlit. The plaque reads: "A flame for a flame. A page for a page."',
    choices: [
      { label: 'Light it with your warmth — lose 6 HP, upgrade a random card', apply() {
          run.hp = Math.max(1, run.hp - 6);
          const plain = run.deck.filter((c) => !c.upgraded);
          if (plain.length) { const c = plain[Math.floor(run.rng() * plain.length)]; c.upgraded = true;
            return `${CARDS[c.id].name} is upgraded +!`; }
          return 'The flame takes your warmth and gives nothing.'; } },
      { label: 'Rest in its glow — heal 14 HP', apply() {
          run.hp = Math.min(run.maxHp, run.hp + 14); return 'You heal 14 HP ❤'; } },
    ] },
  { title: '🎲 The Moth Gambler', text: 'A moth in a waistcoat shuffles three cups. "Double your coin, keeper, or feed my collection."',
    choices: [
      { label: 'Bet 40 gold — 55% to win 90', apply() {
          if (run.gold < 40) return 'You cannot cover the bet.';
          run.gold -= 40;
          if (run.rng() < 0.55) { run.gold += 90; return 'The moth bows. +90 gold 🪙'; }
          return 'Empty cup. The moth giggles.'; } },
      { label: 'Walk away', apply() { return 'The moth tips its tiny hat.'; } },
    ] },
  { title: '🌊 The Flooded Vault', text: 'Black water laps at a vault door. Something golden glints below; something else moves.',
    choices: [
      { label: 'Dive for it — gain a relic, lose 9 HP', apply() {
          run.hp = Math.max(1, run.hp - 9);
          const unowned = Object.keys(RELICS).filter((id) => !run.relics.includes(id));
          if (unowned.length) { const id = unowned[Math.floor(run.rng() * unowned.length)];
            run.relics.push(id); return `You surface clutching the ${RELICS[id].name}!`; }
          run.gold += 60; return 'Only coins down there. +60 gold.'; } },
      { label: 'Leave it drowned', apply() { return 'The water keeps its secret.'; } },
    ] },
];

function openEvent(node) {
  run.pending = { node, event: EVENTS[Math.floor(run.rng() * EVENTS.length)], result: null };
  screen = 'event';
  render();
}

// ------------------------------------------------------------------ screens
function render() {
  topbar.innerHTML = run ? topBarHtml(run) : '<span class="brand">🏮 EMBER ARCHIVE</span>';
  bindTopBar();
  if (screen === 'title') renderTitle();
  else if (screen === 'map') renderMap();
  else if (screen === 'combat') renderCombat();
  else if (screen === 'reward') renderReward();
  else if (screen === 'shop') renderShop();
  else if (screen === 'rest') renderRest();
  else if (screen === 'event') renderEvent();
  else if (screen === 'victory' || screen === 'defeat') renderEnd();
}

function bindTopBar() {
  const deckBtn = document.getElementById('btn-deck');
  if (deckBtn) deckBtn.onclick = () => showDeckOverlay(false);
  const mapBtn = document.getElementById('btn-map');
  if (mapBtn) mapBtn.onclick = () => { if (screen !== 'map' && run) showMapOverlay(); };
  const soundBtn = document.getElementById('btn-sound');
  if (soundBtn) soundBtn.onclick = () => { run.muted = !run.muted; setMuted(run.muted); render(); };
}

function renderTitle() {
  app.innerHTML = `<div class="screen" id="title-screen">
    <div class="title-lantern">🏮</div>
    <div class="big-title">EMBER ARCHIVE</div>
    <p class="subtitle">A roguelike deckbuilder — climb the drowned library, burn the Index.</p>
    <div class="title-rules">
      <div><b>⚡ Energy &amp; Hand</b>Draw 5 pages a turn. Spend 3 Energy wisely — unplayed pages are discarded.</div>
      <div><b>👁 Read Intents</b>Every enemy telegraphs its next move. Block the slam, punish the buff.</div>
      <div><b>🗺 Branching Stair</b>Pick your road: elites for relics, shops, rests — the Boss waits at the top.</div>
    </div>
    <button class="btn" id="btn-start">▶ &nbsp;Begin the Climb</button>
    <p class="hint-line">Mouse: click a card, then click its target &nbsp;·&nbsp; Keys: 1–9 play · E end turn · D deck · M map</p>
  </div>`;
  document.getElementById('btn-start').onclick = () => { sfx.upgrade(); newRun((Math.random() * 1e9) | 0); };
}

function renderMap() {
  app.innerHTML = `<div class="screen">
    <div class="screen-head"><h2>🗺 THE DROWNED STAIR — MAP OF ROOMS</h2>
      <p>Choose a <b style="color:#ffd54f">glowing room</b>: ⚔ Combat · 💀 Elite (relic) · 🔥 Rest · 🪙 Shop · ❓ Mystery — every road ends at <b style="color:#ffab91">👑 BOSS</b></p></div>
    <div id="map-wrap">${mapHtml(run)}</div>
  </div>`;
  app.querySelectorAll('.map-node.available').forEach((el) => {
    el.onclick = () => { sfx.select(); enterNode(el.dataset.node); };
  });
}

function renderCombat() {
  const hand = combat.hand;
  const fan = hand.map((card, i) => {
    const view = cardView(card);
    const rot = (i - (hand.length - 1) / 2) * 3.2;
    const lift = Math.abs(i - (hand.length - 1) / 2) * 7;
    return `<div style="transform:rotate(${rot}deg) translateY(${lift}px)">${cardHtml(card, {
      selected: combat.selectedUid === card.uid,
      unaffordable: view.cost > combat.energy, keyHint: String(i + 1) })}</div>`;
  }).join('');
  const targetable = combat.selectedUid != null;
  app.innerHTML = `<div class="screen">
    <div id="arena">
      <div id="arena-floor"></div>
      <div id="combat-log">${combat.log}</div>
      <div id="player-side">${playerHtml(run, combat)}</div>
      <div id="enemy-side">${combat.enemies.map((e, i) => enemyHtml(e, i, targetable && e.hp > 0)).join('')}</div>
      ${floaters.map((f) => `<div class="float-num ${f.cls}" id="float-${f.id}" style="left:${f.xPct}%;top:${f.yPct}%">${esc(f.text)}</div>`).join('')}
      <div id="turn-banner"></div>
    </div>
    <div id="combat-bottom">
      <div id="energy-orb">
        <div id="energy-ball" class="${combat.energy === 0 ? 'empty' : ''}">⚡${combat.energy}/${combat.maxEnergy}</div>
        <div id="energy-label">ENERGY</div>
      </div>
      <div class="pile"><div class="pile-stack">🂠</div><div class="pile-label">DECK · ${combat.drawPile.length}</div></div>
      <div id="hand">${fan || '<p class="hint-line" style="padding-bottom:90px">Hand empty — end your turn (E)</p>'}</div>
      <div class="pile discard"><div class="pile-stack">${combat.discardPile.length}</div><div class="pile-label">DISCARD</div></div>
      <div id="end-turn-wrap"><button class="btn" id="end-turn" ${combat.busy ? 'disabled' : ''}>END TURN<small>press E · enemy intents resolve</small></button></div>
    </div>
  </div>`;
  app.querySelectorAll('#hand .card').forEach((el) => { el.onclick = () => clickCard(Number(el.dataset.uid)); });
  app.querySelectorAll('.enemy').forEach((el) => { el.onclick = () => clickEnemy(Number(el.dataset.enemy)); });
  document.getElementById('end-turn').onclick = endTurn;
}

function renderReward() {
  const p = run.pending;
  const relicHtml = p.relic ? `<div class="reward-gold">${RELICS[p.relic].glyph} Relic claimed: ${esc(RELICS[p.relic].name)} — ${esc(RELICS[p.relic].text)}</div>` : '';
  app.innerHTML = `<div class="screen">
    <div class="screen-head"><h2>🏆 VICTORY!</h2><p>The ink settles. Choose <b>1 card</b> to add to your deck (${run.deck.length} pages).</p></div>
    <div class="center-stage">
      <div class="reward-gold">🪙 +${p.gold} gold looted</div>${relicHtml}
      <div class="choice-row">${p.choices.map((id) => cardHtml(makeCard(id), { size: 'big', pickable: true })).join('')}</div>
      <button class="btn ghost" id="btn-skip">Skip — keep the deck lean</button>
    </div></div>`;
  app.querySelectorAll('.card').forEach((el, i) => {
    el.onclick = () => {
      run.deck.push(makeCard(p.choices[i]));
      sfx.upgrade(); toast(`${CARDS[p.choices[i]].name} added to your deck 🂠`);
      advanceFrom(p.node);
    };
  });
  document.getElementById('btn-skip').onclick = () => advanceFrom(p.node);
}

function renderShop() {
  const p = run.pending;
  const cards = p.cards.map((offer, i) => offer.sold
    ? `<div><div class="service-card panel"><div class="svc-glyph">✔</div><h3>Sold</h3></div><div class="price-tag">—</div></div>`
    : `<div>${cardHtml(makeCard(offer.id), { size: 'big', pickable: true })}
       <div class="price-tag">🪙 ${offer.price} gold</div></div>`).join('');
  const relic = p.relic && !p.relic.sold
    ? `<div><div class="service-card panel"><div class="svc-glyph">${RELICS[p.relic.id].glyph}</div>
       <h3>${esc(RELICS[p.relic.id].name)}</h3><p>${esc(RELICS[p.relic.id].text)}</p>
       <button class="btn" id="buy-relic">Buy</button></div>
       <div class="price-tag">🪙 ${p.relic.price} gold</div></div>` : '';
  app.innerHTML = `<div class="screen">
    <div class="screen-head"><h2>🪙 THE MOTH MERCHANT</h2>
      <p>"Pages for coin, keeper." &nbsp;You hold <b style="color:#ffd54f">🪙 ${run.gold} gold</b> · Deck ${run.deck.length} pages</p></div>
    <div class="center-stage">
      <div class="shop-grid">${cards}${relic}
        <div><div class="service-card panel"><div class="svc-glyph">✂</div><h3>Thin the Deck</h3>
          <p>Remove 1 card forever. A lean deck draws its best pages.</p>
          <button class="btn ghost" id="buy-remove" ${p.removed ? 'disabled' : ''}>${p.removed ? 'Done' : 'Remove a card'}</button></div>
          <div class="price-tag">🪙 ${p.removePrice} gold</div></div>
      </div>
      <button class="btn" id="btn-leave">Leave the shop →</button>
    </div></div>`;
  const unsold = p.cards.filter((o) => !o.sold);
  app.querySelectorAll('.card').forEach((el, i) => {
    el.onclick = () => {
      const offer = unsold[i];
      if (!offer) return;
      if (run.gold < offer.price) { toast('Not enough gold 🪙'); return; }
      run.gold -= offer.price; offer.sold = true;
      run.deck.push(makeCard(offer.id));
      sfx.coin(); toast(`${CARDS[offer.id].name} added to your deck!`);
      render();
    };
  });
  const relicBtn = document.getElementById('buy-relic');
  if (relicBtn) relicBtn.onclick = () => {
    if (run.gold < p.relic.price) { toast('Not enough gold 🪙'); return; }
    run.gold -= p.relic.price; p.relic.sold = true;
    run.relics.push(p.relic.id); sfx.coin(); render();
  };
  document.getElementById('buy-remove').onclick = () => {
    if (run.gold < p.removePrice) { toast('Not enough gold 🪙'); return; }
    showDeckOverlay(true);
  };
  document.getElementById('btn-leave').onclick = () => advanceFrom(p.node);
}

function renderRest() {
  const heal = Math.round(run.maxHp * 0.3);
  app.innerHTML = `<div class="screen">
    <div class="screen-head"><h2>🔥 LANTERN REST</h2><p>A dry alcove, a steady flame. Choose one:</p></div>
    <div class="center-stage"><div class="choice-row">
      <div class="service-card panel" style="width:300px;min-height:300px">
        <div class="svc-glyph">❤</div><h3>Rest &amp; Mend</h3>
        <p>Heal ${heal} HP (30% of max).<br>Now at ${run.hp}/${run.maxHp} HP.</p>
        <button class="btn" id="rest-heal">Heal ${heal} HP</button></div>
      <div class="service-card panel" style="width:300px;min-height:300px">
        <div class="svc-glyph">⬆</div><h3>Annotate a Page</h3>
        <p>Upgrade 1 card in your deck forever — bigger numbers, same cost.</p>
        <button class="btn" id="rest-upgrade">Upgrade a card</button></div>
    </div></div></div>`;
  document.getElementById('rest-heal').onclick = () => {
    run.hp = Math.min(run.maxHp, run.hp + heal);
    sfx.upgrade(); toast(`Healed to ${run.hp}/${run.maxHp} HP ❤`);
    advanceFrom(run.pending.node);
  };
  document.getElementById('rest-upgrade').onclick = () => showDeckOverlay('upgrade');
}

function renderEvent() {
  const p = run.pending;
  const body = p.result
    ? `<p class="event-text">${esc(p.result)}</p><button class="btn" id="event-go">Continue →</button>`
    : `<p class="event-text">${esc(p.event.text)}</p>
       <div class="choice-row" style="flex-direction:column;gap:16px">
       ${p.event.choices.map((c, i) => `<button class="btn ghost" data-choice="${i}" style="min-width:560px">${esc(c.label)}</button>`).join('')}
       </div>`;
  app.innerHTML = `<div class="screen">
    <div class="screen-head"><h2>${esc(p.event.title)}</h2></div>
    <div class="center-stage">${body}</div></div>`;
  app.querySelectorAll('[data-choice]').forEach((el) => {
    el.onclick = () => { p.result = p.event.choices[Number(el.dataset.choice)].apply(); sfx.coin(); render(); };
  });
  const go = document.getElementById('event-go');
  if (go) go.onclick = () => advanceFrom(p.node);
}

function renderEnd() {
  const won = screen === 'victory';
  app.innerHTML = `<div class="screen" id="title-screen">
    <div class="title-lantern">${won ? '🌅' : '🕯'}</div>
    <div class="big-title" style="font-size:52px">${won ? 'THE ARCHIVE BURNS BRIGHT' : 'THE LANTERN GOES OUT'}</div>
    <p class="subtitle">${won
      ? 'The Drowned Index closes forever. Dawn pours through the reading room.'
      : `Your pages scatter on floor ${run.floor + 1}. The archive keeps them.`}</p>
    <div class="end-stats">
      <div class="panel"><b>${run.floor + 1}/11</b>Floors climbed</div>
      <div class="panel"><b>${run.deck.length}</b>Cards in deck</div>
      <div class="panel"><b>${run.relics.length}</b>Relics held</div>
      <div class="panel"><b>${run.stats.cardsPlayed}</b>Cards played</div>
      <div class="panel"><b>🪙 ${run.gold}</b>Gold</div>
    </div>
    <button class="btn" id="btn-again">↻ &nbsp;New Run (fresh seed)</button>
  </div>`;
  document.getElementById('btn-again').onclick = () => newRun((Math.random() * 1e9) | 0);
}

// ------------------------------------------------------------------ overlay
function showDeckOverlay(mode) {
  const title = mode === 'upgrade' ? '⬆ Choose a card to UPGRADE'
    : mode === true ? '✂ Choose a card to REMOVE (75 gold)'
    : `🂠 Your Deck — ${run.deck.length} pages`;
  const sorted = [...run.deck].sort((a, b) => CARDS[a.id].name.localeCompare(CARDS[b.id].name));
  overlay.innerHTML = `<h2 style="font-size:34px;color:#ffe082;letter-spacing:2px">${title}</h2>
    <div id="deck-grid">${sorted.map((c) => cardHtml(c, { size: 'mini', pickable: !!mode })).join('')}</div>
    <button class="btn ghost" id="overlay-close">Close (Esc)</button>`;
  overlay.classList.remove('hidden');
  document.getElementById('overlay-close').onclick = () => overlay.classList.add('hidden');
  if (mode) {
    overlay.querySelectorAll('.card').forEach((el) => {
      el.onclick = () => {
        const card = run.deck.find((c) => c.uid === Number(el.dataset.uid));
        if (!card) return;
        if (mode === 'upgrade') {
          if (card.upgraded) { toast('Already upgraded +'); return; }
          card.upgraded = true;
          overlay.classList.add('hidden');
          sfx.upgrade(); toast(`${CARDS[card.id].name} upgraded +!`);
          advanceFrom(run.pending.node);
        } else {
          run.gold -= run.pending.removePrice;
          run.pending.removed = true;
          run.deck = run.deck.filter((c) => c.uid !== card.uid);
          overlay.classList.add('hidden');
          sfx.coin(); toast(`${CARDS[card.id].name} removed from your deck ✂`);
          render();
        }
      };
    });
  }
}

function showMapOverlay() {
  overlay.innerHTML = `<h2 style="font-size:32px;color:#ffe082;letter-spacing:2px">🗺 THE DROWNED STAIR</h2>
    <div style="position:relative;width:1180px;height:520px">${mapHtml(run)}</div>
    <button class="btn ghost" id="overlay-close">Close (Esc)</button>`;
  overlay.classList.remove('hidden');
  document.getElementById('overlay-close').onclick = () => overlay.classList.add('hidden');
}

// ------------------------------------------------------------------ input
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!overlay.classList.contains('hidden')) overlay.classList.add('hidden');
    else if (combat) { combat.selectedUid = null; render(); }
    return;
  }
  if (!run) return;
  if (e.key === 'd' || e.key === 'D') showDeckOverlay(false);
  if (e.key === 'm' || e.key === 'M') { if (screen !== 'map') showMapOverlay(); }
  if (screen !== 'combat' || !combat) return;
  if (e.key === 'e' || e.key === 'E' || e.key === ' ') { e.preventDefault(); endTurn(); }
  const n = Number(e.key);
  if (n >= 1 && n <= combat.hand.length) clickCard(combat.hand[n - 1].uid);
});

// ------------------------------------------------- showcase / screenshot aid
// ?shot=cover|map|reward|boss drops into a rich mid-run moment (same code
// paths as real play) so the game can be photographed at its best.
function showcase(mode) {
  newRun(20261212);
  run.hp = 58; run.gold = 187; run.floor = 5;
  run.relics = ['bookmark', 'quill', 'spectacles', 'teacup'];
  run.deck = ['jab', 'jab', 'ward', 'ward', 'kindle', 'breath', 'slash', 'twin', 'bulwark',
    'ink', 'stoke', 'pyre', 'footnote', 'shroud', 'siphon', 'finale']
    .map((id, i) => makeCard(id, i % 4 === 2));
  // mark a plausible road up the stair as visited
  let node = run.map.floors[0][1];
  for (let f = 0; f < 5 && node; f++) {
    node.visited = true; run.currentId = node.id;
    const nextId = node.next[0];
    run.available = [...node.next];
    node = findNode(run.map, nextId);
  }
  if (mode === 'map') { run.floor = 4; screen = 'map'; render(); return; }
  if (mode === 'reward') {
    run.pending = { node: findNode(run.map, run.currentId), gold: 46, relic: 'bell',
      choices: ['finale', 'requiem', 'hourglass'] };
    run.relics.push('bell');
    screen = 'reward'; render(); return;
  }
  const fakeNode = { id: 'showcase', floor: 5, kind: mode === 'boss' ? 'boss' : 'combat', next: run.available };
  startCombat(fakeNode);
  if (mode === 'boss') {
    run.floor = 10;
    combat.enemies[0].hp = 118;
    combat.enemies[0].intent = { kind: 'attack', amount: 6, hits: 3, label: 'Index of Blades' };
    combat.hand = [makeCard('finale', true), makeCard('bulwark'), makeCard('kindle', true),
      makeCard('footnote'), makeCard('accelerant')];
    combat.energy = 3; combat.player.block = 13; combat.player.strength = 2;
    combat.log = '👑 <b>THE DROWNED INDEX</b> — it intends <b>⚔ 6×3</b>. Kindle it, then burn the Finale!';
  } else {
    combat.enemies = ['wraith', 'mold', 'moth'].map((id) => spawnEnemy(id, run.rng, 6));
    combat.enemies[0].hp = 21; combat.enemies[0].vuln = 2; combat.enemies[0].poison = 4;
    combat.enemies[0].intent = { kind: 'attack', amount: 9, label: 'Paper Cut' };
    combat.enemies[1].hp = 38; combat.enemies[1].block = 8;
    combat.enemies[1].intent = { kind: 'attack', amount: 6, hits: 2, label: 'Twin Chop' };
    combat.enemies[2].hp = 17; combat.enemies[2].weak = 1;
    combat.enemies[2].intent = { kind: 'hex', weak: 1, label: 'Dazzle' };
    combat.hand = [makeCard('pyre', true), makeCard('kindle'), makeCard('bulwark'),
      makeCard('footnote'), makeCard('sweep', true)];
    combat.drawPile = run.deck.slice(0, 7);
    combat.discardPile = run.deck.slice(7, 11);
    combat.energy = 2; combat.player.block = 11; combat.player.strength = 2;
    combat.turn = 3;
    combat.log = 'Turn 3 — Paper Wraith is <b>Vulnerable 🎯</b>: Pyre Chapter+ would hit for <b>33</b>!';
  }
  render();
}

const shot = new URLSearchParams(location.search).get('shot');
fitStage();
if (shot) showcase(shot);
else { screen = 'title'; render(); }
