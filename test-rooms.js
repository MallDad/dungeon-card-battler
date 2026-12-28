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
  if (card.id === "cure") assert.equal(change, "Energy 1 → 0");
  if (card.id === "poisonDart") assert.equal(change, "Poison 2 → 3");
  if (card.id === "poisonBlade") assert.equal(change, "Poison 3 → 4, or 6 against poisoned enemies");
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
G.enemy.block = 0;
D.addArtifact(G, "bloodRuby");
D.addArtifact(G, "spikedPlating");
G.artifactTurnState.heroBlockGained = 5;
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
G.deck = ["heal", "strike", "defend"].map(D.makeCard);
G.hand = ["tactician", "quickStrike"].map(D.makeCard);
G.energy = 0;
D.playCardAtIndex(G, 0);
assert.equal(G.energy, 0);
assert.equal(G.deck.length, 1);
assert.equal(G.pendingDiscard, 2);
D.endHeroTurn(G);
D.playCardAtIndex(G, 0);
assert.equal(G.hand.length, 3);
click("Strike");
assert.equal(G.pendingDiscard, 1);
D.endHeroTurn(G);
D.playCardAtIndex(G, 0);
assert.equal(G.hand.length, 2);
click("Defend");
assert.equal(G.pendingDiscard, 0);
assert.equal(G.hand.length, 1);
assert.equal(G.hand[0].id, "quickStrike");
assert.equal(body.all().find(n => n.id === "overlay"), undefined);

G.deck = [D.makeCard("defend")];
G.discard = [];
G.hand = [D.makeCard("tactician")];
D.playCardAtIndex(G, 0);
assert.equal(G.pendingDiscard, 1, "Only ask for as many discards as there are cards");
click("Defend");
assert.equal(G.pendingDiscard, 0);
assert.equal(G.hand.length, 0);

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

// Victory offers are sampled by current card type, once per reward.
const reveal = () => buttons().find(b => b.textContent.startsWith("Reveal"));
const balance = gold => assert.ok(body.all().some(n => n.textContent.includes(`${gold} gold available`)));
function winWith(ids, gold = 100, type = "fight") {
  Object.assign(G, {
    nodeType: type, floor: 1, over: false, runComplete: false, defeatedElite: false,
    gold, deck: ids.map(D.makeCard), hand: [], discard: [], artifacts: []
  });
  node.completed = false;
  D.endBattle(G, "win");
}
const pool = ["strike", "strike", "defend", "heal", "quickStrike", "antidote", "strikePlus", "flurry", "ironWall"];
const shuffle = D.shuffle;
// Leave deck order alone and move Strike to the second offer.
D.shuffle = cards => cards.length === pool.length ? [...cards] : [cards[1], cards[0], ...cards.slice(2)];
winWith(pool);
D.shuffle = shuffle;
assert.equal(groups().length, 2, "Victory initially offers only two upgrades");
assert.deepEqual(groups().map(b => b.children[0].textContent), ["Defend", "Strike"]);
assert.equal(groups()[1].children[1].textContent, "×2");
balance(117);
click("Strike");
const initial = groups();
click("Deck");
click("Close");
assert.deepEqual(groups(), initial);
const buy = reveal();
assert.match(buy.textContent, /2 more choices.*50 gold/);
buy.click();
buy.click();
assert.equal(G.gold, 67);
balance(67);
assert.equal(groups().length, 4);
assert.equal(new Set(groups().map(b => b.children[0].textContent)).size, 4);
assert.deepEqual(groups().slice(0, 2), initial);
assert.equal(initial[1]["aria-pressed"], "true");
const expanded = groups();
click("Deck");
click("Close");
assert.deepEqual(groups(), expanded);
assert.equal(initial[1]["aria-pressed"], "true");
assert.ok(!reveal() || reveal().disabled);
const upgrade = buttons().find(b => b.id === "confirmUpgrade");
upgrade.click();
upgrade.click();
assert.equal(G.deck.filter(c => c.id === "strike").length, 1);
assert.equal(G.deck.filter(c => c.id === "strikePlus").length, 2);
assert.ok(node.completed);

for (const count of [0, 1, 2]) {
  winWith(["strikePlus", "powerStrike", "tactician", ...["strike", "defend"].slice(0, count)]);
  assert.equal(groups().length, count);
  assert.equal(reveal(), undefined);
  if (!count) assert.ok(!body.all().some(n => n.textContent.includes("Choose one upgrade")));
  click("Skip");
  assert.equal(G.gold, 117);
}
winWith(["strike", "heal", "defend"], 32);
balance(49);
assert.ok(reveal().disabled);
reveal().click();
assert.equal(G.gold, 49);
assert.equal(groups().length, 2);
click("Skip");

winWith(["strike", "strikePlus", "defend"], 17, "elite");
assert.equal(groups().length, 2);
assert.match(reveal().textContent, /1 more choice .*50 gold/);
reveal().click();
assert.equal(G.gold, 0);
assert.equal(groups().length, 3);
click("Strike+");
confirm();
assert.ok(G.deck.some(c => c.id === "powerStrike"));
assert.equal(node.completed, false);
click("Continue");
assert.ok(node.completed);

G.deck = pool.map(D.makeCard);
G.nodeType = "campfire";
D.showCampfireModal();
click("Upgrade");
assert.equal(groups().length, 6);
assert.equal(reveal(), undefined);
click("Back");
click("Skip");
D.addArtifact(G, "masterSmithsHammer");
assert.equal(groups().length, 6);
assert.equal(reveal(), undefined);
click("Skip all");
for (const room of ["shop", "campfire"]) {
  winWith(pool, 100, room);
  assert.equal(groups().length, 0);
  assert.equal(G.gold, 100);
}
console.log("Room flows passed.");
