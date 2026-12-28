window.DCB = window.DCB || {};

DCB.nextCardInstanceId = 1;

DCB.makeCard = function (id) {
  return {
    ...DCB.CARD_LIBRARY[id],
    instanceId: DCB.nextCardInstanceId++
  };
};

DCB.setCardToLibraryEntry = function (card, id) {
  const baseCard = DCB.CARD_LIBRARY[id];
  if (!baseCard) return card;

  // Temporary forms must not inherit upgrade or play flags from the original.
  for (const key of Object.keys(card)) {
    if (key !== "instanceId") delete card[key];
  }
  return Object.assign(card, baseCard);
};

DCB.G = {
  floor: 0,
  nodeType: "start",
  turn: "hero",
  energy: 3,
  maxEnergy: 3,
  gold: 50,
  deck: [],
  discard: [],
  hand: [],
  equipment: [],
  artifacts: [],
  artifactCombatState: {},
  artifactTurnState: {},
  currentPlayingCard: null,
  hero: { hp: 50, maxHp: 50, block: 0, poison: 0, strength: 0, nextTurnEnergy: 0 },
  enemy: { name: "Goblin", hp: 30, maxHp: 30, block: 0, poison: 0, strength: 0 },
  enemyIntent: null,
  heroEffect: null,
  over: false,
  map: [],
  currentMapRow: -1,
  currentMapNodeId: null,
  shopOfferNodeId: null,
  shopOffers: [],
  runComplete: false,
  statsReported: false,
  personalStatsReported: false,
};

DCB.resetArtifactCombatState(DCB.G);
DCB.resetArtifactTurnState(DCB.G);

DCB.log = function (G, msg, muted = false) {
  const logBox = document.getElementById("log");
  const p = document.createElement("p");
  p.textContent = msg;
  if (muted) p.classList.add("muted");
  logBox.appendChild(p);
  logBox.scrollTop = logBox.scrollHeight;
};

DCB.lockBoard = function (locked) {
  const board = document.getElementById("gameBoard");
  if (board) board.inert = locked;
  if (locked) {
    const dialog = document.getElementById("overlay")?.children[0];
    dialog?.setAttribute("tabindex", "-1");
    dialog?.focus?.();
  }
};

DCB.closeOverlay = function () {
  DCB.lockBoard(false);
  const existing = document.getElementById("overlay");
  if (existing) existing.remove();
};

DCB.isCombatNode = function (nodeType) {
  return nodeType === "fight" || nodeType === "elite" || nodeType === "boss";
};

DCB.applyPoison = function (G, who, amount) {
  const target = who === "hero" ? G.hero : G.enemy;
  let poisonAmount = amount;

  if (who === "enemy" && G.equipment.includes("venomRing")) {
    poisonAmount += 1;
    DCB.log(G, "Venom Ring adds +1 Poison.", true);
  }

  target.poison = DCB.clamp(target.poison + poisonAmount, 0, 999);
  DCB.log(G, `${who === "hero" ? "You" : G.enemy.name} gain${poisonAmount === 1 ? "s" : ""} ${poisonAmount} Poison.`);
};

DCB.gainBlock = function (G, who, amount, { fromCard = true } = {}) {
  const target = who === "hero" ? G.hero : G.enemy;
  const card = fromCard ? G.currentPlayingCard : null;
  let blockAmount = amount;

  if (who === "hero" && card) {
    blockAmount += G.artifactCombatState.blockBonus;
    if (G.equipment.includes("leatherBracers")) blockAmount++;
    if (card.level === 2 && DCB.hasArtifact(G, "ancestralKnowledge")) blockAmount += 2;
  }

  target.block = DCB.clamp(target.block + blockAmount, 0, 999);
  DCB.log(G, `${who === "hero" ? "You" : G.enemy.name} gain${blockAmount === 1 ? "s" : ""} ${blockAmount} Block.`);

  if (who === "hero" && G.turn === "hero") {
    if (
      DCB.hasArtifact(G, "stoneSigil") &&
      card?.type === "Skill" &&
      blockAmount >= 6 &&
      !G.over
    ) {
      DCB.log(G, "Stone Sigil deals 1 damage.", true);
      DCB.dealDamage(G, "enemy", 1, { ignoreStrength: true });
      if (G.over) return;
    }

    G.artifactTurnState.heroBlockGained += blockAmount;

    if (
      DCB.hasArtifact(G, "mirrorShield") &&
      !G.artifactTurnState.mirrorShieldTriggered &&
      G.artifactTurnState.heroBlockGained >= 10 &&
      !G.over
    ) {
      G.artifactTurnState.mirrorShieldTriggered = true;
      DCB.log(G, "Mirror Shield applies 2 Poison.", true);
      DCB.applyPoison(G, "enemy", 2);
    }

    if (
      DCB.hasArtifact(G, "spikedPlating") &&
      !G.artifactTurnState.spikedPlatingTriggered &&
      G.artifactTurnState.heroBlockGained >= 10 &&
      !G.over
    ) {
      G.artifactTurnState.spikedPlatingTriggered = true;
      DCB.log(G, "Spiked Plating deals 5 damage.", true);
      DCB.dealDamage(G, "enemy", 5, { ignoreStrength: true });
    }
  }
};

DCB.healTarget = function (G, who, amount) {
  const target = who === "hero" ? G.hero : G.enemy;
  if (who === "hero" && G.currentPlayingCard && G.equipment.includes("healingCharm")) amount += 3;
  const before = target.hp;
  target.hp = DCB.clamp(target.hp + amount, 0, target.maxHp);
  const healed = target.hp - before;
  DCB.log(G, `${who === "hero" ? "You" : G.enemy.name} heal${healed === 1 ? "s" : ""} ${healed} HP.`);

  if (
    who === "hero" &&
    healed > 0 &&
    DCB.hasArtifact(G, "bloodRuby") &&
    DCB.isCombatNode(G.nodeType) &&
    !G.over
  ) {
    DCB.log(G, "Blood Ruby grants 5 Block.", true);
    DCB.gainBlock(G, "hero", 5, { fromCard: false });
  }
};

DCB.heroStrength = function (G) {
  return G.hero.strength + DCB.equipmentStrength(G) - (G.heroEffect?.type === "weaken" ? 2 : 0);
};

DCB.dealDamage = function (G, who, baseAmount, options = {}) {
  const target = who === "enemy" ? G.enemy : G.hero;
  let damageBonus = 0;
  if (who === "enemy" && !options.ignoreStrength) {
    const card = G.currentPlayingCard;
    if (card?.type === "Attack" && card.level === 0 && DCB.hasArtifact(G, "unrefinedPower")) damageBonus += 3;
    if (card?.level === 2 && DCB.hasArtifact(G, "ancestralKnowledge")) damageBonus += 2;
  }

  if (
    who === "enemy" &&
    G.currentPlayingCard &&
    G.currentPlayingCard.type === "Attack" &&
    DCB.hasArtifact(G, "trainingManual") &&
    !G.artifactCombatState.trainingManualUsed
  ) {
    damageBonus += 6;
    G.artifactCombatState.trainingManualUsed = true;
    DCB.log(G, "Training Manual adds +6 damage.", true);
  }

  const strengthBonus = options.ignoreStrength ? 0 : (who === "enemy" ? DCB.heroStrength(G) : G.enemy.strength);
  const amount = Math.max(0, baseAmount + damageBonus + strengthBonus);

  if (amount === 0) {
    DCB.log(G, "No damage dealt.", true);
    return;
  }

  const blocked = Math.min(target.block, amount);
  target.block -= blocked;
  const remaining = amount - blocked;

  if (remaining > 0) {
    target.hp = DCB.clamp(target.hp - remaining, 0, target.maxHp);
  }

  const attackerName = who === "enemy" ? "You" : G.enemy.name;
  const targetName = who === "enemy" ? G.enemy.name : "you";

  let msg = `${attackerName} deal${attackerName === "You" ? "" : "s"} ${amount} damage to ${targetName}.`;
  if (blocked > 0) msg += ` (${blocked} blocked)`;
  DCB.log(G, msg);

  if (target.hp <= 0) {
    const result = who === "enemy" ? "win" : "lose";
    DCB.endBattle(G, result);
  }
};

DCB.startOfTurnPoison = function (G, who) {
  const target = who === "hero" ? G.hero : G.enemy;
  if (target.poison > 0) {
    const dmg = target.poison;
    target.hp = DCB.clamp(target.hp - dmg, 0, target.maxHp);
    DCB.log(G, `${who === "hero" ? "You" : G.enemy.name} take${dmg === 1 ? "s" : ""} ${dmg} poison damage.`);
    target.poison = Math.max(0, target.poison - 1);

    if (target.hp <= 0) {
      const result = who === "enemy" ? "win" : "lose";
      DCB.endBattle(G, result);
    }
  }
};

DCB.makeStarterDeck = function () {
  const ids = [
    "strike", "strike", "strike", "strike", "defend", "defend", "defend",
    "defend", "quickStrike", "poisonDart", "antidote", "heal", "barricade"
  ];
  return DCB.shuffle(ids.map(id => DCB.makeCard(id)));
};

DCB.getCurrentDeckSize = function () {
  return DCB.G.deck.length + DCB.G.discard.length + DCB.G.hand.length;
};

DCB.getDifficultyFloor = function (visibleFloor) {
  const span = Math.max(1, DCB.MAP_TEMPLATE.length - 1);
  return 1 + 5 * DCB.clamp(visibleFloor - 1, 0, span) / span;
};

DCB.formatPercent = function (value) {
  return Number.isFinite(value) ? `${Number(value).toFixed(1)}%` : "--";
};

DCB.formatNumber = function (value) {
  return Number.isFinite(value) ? Number(value).toLocaleString() : "--";
};

DCB.formatDecimal = function (value) {
  return Number.isFinite(value) ? Number(value).toFixed(1) : "--";
};

DCB.defaultPersonalStats = function () {
  return {
    runs: 0,
    wins: 0,
    currentWinningStreak: 0,
    highestWinningStreak: 0
  };
};

DCB.loadPersonalStats = function () {
  try {
    const storedStats = JSON.parse(localStorage.getItem("dcbPersonalStats") || "null");
    return {
      ...DCB.defaultPersonalStats(),
      ...(storedStats || {})
    };
  } catch (error) {
    return DCB.defaultPersonalStats();
  }
};

DCB.savePersonalStats = function (stats) {
  try {
    localStorage.setItem("dcbPersonalStats", JSON.stringify(stats));
  } catch (error) {
    DCB.log(DCB.G, "Personal stats could not be saved in this browser.", true);
  }
};

DCB.recordPersonalRun = function (won) {
  if (DCB.G.personalStatsReported) return DCB.loadPersonalStats();

  const stats = DCB.loadPersonalStats();
  stats.runs += 1;

  if (won) {
    stats.wins += 1;
    stats.currentWinningStreak += 1;
    stats.highestWinningStreak = Math.max(stats.highestWinningStreak, stats.currentWinningStreak);
  } else {
    stats.currentWinningStreak = 0;
  }

  DCB.G.personalStatsReported = true;
  DCB.savePersonalStats(stats);
  return stats;
};

DCB.createFinalStatsSection = function (won) {
  const deckSize = DCB.getCurrentDeckSize();
  const personalStats = DCB.recordPersonalRun(won);
  const section = document.createElement("div");
  section.className = "finalStats";
  section.innerHTML = `
    <div class="finalStatsHeader">Your Run Stats</div>
    <div class="finalStatsGrid">
      <div class="statTile yourStat">
        <div class="statLabel">Your Runs</div>
        <div class="statValue">${DCB.formatNumber(personalStats.runs)}</div>
      </div>
      <div class="statTile yourStat">
        <div class="statLabel">Your Wins</div>
        <div class="statValue">${DCB.formatNumber(personalStats.wins)}</div>
      </div>
      <div class="statTile yourStat">
        <div class="statLabel">Highest Winning Streak</div>
        <div class="statValue">${DCB.formatNumber(personalStats.highestWinningStreak)}</div>
      </div>
    </div>
    <div class="finalStatsHeader">Global Run Stats</div>
    <div class="finalStatsGrid">
      <div class="statTile">
        <div class="statLabel">Number of runs</div>
        <div class="statValue" data-stat="runs">...</div>
      </div>
      <div class="statTile">
        <div class="statLabel">Win ratio</div>
        <div class="statValue" data-stat="winRatio">...</div>
      </div>
      <div class="statTile">
        <div class="statLabel">Average winning deck size</div>
        <div class="statValue" data-stat="averageWinningDeckSize">...</div>
      </div>
      <div class="statTile yourStat">
        <div class="statLabel">Your deck size</div>
        <div class="statValue">${deckSize}</div>
      </div>
    </div>
    <div class="mini" data-stat="status">Reporting this run...</div>
  `;

  DCB.reportCompletedRun(won, deckSize, section);
  return section;
};

DCB.renderGlobalStats = function (section, stats) {
  section.querySelector('[data-stat="runs"]').textContent = DCB.formatNumber(stats.runs);
  section.querySelector('[data-stat="winRatio"]').textContent = DCB.formatPercent(stats.winRatio);
  section.querySelector('[data-stat="averageWinningDeckSize"]').textContent =
    stats.averageWinningDeckSize === null ? "--" : DCB.formatDecimal(stats.averageWinningDeckSize);
};

DCB.reportCompletedRun = async function (won, deckSize, section) {
  const status = section.querySelector('[data-stat="status"]');

  if (DCB.G.statsReported) {
    status.textContent = "Run already reported.";
    return;
  }

  try {
    const response = await fetch("/api/stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ won, deckSize })
    });

    if (!response.ok) throw new Error("Stats request failed.");

    const stats = await response.json();
    DCB.G.statsReported = true;
    DCB.renderGlobalStats(section, stats);
    status.textContent = "Includes this completed run.";
  } catch (error) {
    status.textContent = "Global stats are unavailable right now.";
  }
};

DCB.drawCards = function (G, n) {
  for (let i = 0; i < n; i++) {
    if (G.deck.length === 0) {
      if (G.discard.length === 0) break;
      // Hold played draw cards out of reshuffles until next turn, even in tiny decks.
      const held = G.artifactTurnState.drawCardsPlayed;
      G.deck = DCB.shuffle(G.discard.filter(card => !held.has(card)));
      if (!G.deck.length) break;
      G.discard = G.discard.filter(card => held.has(card));
      DCB.log(G, "Shuffled discard into deck.", true);
    }
    const card = G.deck.pop();
    if (card) G.hand.push(card);
  }
};

DCB.discardHand = function (G) {
  while (G.hand.length) {
    G.discard.push(G.hand.pop());
  }
};

DCB.removeCardFromHand = function (instanceId) {
  const idx = DCB.G.hand.findIndex(card => card.instanceId === instanceId);
  if (idx === -1) return null;
  const [removed] = DCB.G.hand.splice(idx, 1);
  return removed;
};

DCB.getRequiredHandCards = function (G) {
  // A required card that cannot be played must not trap the hero in this turn.
  return G.hand.filter(card => card.mustPlayBeforeEndTurn && !cardPlayState(G, card).reason);
};

DCB.getCardsPlayedThisTurn = function (G) {
  return Number.isFinite(G.artifactTurnState.cardsPlayedThisTurn)
    ? G.artifactTurnState.cardsPlayedThisTurn
    : 0;
};

DCB.afterCardPlayed = function (G) {
  G.artifactTurnState.cardsPlayedThisTurn = DCB.getCardsPlayedThisTurn(G) + 1;

  if (
    DCB.hasArtifact(G, "countingBeads") &&
    G.artifactTurnState.cardsPlayedThisTurn % 4 === 0 &&
    !G.over
  ) {
    DCB.log(G, "Counting Beads deals 6 damage.", true);
    DCB.dealDamage(G, "enemy", 6, { ignoreStrength: true });
  }
};

const enemyModifiers = {
  fatigue: "Fatigue · Draw 1 fewer card next turn",
  disarm: "Disarm · 1 energy total for Attacks next turn. Attack follows.",
  shatter: "Shatter · No Block carries over. Attack follows.",
  weaken: "Weaken · −2 Strength next turn"
};

DCB.rollEnemyIntent = function (G, forceAttack = false) {
  const f = DCB.getDifficultyFloor(G.floor);
  const attackBase = 6 + Math.floor((f - 1) * 1.5);
  const bigAttack = 10 + Math.floor((f - 1) * 2);
  const blockAmt = 6 + Math.floor((f - 1) * 1.2);
  const poisonAmt = 2 + Math.floor((f - 1) * 0.6);
  const strength = G.enemy.strength;

  const attack = { type: "attack", damage: attackBase + strength, label: `Attack (${attackBase + strength})`, do: () => DCB.dealDamage(G, "hero", attackBase), w: 5 };
  if (forceAttack) return attack;
  const options = [
    attack,
    { type: "block", label: `Guard (+${blockAmt} Block)`, do: () => DCB.gainBlock(G, "enemy", blockAmt), w: 3 },
    { type: "big", damage: bigAttack + strength, label: `Heavy Hit (${bigAttack + strength})`, do: () => DCB.dealDamage(G, "hero", bigAttack), w: 2 },
    {
      type: "poison",
      damage: 4 + strength,
      label: `Toxic Jab (${4 + strength} + ${poisonAmt} Poison)`,
      do: () => {
        DCB.dealDamage(G, "hero", 4);
        if (!G.over) DCB.applyPoison(G, "hero", poisonAmt);
      },
      w: 3
    },
  ];

  const total = options.reduce((sum, option) => sum + option.w, 0);
  let r = Math.random() * total;
  for (const option of options) {
    r -= option.w;
    if (r > 0) continue;
    // After the ordinary weighted roll, eligible moves have a 20% total
    // chance of one modifier, split equally (5% each). Toxic Jab is exempt.
    if (option.type !== "poison" && Math.random() < 0.2) {
      const effects = Object.keys(enemyModifiers);
      option.modifier = effects[DCB.rng(0, effects.length - 1)];
    }
    return option;
  }
  return options[0];
};

DCB.startHeroTurn = function (G, modifier = null) {
  G.turn = "hero";
  G.heroEffect = modifier ? { type: modifier } : null;
  if (modifier === "disarm") G.heroEffect.attackEnergy = 1;
  DCB.resetArtifactTurnState(G);
  G.energy = G.maxEnergy + (G.hero.nextTurnEnergy || 0);

  if (G.artifactCombatState.firstHeroTurn && G.equipment.includes("adventurerBoots")) {
    G.energy += 1;
    DCB.log(G, "Adventurer Boots gives +1 energy this turn.", true);
  }

  if (G.hero.nextTurnEnergy > 0) {
    DCB.log(G, `You gain +${G.hero.nextTurnEnergy} bonus energy this turn.`, true);
    G.hero.nextTurnEnergy = 0;
  }

  DCB.log(G, "— Your turn —", true);

  if (modifier === "shatter") G.artifactCombatState.retainBlockNextTurn = 0;
  if (G.artifactCombatState.retainBlockNextTurn) {
    G.hero.block = Math.min(G.hero.block, G.artifactCombatState.retainBlockNextTurn);
    G.artifactCombatState.retainBlockNextTurn = 0;
    if (G.hero.block > 0) {
      DCB.log(G, `You retain ${G.hero.block} Block.`, true);
    }
  } else {
    G.hero.block = 0;
  }

  if (G.artifactCombatState.firstHeroTurn && G.equipment.includes("reinforcedArmour")) {
    DCB.gainBlock(G, "hero", 6);
  }

  DCB.startOfTurnPoison(G, "hero");
  if (G.over) return;

  const lucky = G.artifactCombatState.firstHeroTurn && DCB.hasArtifact(G, "luckyThread");
  DCB.drawCards(G, (lucky ? 7 : 5) - (modifier === "fatigue" ? 1 : 0));
  if (lucky) {
    DCB.log(G, "Lucky Thread draws 2 extra cards.", true);
  }
  G.artifactCombatState.firstHeroTurn = false;

  G.enemyIntent = DCB.rollEnemyIntent(G, modifier === "disarm" || modifier === "shatter");
  DCB.renderAll();
};

DCB.endHeroTurn = function (G) {
  if (G.over || G.pendingDiscard || G.turn !== "hero" || !DCB.isCombatNode(G.nodeType)) return;

  const requiredCards = DCB.getRequiredHandCards(G);
  if (requiredCards.length > 0) {
    DCB.log(G, `You must play ${requiredCards[0].name} before ending your turn.`, true);
    DCB.renderAll();
    return;
  }

  if (DCB.hasArtifact(G, "batteryStone") && G.energy > 0) {
    const carriedEnergy = Math.min(1, G.energy);
    G.hero.nextTurnEnergy = (G.hero.nextTurnEnergy || 0) + carriedEnergy;
    DCB.log(G, `Battery Stone carries ${carriedEnergy} unused energy forward.`, true);
  }

  DCB.discardHand(G);
  G.heroEffect = null;
  G.turn = "enemy";
  DCB.renderAll();
  DCB.enemyTurn(G);
};

DCB.enemyTurn = function (G) {
  if (G.over) return;

  DCB.log(G, `— ${G.enemy.name}'s turn —`, true);

  G.enemy.block = 0;
  DCB.startOfTurnPoison(G, "enemy");
  if (G.over) return;

  if (!G.enemyIntent) {
    G.enemyIntent = DCB.rollEnemyIntent(G);
  }

  const intent = G.enemyIntent;
  DCB.log(G, `${G.enemy.name} uses: ${intent.label}${intent.modifier ? " · " + enemyModifiers[intent.modifier] : ""}`);
  intent.do();
  if (!G.over) DCB.startHeroTurn(G, intent.modifier);
};

function cardPlayState(G, card) {
  const quietBellDiscount = card.type === "Skill" && card.cost > 0 &&
    !G.artifactCombatState.quietBellUsed && DCB.hasArtifact(G, "quietBell");
  const cost = quietBellDiscount ? card.cost - 1 : card.cost;
  const disarmed = card.type === "Attack" && G.heroEffect?.type === "disarm";
  let reason = "";
  if (card.unplayable) reason = "Cannot be played";
  else if (disarmed && cost > G.heroEffect.attackEnergy) reason = "Disarm limits Attacks to 1 energy in total this turn";
  else if (cost > G.energy) reason = "Not enough energy";
  return { cost, quietBellDiscount, disarmed, reason };
}

DCB.playCardAtIndex = function (G, idx) {
  if (G.over || G.pendingDiscard || G.turn !== "hero" || !DCB.isCombatNode(G.nodeType)) return;

  const card = G.hand[idx];
  if (!card) return;
  const { cost, quietBellDiscount, disarmed, reason } = cardPlayState(G, card);
  if (reason) {
    DCB.log(G, `${card.name}: ${reason}.`, true);
    return;
  }

  G.energy -= cost;
  if (disarmed) G.heroEffect.attackEnergy -= cost;
  G.hand.splice(idx, 1);
  G.discard.push(card);
  if (card.draws || card.id === "secondWind") G.artifactTurnState.drawCardsPlayed.add(card);

  DCB.log(G, `You play ${card.name}.`);
  if (quietBellDiscount) {
    G.artifactCombatState.quietBellUsed = true;
    DCB.log(G, "Quiet Bell reduces its cost by 1.", true);
  }

  G.currentPlayingCard = card;
  const fullyUpgraded = card.level === 2;
  card.play(G, card);
  G.currentPlayingCard = null;

  if (!G.over && card.type === "Attack" && G.artifactCombatState.envenom) {
    DCB.applyPoison(G, "enemy", G.artifactCombatState.envenom);
  }
  if (!G.over) DCB.afterCardPlayed(G);
  if (!G.over && fullyUpgraded && !G.artifactTurnState.quillUsed && DCB.hasArtifact(G, "scholarsQuill")) {
    G.artifactTurnState.quillUsed = true;
    G.artifactTurnState.drawCardsPlayed.add(card);
    DCB.drawCards(G, 1);
  }
  if (!G.over && G.pendingDiscard) DCB.showDiscardOneCardModal(G.pendingDiscard);
  DCB.renderAll();
};

DCB.makeEnemyForNode = function (nodeType, mapRow) {
  const baseNames = ["Goblin", "Skeleton", "Bandit", "Cultist", "Wraith"];
  const eliteNames = ["Brute", "Assassin", "Guardian", "Warlock", "Executioner"];
  const visibleFloor = mapRow + 1;
  const f = DCB.getDifficultyFloor(visibleFloor);

  if (nodeType === "boss") {
    let hp = 90 + f * 8;
    return {
      name: "Dungeon Boss",
      hp,
      maxHp: hp,
      block: 0,
      poison: 0,
      strength: 3 + Math.floor(f / 2)
    };
  }

  const isElite = nodeType === "elite";
  const name = isElite
    ? `Elite ${eliteNames[(visibleFloor - 1) % eliteNames.length]}`
    : baseNames[(visibleFloor - 1) % baseNames.length];

  let hp = 26 + Math.floor(f * 6) + DCB.rng(-2, 4);
  let strength = Math.floor((f - 1) / 3);

  if (isElite) {
    hp = Math.floor(hp * 1.4);
    strength += 1;
  }

  return {
    name,
    hp,
    maxHp: hp,
    block: 0,
    poison: 0,
    strength
  };
};

DCB.endBattle = function (G, result) {
  if (G.over || !DCB.isCombatNode(G.nodeType)) return;
  G.over = true;
  G.heroEffect = null;
  G.enemyIntent = null;

  if (result === "win") {
    const f = DCB.getDifficultyFloor(G.floor);
    let goldEarned = 15 + Math.floor(f * 2);

    if (G.nodeType === "elite") {
      G.defeatedElite = true;
      goldEarned = 30 + Math.floor(f * 3);
    } else if (G.nodeType === "boss") {
      goldEarned = 75 + Math.floor(f * 5);
    }

    G.gold += goldEarned;

    DCB.log(G, `You defeated the ${G.enemy.name}!`);
    DCB.log(G, `You gain ${goldEarned} gold.`, true);

    if (G.nodeType === "boss") {
      G.runComplete = true;
      DCB.showVictoryModal();
    } else {
      DCB.resetCombatStateAfterBattle(G);
      const next = G.nodeType === "elite"
        ? () => DCB.showArtifactRewardModal(DCB.artifactRewardChoices(G))
        : DCB.returnToMapAfterRoom;
      DCB.showUpgradeCardModal(next, 1, `Victory · +${goldEarned} gold`, { battleReward: true });
    }
  } else {
    DCB.log(G, `You were defeated on Map Row ${G.floor}.`);
    document.getElementById("endTurnBtn").disabled = true;
    G.runComplete = true;
    DCB.showDefeatModal();
  }

  DCB.renderAll();
};

// New prints use the card ID; keep the original eight asset names.
const originalPrints = {
  strike: "sword", defend: "shield", quickStrike: "bolt", poisonDart: "venom",
  antidote: "leaf", healingPotion: "potion", barricade: "wall", tactician: "scroll"
};

DCB.drawCardFace = function (node, card, cost = card.cost) {
  const { el } = DCB;
  const print = originalPrints[card.id] || card.id;
  const level = ["Level 1", "Level 2", "Final"][card.level] || "Special";
  node.appendChild(el("span", { class: "top" }, [
    el("span", { class: "cost", text: String(cost), "aria-label": cost + " energy" }),
    el("span", { class: "cname", text: card.name })
  ]));
  node.appendChild(el("img", { class: "cardArt", src: "assets/" + print + ".svg", alt: "" }));
  node.appendChild(el("span", { class: "desc", text: card.desc }));
  node.appendChild(el("span", { class: "ctype", text: card.type + " · " + level }));
};

function heroStatus(effect) {
  switch (effect?.type) {
    case "fatigue": return "Fatigue · Starting draw −1";
    case "disarm": return `Disarm · Attack energy ${effect.attackEnergy}/1`;
    case "shatter": return "Shatter · No Block carried over";
    case "weaken": return "Weaken · −2 Strength this turn";
    default: return "";
  }
}

DCB.renderAll = function () {
  const { G } = DCB;
  const byId = id => document.getElementById(id);
  const show = (id, value) => { byId(id).textContent = value; };
  show("floorText", `Floor ${G.floor}/${G.map.length}`);
  show("nodeText", DCB.nodeLabel(G.nodeType));
  show("goldText", G.gold + " gold");
  show("energyText", `Energy ${G.energy}/${G.maxEnergy}`);
  show("deckText", "Draw pile " + G.deck.length);
  show("discardText", "Discard " + G.discard.length);
  show("artifactText", "Artifacts " + G.artifacts.length);
  show("gearCount", "Equipment " + G.equipment.length + "/3");
  const penalty = G.heroEffect?.type === "weaken" ? " · Weaken −2" : "";
  show("strengthText", `Strength · Equipment +${DCB.equipmentStrength(G)} · Combat +${G.hero.strength}${penalty}`);
  show("enemyName", G.enemy.name);
  for (const side of ["hero", "enemy"]) {
    const actor = G[side];
    show(side + "HpText", `${actor.hp} / ${actor.maxHp} HP`);
    byId(side + "HpFill").style.width = DCB.clamp(actor.hp / actor.maxHp * 100, 0, 100) + "%";
    show(side + "BlockText", "Block " + actor.block);
    show(side + "PoisonText", "Poison " + actor.poison);
    const strength = side === "hero" ? DCB.heroStrength(G) : actor.strength;
    show(side + "Strength", `Strength ${strength < 0 ? "−" : "+"}${Math.abs(strength)}`);
  }

  const inCombat = DCB.isCombatNode(G.nodeType);
  const requiredCards = DCB.getRequiredHandCards(G);
  const active = inCombat && !G.over;
  for (const id of ["enemyPanel", "foe", "turn"]) byId(id).hidden = !active;
  byId("openMap").hidden = active;
  const [move, effect] = active && G.enemyIntent
    ? G.enemyIntent.label.split(" (") : ["Choose your path", ""];
  show("intentText", active && G.enemyIntent ? `Enemy: ${move}` : move);
  show("intentEffect", effect.replace(")", "").replace(/^(\d+)/, "$1 damage"));
  const lethalPoison = active && G.enemy.poison >= G.enemy.hp;
  const modifier = active && !lethalPoison && G.enemyIntent?.modifier;
  show("intentModifier", modifier ? enemyModifiers[modifier] : "");
  show("heroStatus", active ? heroStatus(G.heroEffect) : "");
  let forecast = "";
  if (lethalPoison) {
    forecast = "Poison defeats the enemy before it acts";
  } else if (active && G.enemyIntent?.damage && G.hero.block) {
    const through = G.enemyIntent.damage - G.hero.block;
    if (through > 0) forecast = `${through} damage through Block`;
    else forecast = G.enemyIntent.type === "poison" ? "Hit blocked · Poison still applies" : "Hit fully blocked";
  }
  show("blockForecast", forecast);

  const endTurnBtn = document.getElementById("endTurnBtn");
  endTurnBtn.disabled =
    (DCB.G.over || DCB.G.pendingDiscard > 0 || DCB.G.turn !== "hero" || !inCombat || DCB.G.runComplete || requiredCards.length > 0);
  endTurnBtn.title = requiredCards.length > 0
    ? `Play ${requiredCards[0].name} before ending your turn.`
    : "";

  const gearShelf = document.getElementById("gearShelf");
  function shelf(container, title, items) {
    container.innerHTML = "";
    if (!items.length) return;
    container.appendChild(DCB.el("h3", { text: title }));
    for (const item of items) {
      container.appendChild(DCB.el("strong", { text: item.name }));
      container.appendChild(DCB.el("span", { text: item.desc }));
    }
  }
  shelf(gearShelf, "Equipment", G.equipment.map(id => DCB.EQUIPMENT[id]));
  shelf(byId("artifactShelf"), "Artifacts", G.artifacts);
  const { envenom, blockBonus, retainBlockNextTurn } = G.artifactCombatState;
  show("combatEffects", [
    active && `Cards played this turn ${DCB.getCardsPlayedThisTurn(G)}`,
    envenom && `Attacks apply ${envenom} Poison`,
    blockBonus && `Block cards +${blockBonus}`,
    retainBlockNextTurn && modifier !== "shatter" && `Retain ${retainBlockNextTurn === Infinity ? "all" : "up to " + retainBlockNextTurn} unused Block next turn`,
    G.hero.nextTurnEnergy && `Next turn +${G.hero.nextTurnEnergy} energy`
  ].filter(Boolean).join(" · "));

  const handEl = document.getElementById("hand");
  handEl.innerHTML = "";

  DCB.G.hand.forEach((card, idx) => {
    const { cost, reason } = cardPlayState(G, card);
    const canPlay = active && !G.pendingDiscard && G.turn === "hero" && !reason;
    const tagClass = card.type.toLowerCase();

    const node = DCB.el("button", {
      class: "card " + tagClass + (canPlay ? "" : " disabled"),
      title: reason || (canPlay ? "Click to play" : "Cannot play now")
    });

    node.disabled = !canPlay;
    DCB.drawCardFace(node, card, cost);

    node.addEventListener("click", event => {
      if (!canPlay) return;
      DCB.playCardAtIndex(G, idx);
      if (event?.detail === 0 && !byId("overlay")) {
        const next = handEl.children[idx];
        const fallback = handEl.querySelector(":enabled") || endTurnBtn;
        (next && !next.disabled ? next : fallback).focus();
      }
    });

    handEl.appendChild(node);
  });
};

DCB.newRun = function () {
  DCB.closeOverlay();

  DCB.G.floor = 0;
  DCB.G.defeatedElite = false;
  DCB.G.nodeType = "start";
  DCB.G.turn = "hero";
  DCB.G.energy = 3;
  DCB.G.maxEnergy = 3;
  DCB.G.gold = 50;
  DCB.G.deck = DCB.makeStarterDeck();
  DCB.G.discard = [];
  DCB.G.hand = [];
  DCB.G.equipment = [];
  DCB.G.artifacts = [];
  DCB.G.currentPlayingCard = null;
  DCB.G.hero = { hp: 50, maxHp: 50, block: 0, poison: 0, strength: 0, nextTurnEnergy: 0 };
  DCB.resetArtifactCombatState(DCB.G);
  DCB.resetArtifactTurnState(DCB.G);
  DCB.G.enemy = { name: "No Enemy", hp: 1, maxHp: 1, block: 0, poison: 0, strength: 0 };
  DCB.G.enemyIntent = null;
  DCB.G.heroEffect = null;
  DCB.G.over = false;
  DCB.G.map = DCB.generateMapFromTemplate();
  DCB.G.currentMapRow = -1;
  DCB.G.currentMapNodeId = null;
  DCB.G.shopOfferNodeId = null;
  DCB.G.shopOffers = [];
  DCB.G.runComplete = false;
  DCB.G.statsReported = false;
  DCB.G.personalStatsReported = false;

  const logBox = document.getElementById("log");
  logBox.innerHTML = "";
  DCB.log(DCB.G, "Welcome to the Dungeon Card Battler!", true);
  DCB.log(DCB.G, "Choose your path on the dungeon map.", true);

  DCB.showMapModal();
  DCB.renderAll();
};

document.addEventListener("DOMContentLoaded", () => {
  const endTurnBtn = document.getElementById("endTurnBtn");
  const newRunBtn = document.getElementById("newRunBtn");
  const showMapBtn = document.getElementById("showMapBtn");
  const showDeckBtn = document.getElementById("showDeckBtn");

  endTurnBtn.addEventListener("click", () => DCB.endHeroTurn(DCB.G));
  newRunBtn.addEventListener("click", () => {
    if (window.confirm("Abandon this run and start a new one?")) DCB.newRun();
  });
  document.getElementById("openMap").addEventListener("click", () => DCB.showMapModal());
  const journal = document.getElementById("journal");
  const toggle = document.getElementById("logBtn");
  function toggleLog() {
    journal.hidden = !journal.hidden;
    toggle.setAttribute("aria-expanded", String(!journal.hidden));
    const log = document.getElementById("log");
    log.scrollTop = log.scrollHeight;
    (journal.hidden ? toggle : log).focus();
  }
  toggle.addEventListener("click", toggleLog);
  document.getElementById("closeLog").addEventListener("click", toggleLog);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !journal.hidden && !document.getElementById("overlay")) toggleLog();
  });
  showMapBtn.addEventListener("click", () => DCB.showMapModal());
  showDeckBtn.addEventListener("click", () => DCB.showDeckListModal(() => showDeckBtn.focus()));
  window.addEventListener("resize", DCB.rerenderOpenMapOnResize);

  DCB.newRun();
  DCB.renderAll();
});
