const assert = require("node:assert/strict");
const D = require("./test-game")();
const G = D.G;
G.nodeType = "fight";
G.enemy.hp = G.enemy.maxHp = 500;
G.energy = 100;
const play = id => {
  const card = D.makeCard(id);
  G.hand.push(card);
  D.playCardAtIndex(G, G.hand.length - 1);
  return card;
};
{
  const math = Object.create(Math);
  math.random = () => 0.99;
  const game = require("./test-game")({}, { Math: math });
  const state = game.G;
  state.floor = 1;
  const jab = game.rollEnemyIntent(state);
  assert.equal(jab.type, "poison");
  state.hero.block = jab.damage;
  jab.do();
  assert.equal(state.hero.poison, 2, "Toxic Jab poisons through full Block");
  state.hero.block = jab.damage - 1;
  jab.do();
  assert.equal(state.hero.poison, 4);
}
play("flurry");
assert.equal(G.enemy.hp, 500);
G.artifactTurnState.cardsPlayedThisTurn = 3;
play("flurry");
assert.equal(G.enemy.hp, 494);
G.discard = [];
G.deck = [D.makeCard("strike")];
const energy = G.energy;
play("quickStrikePlus");
play("lightningBlade");
assert.equal(G.energy, energy + 1);
assert.equal(G.hand.length, 0);

play("powerStrike");
assert.equal(G.enemy.hp, 476);
play("cleave");
assert.equal(G.enemy.hp, 464);
play("poisonDart");
assert.equal(G.enemy.poison, 2);
const beforeBlade = { hp: G.enemy.hp, energy: G.energy };
play("poisonBlade");
assert.equal(G.enemy.poison, 5);
assert.equal(G.enemy.hp, beforeBlade.hp - 4 - G.hero.strength);
assert.equal(G.energy, beforeBlade.energy - 1);
G.enemy.poison = 0;
play("venomFang");
assert.equal(G.enemy.poison, 4);
play("venomFang");
assert.equal(G.enemy.poison, 10);
play("envenom");
play("cleave");
assert.equal(G.enemy.poison, 11);
G.enemy.block = 4 + G.hero.strength;
play("poisonBlade");
assert.equal(G.enemy.poison, 15, "Blade and Envenom apply Poison through full Block");
G.enemy.block = 3 + G.hero.strength;
play("poisonBlade");
assert.equal(G.enemy.poison, 19, "One damage through Block triggers both effects");
play("forceField");
play("forceField");
play("defend");
assert.equal(G.hero.block, 15);
for (const [id, amount, cost] of [["antidote", 3, 1], ["cure", 5, 1], ["purify", 5, 0]]) {
  G.hero.poison = 10;
  G.energy = cost;
  const blockBefore = G.hero.block;
  play(id);
  assert.equal(G.energy, 0, `${id} charges the expected energy`);
  assert.equal(G.hero.poison, 10 - amount, `${id} removes only up to its limit`);
  assert.equal(G.hero.block, blockBefore, `${id} does not grant Block while poisoned`);
  G.hero.poison = 0;
  G.energy = cost;
  play(id);
  assert.equal(G.hero.block, blockBefore + amount, `${id} grants Block when not poisoned`);
}
G.hero.poison = 2;
play("purify");
assert.equal(G.hero.poison, 0);
assert.equal(G.hero.block, 28);
assert.equal(G.hand.length, 0);
D.startHeroTurn(G);
assert.equal(G.hero.block, 28);
for (const [id, retained] of [["barricade", 5], ["barricadePlus", 10], ["forceField", 20]]) {
  G.hero.block = 20;
  G.energy = 3;
  play(id);
  assert.equal(G.energy, 2);
  assert.equal(G.hero.block, id === "barricade" ? 23 : 25);
  G.hero.block = 20;
  D.startHeroTurn(G);
  assert.equal(G.hero.block, retained);
  D.startHeroTurn(G);
  assert.equal(G.hero.block, 0);
}
G.energy = 10;
G.hero.hp = 1;
const heals = ["heal", "heal", "healingPotion", "elixirOfLife"].map(play);
assert.equal(G.hero.hp, 45);
assert.ok(heals.every(c => c.unplayable));
assert.ok(heals.every(c => c.level === undefined && !c.next));
D.resetCombatStateAfterBattle(G);
assert.equal(heals[3].level, 2);
assert.equal(heals.map(c => c.id).join(), "heal,heal,healingPotion,elixirOfLife");
assert.equal(G.hero.strength, 0);
G.deck = D.makeStarterDeck();
G.over = false;
G.energy = 3;
play("secondWind");
assert.equal(G.hand.length, 5);
G.hero.block = 7;
const fortify = play("fortify");
assert.equal(G.hero.block, 14);
assert.equal(fortify.unplayable, true);
G.enemy.poison = 3;
const master = play("poisonMaster");
assert.equal(G.enemy.poison, 6);
assert.equal(master.id, "ownMedicine");
assert.ok(master.mustPlayBeforeEndTurn);
G.enemy.hp = 50;
G.enemy.block = 0;
G.energy = 2;
G.hero.nextTurnEnergy = 0;
play("fireball");
assert.equal(G.enemy.hp, 35, "Fireball deals 15 damage before modifiers");
assert.equal(G.energy, 0, "Fireball still costs 2 energy");
assert.equal(G.hero.nextTurnEnergy, 1, "Fireball still grants 1 energy next turn");
D.endBattle = () => { G.over = true; };
G.energy = 1;
G.enemy.hp = 1;
play("powerStrike");
assert.equal(G.hero.strength, 0);
// Each damaging boss intent should show the actual hit, including Strength.
for (const roll of [0, 0.7, 0.95]) {
  const math = Object.create(Math);
  math.random = () => roll;
  const battle = require("./test-game")({}, { Math: math });
  const state = battle.G;
  state.floor = battle.MAP_TEMPLATE.length;
  state.enemy = battle.makeEnemyForNode("boss", state.floor - 1);
  const intent = battle.rollEnemyIntent(state);
  const hp = state.hero.hp;
  intent.do();
  assert.equal(Number(intent.label.match(/\d+/)[0]), hp - state.hero.hp, intent.label);
}
// Script intent rolls without touching the host RNG or making statistical assertions.
function encounter() {
  const math = Object.create(Math);
  math.random = () => 0.99;
  const game = require("./test-game")({ getElementById: id => id === "endTurnBtn" ? {} : null }, { Math: math });
  const state = game.G;
  state.nodeType = "fight";
  state.floor = 1;
  state.deck = Array.from({ length: 24 }, () => game.makeCard("strike"));
  state.enemy.hp = state.enemy.maxHp = 100;
  game.showUpgradeCardModal = game.showDefeatModal = game.showVictoryModal = () => {};
  game.startHeroTurn(state);
  function roll(...values) {
    math.random = () => {
      assert.ok(values.length, "Unexpected intent roll");
      return values.shift();
    };
    state.enemyIntent = game.rollEnemyIntent(state);
    math.random = () => 0.99;
    return state.enemyIntent;
  }
  function use(id) {
    state.hand.unshift(game.makeCard(id));
    game.playCardAtIndex(state, 0);
  }
  return { game, state, roll, use, math };
}
{
  const { game, state, roll, use } = encounter();
  roll(0, 0.19, 0); // Fatigue
  game.endHeroTurn(state);
  assert.equal(state.hand.length, 4, "Fatigue reduces only the next opening draw");
  use("secondWind");
  assert.equal(state.hand.length, 5);
  game.endHeroTurn(state);
  assert.equal(state.hand.length, 5);
  assert.equal(state.heroEffect, null);
}
{
  const { roll } = encounter();
  const weights = ["attack", "block", "big", "poison"];
  const results = [];
  for (let slot = 0; slot < 13; slot++) {
    const base = (slot + 0.5) / 13;
    const move = roll(base, 0.2);
    assert.equal(move.modifier, undefined);
    results.push(move.type);
    if (move.type === "poison") {
      assert.equal(roll(base).modifier, undefined);
      continue;
    }
    for (const [i, effect] of ["fatigue", "disarm", "shatter", "weaken"].entries()) {
      const modified = roll(base, 0.1999, (i + 0.5) / 4);
      assert.equal(modified.modifier, effect);
      assert.equal(modified.type, move.type);
      assert.equal(modified.damage, move.damage);
    }
  }
  assert.deepEqual(weights.map(type => results.filter(r => r === type).length), [5, 3, 2, 3]);
}
{
  const { game, state, roll, use, math } = encounter();
  roll(0.5, 0, 0.25); // Guard + Disarm
  state.enemy.strength = 2;
  math.random = () => assert.fail("Forced follow-up must not roll");
  game.endHeroTurn(state);
  assert.equal(state.enemy.block, 6);
  assert.equal(state.enemyIntent.type, "attack");
  assert.equal(state.enemyIntent.damage, 8);
  assert.equal(state.enemyIntent.modifier, undefined);
  use("fireball");
  assert.equal(state.hand[0].id, "fireball");
  assert.equal(state.energy, 3);
  use("defend");
  use("strike");
  use("lightningBlade");
  assert.equal(state.energy, 2);
  use("poisonDart");
  assert.equal(state.hand[0].id, "poisonDart");
  assert.equal(state.energy, 2);
  assert.equal(state.enemy.poison, 0);
  state.hand[0].mustPlayBeforeEndTurn = true;
  state.hand.unshift(game.makeCard("ownMedicine"));
  game.endHeroTurn(state);
  assert.equal(state.turn, "hero");
  assert.equal(state.hero.hp, 50);
  game.playCardAtIndex(state, 0);
  assert.equal(state.hero.block, 4, "Own Medicine is still playable and hits Block");
  let rolls = 0;
  math.random = () => { rolls++; return 0.99; };
  game.endHeroTurn(state);
  assert.equal(state.hero.hp, 46, "A blocked required Attack cannot trap the hero");
  assert.equal(rolls, 1, "One ordinary Toxic Jab roll after the forced Attack");
  assert.equal(state.enemyIntent.type, "poison");
  use("fireball");
  assert.equal(state.energy, 1);
}
for (const id of ["barricade", "barricadePlus", "forceField"]) {
  const { game, state, roll, use } = encounter();
  state.hero.block = 12;
  use(id);
  roll(0.7, 0, 0.5); // Heavy Hit + Shatter
  game.endHeroTurn(state);
  assert.equal(state.hero.hp, 50, "Block still stops the hit");
  assert.equal(state.hero.block, 0);
  assert.equal(state.artifactCombatState.retainBlockNextTurn, 0);
  assert.equal(state.enemyIntent.type, "attack");
  assert.equal(state.enemyIntent.modifier, undefined);
  use("forceField");
  use("defend");
  game.endHeroTurn(state);
  assert.equal(state.hero.block, 4, "New retention works normally");
}
{
  const { game, state, roll, use } = encounter();
  use("powerStrike");
  state.equipment.push("ironSword");
  roll(0, 0, 0.75); // Weaken
  game.endHeroTurn(state);
  assert.equal(state.enemyIntent.type, "poison");
  assert.equal(state.hero.strength, 1);
  use("cleave");
  assert.equal(state.enemy.hp, 82, "Weaken applies to both hits");
  game.dealDamage(state, "enemy", 3, { ignoreStrength: true });
  use("powerStrike");
  assert.equal(state.hero.strength, 2);
  assert.equal(state.enemy.hp, 71);
  game.endHeroTurn(state);
  use("strike");
  assert.equal(state.enemy.hp, 62, "Combat and equipment Strength survive expiry");
}
{
  const { game, state, roll, use } = encounter();
  roll(0, 0, 0.75);
  game.endHeroTurn(state);
  game.dealDamage(state, "enemy", 1);
  assert.equal(state.enemy.hp, 100, "Negative damage never heals");
  use("quickStrike");
  assert.equal(state.enemy.hp, 99);
  game.dealDamage(state, "enemy", 3, { ignoreStrength: true });
  assert.equal(state.enemy.hp, 96);
  game.resetCombatStateAfterBattle(state);
  assert.equal(state.heroEffect, null);
  game.startEncounter("fight", 0);
  assert.equal(state.heroEffect, null);
  assert.equal(state.enemyIntent.type, "poison");
}
for (const death of ["hero", "enemy"]) {
  const { game, state, roll } = encounter();
  roll(0, 0, 0.25);
  if (death === "hero") state.hero.hp = 1;
  else state.enemy.poison = state.enemy.hp;
  game.startHeroTurn = () => assert.fail("No effect or follow-up after lethal damage");
  game.endHeroTurn(state);
  assert.ok(state.over);
  assert.equal(state.heroEffect, null);
  assert.equal(state.hero.hp, death === "hero" ? 0 : 50);
}
console.log("Combat effects passed.");
