const assert = require("node:assert/strict");

class Element {
  children = [];
  textContent = "";
  replaceChildren(...nodes) { this.children = []; nodes.forEach(n => this.appendChild(n)); }
  setAttribute(k, v) { this[k] = v; }
  addEventListener(event, fn) { this[event] = fn; }
  appendChild(node) { this.children.push(node); node.parent = this; }
  remove() { this.parent.children = this.parent.children.filter(c => c !== this); }
  all() { return [this, ...this.children.flatMap(c => c.all())]; }
}
const body = new Element();
const D = require("./test-game")({
  body, createElement: () => new Element(),
  getElementById: id => body.all().find(c => c.id === id)
});
const G = D.G;
const node = { id: "a", completed: false };
G.map = [[node]];
G.currentMapNodeId = node.id;
D.showMapModal = () => D.closeOverlay();
const buttons = () => body.all().filter(c => c.click);
function click(text) {
  const button = buttons().find(b => b.all().some(n => n.textContent === text));
  assert.ok(button && !button.disabled, text);
  button.click();
}
const groups = () => buttons().filter(b => b.className === "upgradeGroup");
const confirm = () => click("Upgrade one copy");
const preview = () => body.all().filter(n => n.className === "cardArt");
G.floor = 5;
for (const card of Object.values(D.CARD_LIBRARY).filter(c => c.next)) {
  G.deck = [D.makeCard(card.id)];
  D.showUpgradeCardModal(D.closeOverlay);
  assert.equal(preview().length, 2);
  assert.equal(groups()[0].children[2].textContent, "→ " + D.CARD_LIBRARY[card.next].name);
  const change = body.all().find(n => n.id === "upgradeChanges").textContent;
  assert.ok(change && !change.includes("undefined"), card.id);
  if (card.cost !== D.CARD_LIBRARY[card.next].cost) assert.match(change, /Energy 1 → 0/);
  click("Skip");
  assert.equal(G.deck[0].id, card.id);
}
G.deck = [D.makeCard("powerStrike"), D.makeCard("flurry")];
D.showUpgradeCardModal(D.closeOverlay);
assert.equal(groups().length, 0);
assert.ok(body.all().some(n => n.textContent === "No cards can be upgraded."));
click("Skip");
G.floor = 3;
G.nodeType = "campfire";
G.deck = [D.makeCard("strikePlus"), D.makeCard("strike")];
D.showCampfireModal();
click("Upgrade");
assert.equal(groups().length, 1);
assert.ok(body.all().some(n => n.textContent.includes("floor 5")));
click("Back");
G.nodeType = "elite";
G.hero.hp = 17;
G.over = false;
const originalChoices = D.artifactRewardChoices;
D.artifactRewardChoices = () => [];
D.endBattle(G, "win");
assert.equal(G.hero.hp, 17);
click("Strike+");
confirm();
assert.ok(G.deck.some(c => c.id === "powerStrike"));
click("Continue");
G.over = false;
node.completed = false;
D.artifactRewardChoices = originalChoices;
G.deck = [D.makeCard("strike"), D.makeCard("strike")];
D.artifactRewardChoices = () => [D.ARTIFACT_LIBRARY.masterSmithsHammer];
D.endBattle(G, "win");
assert.ok(G.gold > 50);
assert.equal(groups().length, 1);
assert.equal(groups()[0].children[1].textContent, "×2");
click("Deck");
click("Close");
click("Strike");
assert.ok(G.deck.every(c => c.id === "strike"));
confirm();
assert.equal(G.deck.filter(c => c.id === "strikePlus").length, 1);
assert.equal(node.completed, false);
click("Master Smith’s Hammer");
assert.equal(groups().length, 2);
click("Strike+");
click("Deck");
click("Close");
assert.equal(groups().find(b => b["aria-pressed"] === "true").children[0].textContent, "Strike+");
confirm();
click("Strike");
confirm();
assert.equal(node.completed, true);
assert.equal(G.deck.length, 2);
assert.deepEqual([...G.deck].map(c => c.id).sort(), ["powerStrike", "strikePlus"]);
node.completed = false;
G.nodeType = "fight";
G.over = false;
G.hero.hp = 18;
D.endBattle(G, "win");
assert.equal(G.hero.hp, 18);
click("Skip");
assert.ok(node.completed);
G.nodeType = "shop";
G.gold = 1000;
G.equipment = ["ironSword", "leatherBracers", "healingCharm"];
D.showShopModal();
const offers = G.shopOffers;
assert.equal(new Set(offers.map(o => o.id)).size, 6);
assert.equal(offers.filter(o => D.SPECIAL_CARDS.includes(o.id)).length, 3);
assert.ok(offers.every(o => !G.equipment.includes(o.id)));
click("Deck");
click("Close");
assert.equal(G.shopOffers, offers);
const offer = offers.find(o => D.EQUIPMENT[o.id]);
click(D.EQUIPMENT[offer.id].name);
click("Back");
assert.equal(G.gold, 1000);
click(D.EQUIPMENT[offer.id].name);
click("Iron Sword");
assert.equal(G.gold, 1000 - D.EQUIPMENT[offer.id].price);
assert.ok(offer.purchased);
assert.equal(G.equipment.length, 3);
const special = offers.find(o => D.SPECIAL_CARDS.includes(o.id));
click(D.CARD_LIBRARY[special.id].name);
assert.equal(G.deck.length, 3);
click("Remove a card (75)");
click("Power Strike");
assert.equal(G.deck.length, 2);
assert.equal(G.gold, 875 - D.EQUIPMENT[offer.id].price);
click("Leave shop");
G.nodeType = "campfire";
G.hero.hp = 10;
D.showCampfireModal();
click("Rest");
assert.equal(G.hero.hp, 10 + Math.floor(G.hero.maxHp * 0.3));
node.completed = false;
G.deck = [D.makeCard("heal")];
D.showCampfireModal();
click("Upgrade");
click("Back");
assert.equal(node.completed, false);
click("Upgrade");
click("Bandage");
assert.equal(G.deck[0].id, "heal");
confirm();
assert.equal(G.deck[0].id, "healingPotion");

G.nodeType = "elite";
G.over = false;
node.completed = false;
D.artifactRewardChoices = () => [D.ARTIFACT_LIBRARY.twinSouls];
G.hero.hp = 10;
G.enemy.hp = 1;
D.addArtifact(G, "bloodRuby");
G.hand = G.deck.splice(0);
D.playCardAtIndex(G, 0);
assert.equal(G.over, true);
assert.equal(G.deck[0].id, "healingPotion");
click("Healing Potion");
confirm();
click("Twin Souls");
click("Deck");
click("Close");
click("Elixir of Life");
assert.equal(G.deck.length, 2);
assert.ok(G.deck.every(c => c.id === "elixirOfLife"));
assert.notEqual(G.deck[0].instanceId, G.deck[1].instanceId);

node.completed = false;
G.over = false;
D.artifactRewardChoices = () => [];
D.endBattle(G, "win");
click("Skip");
assert.equal(node.completed, false);
click("Continue");
assert.ok(node.completed);

G.nodeType = "fight";
G.over = false;
G.deck = [D.makeCard("strike"), D.makeCard("defend")];
G.hand = [D.makeCard("tactician")];
G.energy = 1;
D.playCardAtIndex(G, 0);
assert.equal(G.energy, 0);
assert.equal(G.pendingDiscard, 1);
D.endHeroTurn(G);
D.playCardAtIndex(G, 0);
assert.equal(G.hand.length, 2);
click("Strike");
assert.equal(G.pendingDiscard, 0);
assert.equal(G.hand.length, 1);
assert.equal(G.hand[0].id, "defend");

G.nodeType = "boss";
G.floor = 12;
G.enemy.hp = 1;
G.hand = [D.makeCard("lightningBlade")];
G.energy = 0;
let victories = 0;
D.showVictoryModal = () => victories++;
D.playCardAtIndex(G, 0);
assert.equal(victories, 1);
assert.ok(G.runComplete);
assert.equal(G.energy, 0);
assert.equal(G.hand.length, 0);
console.log("Room flows passed.");
