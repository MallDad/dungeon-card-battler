window.DCB = window.DCB || {};

DCB.resetCombatStateAfterBattle = function (G) {
  G.deck = DCB.shuffle(DCB.getAllDeckCards(G));
  G.discard = [];
  G.hand = [];
  for (const card of G.deck) {
    if (card.resetsTo) {
      DCB.setCardToLibraryEntry(card, card.resetsTo);
    }
  }
  DCB.resetArtifactCombatState(G);
  DCB.resetArtifactTurnState(G);
  G.hero.block = G.hero.poison = 0;
  G.enemy.block = G.enemy.poison = 0;
  G.enemyIntent = null;
  G.heroEffect = null;
  G.turn = "hero";
  G.energy = G.maxEnergy;
  G.over = true;
};

DCB.finalUpgradesUnlocked = () => DCB.G.floor >= 5 || !!DCB.G.defeatedElite;
DCB.getUpgradedCardId = id => {
  const next = DCB.CARD_LIBRARY[id]?.next;
  if (!next || (DCB.CARD_LIBRARY[next].level === 2 && !DCB.finalUpgradesUnlocked())) return null;
  return next;
};
DCB.getAllDeckCards = (G = DCB.G) => [...G.deck, ...G.discard, ...G.hand];

DCB.upgradeCardInstance = function (instanceId) {
  const G = DCB.G;
  const card = DCB.getAllDeckCards().find(c => c.instanceId === instanceId);
  const next = card && DCB.getUpgradedCardId(card.id);
  if (!next) return null;

  const oldCard = { ...card };
  Object.assign(card, DCB.CARD_LIBRARY[next]);
  DCB.log(G, `You upgrade ${oldCard.name} to ${card.name}.`);
  if (card.level === 2 && DCB.hasArtifact(G, "emberOfPotential")) {
    G.hero.maxHp += 3;
    DCB.log(G, "Ember of Potential grants 3 max HP.");
  }
  if (DCB.hasArtifact(G, "blacksmithsApron")) DCB.healTarget(G, "hero", 5);
  return { oldCard, upgradedCard: card };
};

DCB.returnToMapAfterRoom = function () {
  const G = DCB.G;
  const node = DCB.getNodeById(G.currentMapNodeId);
  if (node) node.completed = true;
  G.shopOffers = [];
  G.shopOfferNodeId = null;
  DCB.showMapModal();
  DCB.renderAll();
};

DCB.roomModal = function (title, hint, actions = {}, deck = true) {
  DCB.closeOverlay();
  const { el } = DCB;
  const subtitle = el("div", { class: "mini", text: hint });
  const header = el("div", { class: "row roomHeader" }, [
    el("div", { class: "roomTitle" }, [
      el("div", { class: "big", text: title }),
      subtitle
    ])
  ]);
  const grid = el("div", { class: "choices" });
  const box = el("section", { class: "panel modal", role: "dialog", "aria-modal": "true", "aria-label": title }, [header, grid]);
  const overlay = el("div", { id: "overlay", class: "overlay" }, [box]);
  const addAction = (text, onclick) => {
    const button = el("button", { class: "btn", text, onclick });
    header.appendChild(button);
    return button;
  };
  if (deck) addAction("Deck", () => DCB.showDeckListModal(() => {
    document.body.appendChild(overlay);
    DCB.lockBoard(true);
  }));
  for (const [label, action] of Object.entries(actions)) addAction(label, action);
  document.body.appendChild(overlay);
  DCB.lockBoard(true);
  return { grid, addAction, subtitle };
};

DCB.choice = function (grid, item, action, note, disabled = false) {
  const { el } = DCB;
  const node = el(action ? "button" : "div", {
    class: "optionBox " + (item.type?.toLowerCase() || "item")
  });
  if (action) {
    node.disabled = disabled;
    node.addEventListener("click", () => {
      if (!node.disabled && node.isConnected !== false) action();
    });
  }
  if (item.type) DCB.drawCardFace(node, item);
  else {
    node.appendChild(el("div", { class: "cname", text: item.name }));
    node.appendChild(el("div", { class: "desc", text: item.desc }));
  }
  if (note) node.appendChild(el("div", { class: "price", text: note }));
  grid.appendChild(node);
};

DCB.deckChoices = function (grid, action) {
  const cards = DCB.getAllDeckCards()
    .sort((a, b) => a.name.localeCompare(b.name) || a.instanceId - b.instanceId);
  for (const card of cards) {
    DCB.choice(grid, card, action && (() => action(card)));
  }
  if (!cards.length) grid.appendChild(DCB.el("p", {
    text: "Your deck is empty."
  }));
};

DCB.showDeckListModal = function (onClose) {
  const { grid } = DCB.roomModal("Deck", "Draw pile, discard pile and hand", {
    Close: () => {
      DCB.closeOverlay();
      if (onClose) onClose();
    }
  }, false);
  DCB.deckChoices(grid);
};

const upgradeBenefits = {
  strike: "Damage 6 → 8",
  strikePlus: "Gain 1 Strength for the rest of combat",
  defend: "Block 5 → 7",
  defendPlus: "Block 7 → 9",
  quickStrike: "Damage 3 → 5",
  quickStrikePlus: "Gain 1 energy",
  poisonDart: "Poison 2 → 3",
  poisonBlade: "Poison 3 → 4, or 6 against poisoned enemies",
  antidote: "Poison removal or Block 3 → 5",
  heal: "Healing 8 → 12 HP",
  healingPotion: "Healing 12 → 16 HP",
  barricade: "Block 3 → 5 · Retention limit 5 → 10",
  barricadePlus: "Retain all unused Block instead of up to 10"
};

DCB.showUpgradeCardModal = function (done, remaining = 1, source = "Campfire", { back, battleReward } = {}) {
  const { el, G } = DCB;
  const actions = { [remaining > 1 ? "Skip all" : "Skip"]: done };
  if (back) actions.Back = back;
  const groups = new Map();
  for (const card of DCB.getAllDeckCards()) {
    if (!DCB.getUpgradedCardId(card.id)) continue;
    if (!groups.has(card.id)) groups.set(card.id, []);
    groups.get(card.id).push(card);
  }
  const lock = DCB.finalUpgradesUnlocked() ? "" : " · Final upgrades unlock on floor 5 or after an elite victory.";
  const hint = () => battleReward
    ? `${source} · ${G.gold} gold available${groups.size ? " · Choose one upgrade" : ""}${lock}`
    : `${source} · ${remaining} upgrade${remaining === 1 ? "" : "s"} remaining${lock}`;
  const { grid, addAction, subtitle } = DCB.roomModal("Card forge", hint(), actions);
  if (!groups.size) {
    grid.appendChild(el("p", { text: "No cards can be upgraded." }));
    return;
  }

  grid.className = "forge";
  const list = el("div", { class: "upgradeList" });
  const comparison = el("div", { class: "comparison" });
  const changes = el("strong", { id: "upgradeChanges", "aria-live": "polite" });
  const confirm = el("button", { id: "confirmUpgrade", class: "primary", text: "Upgrade one copy" });
  grid.appendChild(list);
  grid.appendChild(el("div", { class: "preview" }, [comparison, changes, confirm]));

  function face(card, label) {
    const node = el("div", { class: "face " + card.type.toLowerCase() });
    DCB.drawCardFace(node, card);
    return el("div", { class: "version" }, [el("h3", { text: label }), node]);
  }
  let selected;
  function select(card, button) {
    selected = card;
    for (const row of list.children) row.setAttribute("aria-pressed", String(row === button));
    const next = DCB.CARD_LIBRARY[card.next];
    comparison.replaceChildren(face(card, "Before"), face(next, "After"));
    changes.textContent = [
      card.cost !== next.cost && `Energy ${card.cost} → ${next.cost}`,
      upgradeBenefits[card.id]
    ].filter(Boolean).join(" · ");
  }
  function addGroup(copies) {
    const card = copies[0];
    const button = el("button", {
      class: "upgradeGroup", onclick: () => select(card, button)
    }, [
      el("span", { text: card.name }),
      el("span", { text: "×" + copies.length }),
      el("span", { class: "destination", text: "→ " + DCB.CARD_LIBRARY[card.next].name })
    ]);
    list.appendChild(button);
    if (!selected) select(card, button);
    else button.setAttribute("aria-pressed", "false");
  }
  // Deck temporarily detaches this dialog. Keep one shuffled offer order for its lifetime.
  const choices = [...groups.values()];
  if (battleReward) {
    const offers = DCB.shuffle(choices);
    offers.slice(0, 2).forEach(addGroup);
    const extra = offers.slice(2, 4);
    if (extra.length) {
      const cost = 50;
      const label = extra.length === 1 ? "1 more choice" : "2 more choices";
      const reveal = addAction(`Reveal ${label} · ${cost} gold`, () => {
        if (reveal.disabled || reveal.isConnected === false || G.gold < cost) return;
        reveal.disabled = true;
        G.gold -= cost;
        subtitle.textContent = hint();
        reveal.textContent = "Choices revealed";
        extra.forEach(addGroup);
        list.children[2].focus?.();
        DCB.renderAll();
      });
      reveal.disabled = G.gold < cost;
    }
  } else {
    choices.sort((a, b) => a[0].name.localeCompare(b[0].name)).forEach(addGroup);
  }
  confirm.addEventListener("click", () => {
    if (confirm.disabled || confirm.isConnected === false) return;
    confirm.disabled = true;
    if (DCB.upgradeCardInstance(selected.instanceId)) {
      DCB.renderAll();
      if (remaining > 1) DCB.showUpgradeCardModal(done, remaining - 1, source);
      else done();
    }
  });
};

DCB.showArtifactRewardModal = function (artifacts) {
  const { grid } = DCB.roomModal("Choose an artifact",
    artifacts.length ? "Artifacts last the entire run and take no equipment slots." : "You own every artifact.",
    { [artifacts.length ? "Skip" : "Continue"]: DCB.returnToMapAfterRoom });
  for (const artifact of artifacts) {
    DCB.choice(grid, artifact, () => {
      const gained = DCB.addArtifact(DCB.G, artifact.id);
      DCB.renderAll();
      if (!gained?.onGain) DCB.returnToMapAfterRoom();
    });
  }
};

DCB.showDuplicateModal = function () {
  const { grid } = DCB.roomModal("Twin Souls", "Choose a card to copy at its current level.", { Skip: DCB.returnToMapAfterRoom });
  DCB.deckChoices(grid, card => {
    DCB.G.deck.push(DCB.makeCard(card.id));
    DCB.log(DCB.G, `You duplicate ${card.name}.`);
    DCB.returnToMapAfterRoom();
  });
};

DCB.showDiscardOneCardModal = function (count) {
  const G = DCB.G;
  const { grid } = DCB.roomModal("Choose a discard", `${count} remaining`, {}, false);
  for (const card of G.hand) {
    DCB.choice(grid, card, () => {
      G.discard.push(DCB.removeCardFromHand(card.instanceId));
      DCB.log(G, `You discard ${card.name}.`, true);
      if (--G.pendingDiscard) DCB.showDiscardOneCardModal(G.pendingDiscard);
      else DCB.closeOverlay();
      DCB.renderAll();
    });
  }
};

DCB.showCampfireModal = function () {
  const G = DCB.G;
  const amount = Math.floor(G.hero.maxHp * 0.3);
  const { grid } = DCB.roomModal("Campfire", `${G.hero.hp}/${G.hero.maxHp} HP · Choose one action`, { Skip: DCB.returnToMapAfterRoom });
  DCB.choice(grid, { name: "Rest", desc: `Recover ${amount} HP (30% of max HP).` }, () => {
    DCB.healTarget(G, "hero", amount);
    DCB.returnToMapAfterRoom();
  });
  DCB.choice(grid, { name: "Upgrade", desc: "Preview and improve one card." }, () =>
    DCB.showUpgradeCardModal(DCB.returnToMapAfterRoom, 1, "Campfire", { back: DCB.showCampfireModal }));
};

DCB.showRemoveCardModal = function () {
  const G = DCB.G;
  const { grid } = DCB.roomModal("Remove a card", "Permanently remove one copy for 75 gold.", { Back: DCB.showShopModal });
  DCB.deckChoices(grid, card => {
    if (G.gold < 75) return;
    for (const zone of [G.deck, G.discard, G.hand]) {
      const index = zone.indexOf(card);
      if (index < 0) continue;
      zone.splice(index, 1);
      G.gold -= 75;
      DCB.log(G, `You remove ${card.name} for 75 gold.`);
      DCB.showShopModal();
      break;
    }
  });
};

DCB.buyOffer = function (offer, slot) {
  const G = DCB.G;
  if (G.nodeType !== "shop" || !G.shopOffers.includes(offer) || offer.purchased) return false;
  const { id } = offer;
  const gear = DCB.EQUIPMENT[id];
  const price = gear ? gear.price : 50;
  if (G.gold < price) return false;

  if (gear) {
    if (G.equipment.includes(id)) return false;
    if (G.equipment.length === 3) {
      if (!Number.isInteger(slot) || !G.equipment[slot]) return false;
      if (G.equipment[slot] === "amuletOfVitality") {
        G.hero.maxHp -= 10;
        G.hero.hp = Math.max(1, G.hero.hp - 10);
      }
      G.equipment[slot] = id;
    } else {
      G.equipment.push(id);
    }
    if (id === "amuletOfVitality") {
      G.hero.maxHp += 10;
      G.hero.hp += 10;
    }
  } else {
    if (!DCB.SPECIAL_CARDS.includes(id)) return false;
    G.deck.push(DCB.makeCard(id));
    G.deck = DCB.shuffle(G.deck);
  }
  offer.purchased = true;
  G.gold -= price;
  DCB.log(G, `You buy ${(gear || DCB.CARD_LIBRARY[id]).name} for ${price} gold.`);
  return true;
};

DCB.showReplacementModal = function (offer) {
  const gear = DCB.EQUIPMENT[offer.id];
  const { grid } = DCB.roomModal("Replace equipment",
    `Choose an item to lose for ${gear.name} · ${gear.price} gold`, { Back: DCB.showShopModal });
  DCB.G.equipment.forEach((id, slot) => {
    DCB.choice(grid, DCB.EQUIPMENT[id], () => {
      if (DCB.buyOffer(offer, slot)) DCB.showShopModal();
    }, "Replace");
  });
};

DCB.showShopModal = function () {
  const G = DCB.G;
  if (G.shopOfferNodeId !== G.currentMapNodeId || !G.shopOffers.length) {
    G.shopOfferNodeId = G.currentMapNodeId;
    const available = Object.keys(DCB.EQUIPMENT).filter(id => !G.equipment.includes(id));
    G.shopOffers = [
      ...DCB.shuffle(DCB.SPECIAL_CARDS).slice(0, 3),
      ...DCB.shuffle(available).slice(0, 3)
    ].map(id => ({ id, purchased: false }));
  }
  DCB.renderAll();
  const { grid, addAction } = DCB.roomModal(`Shop · ${G.gold} gold`,
    `Equipped · ${G.equipment.map(id => DCB.EQUIPMENT[id].name).join(", ") || "None"}`,
    { "Leave shop": DCB.returnToMapAfterRoom });
  addAction("Remove a card (75)", DCB.showRemoveCardModal).disabled = G.gold < 75 || !DCB.getCurrentDeckSize();

  for (const equipment of [false, true]) {
    grid.appendChild(DCB.el("h3", { text: equipment ? `Equipment · ${G.equipment.length}/3` : "Special cards · Cannot be upgraded" }));
    for (const offer of G.shopOffers) {
      const gear = DCB.EQUIPMENT[offer.id];
      if (Boolean(gear) !== equipment) continue;
      const price = gear ? gear.price : 50;
      const replace = gear && G.equipment.length === 3;
      DCB.choice(grid, gear || DCB.CARD_LIBRARY[offer.id], () => {
        if (replace) DCB.showReplacementModal(offer);
        else if (DCB.buyOffer(offer)) DCB.showShopModal();
      }, offer.purchased ? "Purchased" : `${replace ? "Replace · " : ""}${price} gold`, offer.purchased || G.gold < price);
    }
  }
};

DCB.showOutcome = function (won) {
  const { G, el } = DCB;
  const { grid } = DCB.roomModal(won ? "You Win" : "You Died",
    won ? "You defeated the Dungeon Boss and cleared the map." : "You were defeated on floor " + G.floor + ".", {}, false);
  grid.className = "outcome";
  grid.appendChild(el("div", { text: `Final gold ${G.gold} · Equipment Strength ${DCB.equipmentStrength(G)} · Combat Strength ${G.hero.strength} · HP ${G.hero.hp}/${G.hero.maxHp}` }));
  grid.appendChild(DCB.createFinalStatsSection(won));
  grid.appendChild(el("button", {
    id: won ? "victoryNewRun" : "defeatNewRun", class: "primary", text: "Start New Run", onclick: DCB.newRun
  }));
};

DCB.showVictoryModal = () => DCB.showOutcome(true);
DCB.showDefeatModal = () => DCB.showOutcome(false);
