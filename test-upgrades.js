const assert = require("node:assert/strict");
const D = require("./test-game")();
const G = D.G;
G.deck = D.makeStarterDeck();
const ids = [...G.deck].map(c => c.id);
assert.deepEqual(ids.sort(), "strike strike strike strike defend defend defend defend quickStrike poisonDart antidote heal barricade".split(" ").sort());
assert.ok(D.SPECIAL_CARDS.includes("tactician"));
assert.ok(!D.SPECIAL_CARDS.includes("adrenaline"), "Adrenaline is no longer sold");
assert.equal(D.CARD_LIBRARY.adrenaline, undefined);
assert.equal(D.CARD_LIBRARY.tactician.cost, 0);
assert.equal(D.getUpgradedCardId("tactician"), null);
for (const [base, middle, final, costs] of [
  ["strike", "strikePlus", "powerStrike", "111"],
  ["defend", "defendPlus", "ironWall", "111"],
  ["quickStrike", "quickStrikePlus", "lightningBlade", "000"],
  ["poisonDart", "poisonBlade", "venomFang", "111"],
  ["antidote", "cure", "purify", "110"],
  ["heal", "healingPotion", "elixirOfLife", "110"],
  ["barricade", "barricadePlus", "forceField", "111"]
]) {
  const card = G.deck.find(c => c.id === base);
  G.floor = 4;
  assert.equal([base, middle, final].map(id => D.CARD_LIBRARY[id].cost).join(""), costs);
  assert.equal(D.upgradeCardInstance(card.instanceId).upgradedCard.id, middle);
  assert.equal(D.upgradeCardInstance(card.instanceId), null);
  G.floor = 5;
  assert.equal(D.upgradeCardInstance(card.instanceId).upgradedCard.id, final);
  assert.equal(D.upgradeCardInstance(card.instanceId), null);
}
assert.equal(G.deck.filter(c => c.id === "strike").length, 3);
for (const length of [6, 9, 12]) {
  D.MAP_TEMPLATE = Array(length);
  for (let i = 0; i < length; i++) assert.equal(D.getDifficultyFloor(i + 1), 1 + 5 * i / (length - 1));
}
console.log("Upgrade paths and scaling passed.");
