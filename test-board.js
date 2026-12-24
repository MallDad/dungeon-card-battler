const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const elements = new Map();
function element() {
  return {
    style: {}, children: [], classList: { add() {} },
    appendChild(c) { this.children.push(c); },
    set innerHTML(value) { this.children = []; },
    setAttribute(k, v) { this[k] = v; },
    addEventListener(event, action) { this[event] = action; }
  };
}
for (const [, id] of html.matchAll(/id="([^"]+)"/g)) elements.set(id, element());

const saved = new Map([["dcbPersonalStats", JSON.stringify({
  runs: 4, wins: 2, currentWinningStreak: 2, highestWinningStreak: 2, extra: "keep"
})], ["other", "untouched"]]);
const D = require("./test-game")({
  getElementById: id => elements.get(id),
  createElement: tag => Object.assign(element(), { tag })
}, { localStorage: {
  getItem: key => saved.get(key),
  setItem: (key, value) => saved.set(key, value)
} });
D.showMapModal = () => {};
D.newRun();
const G = D.G;
G.equipment.push("ironSword");
D.addArtifact(G, "luckyThread");
D.enterNode(G.map[0][0].id);
assert.equal(elements.get("hand").children.length, 7);
assert.match(html, /assets\/knight.svg/);
assert.match(html, /assets\/foe.svg/);
assert.equal(elements.get("floorText").textContent, "Floor 1/12");
assert.equal(elements.get("enemyName").textContent, G.enemy.name);
G.enemyIntent = { type: "poison", label: "Toxic Jab (7 + 3 Poison)", damage: 7 };
G.hero.block = 5;
G.hand = Object.keys(D.CARD_LIBRARY).map(D.makeCard);
D.renderAll();
assert.equal(elements.get("intentText").textContent, "Enemy: Toxic Jab");
assert.equal(elements.get("intentEffect").textContent, "7 damage + 3 Poison");
assert.equal(elements.get("blockForecast").textContent, "2 damage through Block");
G.hero.block = 7;
D.renderAll();
assert.equal(elements.get("blockForecast").textContent, "Hit blocked · Poison still applies");
G.enemyIntent = { label: "Guard (+6 Block)" };
D.renderAll();
assert.equal(elements.get("blockForecast").textContent, "");
const families = {
  strike: "sword", defend: "shield", quickStrike: "bolt", poisonDart: "venom",
  antidote: "leaf", heal: "potion", barricade: "wall", tactician: "scroll"
};
for (const [base, family] of Object.entries(families)) {
  for (let id = base; id; id = D.CARD_LIBRARY[id].next) {
    const index = G.hand.findIndex(card => card.id === id);
    assert.equal(elements.get("hand").children[index].children[1].src, "assets/" + family + ".svg");
  }
}
for (const [i, card] of elements.get("hand").children.entries()) {
  const art = card.children[1];
  assert.equal(art.tag, "img");
  assert.equal(art.alt, "");
  assert.match(art.src, /^assets\/(sword|shield|bolt|venom|leaf|potion|wall|scroll)\.svg$/);
  assert.equal(card.disabled, !!G.hand[i].unplayable);
}
G.hand = [D.makeCard("powerStrike")];
D.renderAll();
elements.get("hand").children[0].click();
assert.match(elements.get("strengthText").textContent, /Equipment \+1.*Combat \+1/);
assert.equal(elements.get("gearShelf").children[1].textContent, "Iron Sword");
assert.equal(elements.get("artifactShelf").children[1].textContent, "Lucky Thread");
D.recordPersonalRun(true);
D.recordPersonalRun(true);
assert.deepEqual(JSON.parse(saved.get("dcbPersonalStats")), {
  runs: 5, wins: 3, currentWinningStreak: 3, highestWinningStreak: 3, extra: "keep"
});
assert.equal(saved.get("other"), "untouched");
D.newRun();
assert.equal(G.equipment.length, 0);
assert.equal(G.artifacts.length, 0);
assert.equal(G.hero.strength, 0);
console.log("Board and personal stats passed.");
