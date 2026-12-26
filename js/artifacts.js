window.DCB = window.DCB || {};

DCB.EQUIPMENT = {
  ironSword: { name: "Iron Sword", price: 100, desc: "+1 permanent Strength while equipped." },
  reinforcedArmour: { name: "Reinforced Armour", price: 75, desc: "Start combat with 6 Block." },
  leatherBracers: { name: "Leather Bracers", price: 100, desc: "Block cards grant +1 Block." },
  venomRing: { name: "Venom Ring", price: 100, desc: "Apply 1 extra Poison whenever you apply Poison." },
  healingCharm: { name: "Healing Charm", price: 75, desc: "Healing cards restore 3 extra HP." },
  adventurerBoots: { name: "Adventurer Boots", price: 75, desc: "Start combat with 1 extra energy." },
  amuletOfVitality: { name: "Amulet of Vitality", price: 100, desc: "Gain 10 max HP and heal 10. Lose both bonuses on removal, down to 1 HP." }
};

DCB.equipmentStrength = G => Number(G.equipment.includes("ironSword"));

DCB.ARTIFACT_LIBRARY = {
  arcaneShieldGenerator: {
    id: "arcaneShieldGenerator", name: "Arcane Shield Generator", tier: "rare",
    desc: "Playing Barricade, Barricade+ or Force Field gives subsequent Block cards +1 Block this combat, up to +3."
  },
  masterSmithsHammer: {
    id: "masterSmithsHammer", name: "Master Smith’s Hammer", tier: "uncommon",
    desc: "Immediately choose two extra card upgrades.",
    onGain: () => DCB.showUpgradeCardModal(DCB.returnToMapAfterRoom, 2, "Master Smith’s Hammer")
  },
  twinSouls: {
    id: "twinSouls", name: "Twin Souls", tier: "uncommon",
    desc: "Immediately duplicate one card of your choice.",
    onGain: () => DCB.showDuplicateModal()
  },
  emberOfPotential: {
    id: "emberOfPotential", name: "Ember of Potential", tier: "common",
    desc: "Gain 3 max HP whenever you upgrade a card to its final level."
  },
  ancestralKnowledge: {
    id: "ancestralKnowledge", name: "Ancestral Knowledge", tier: "uncommon",
    desc: "Fully upgraded cards deal +2 damage or grant +2 Block."
  },
  scholarsQuill: {
    id: "scholarsQuill", name: "Scholar’s Quill", tier: "uncommon",
    desc: "Draw 1 on the first fully upgraded card you play each turn."
  },
  blacksmithsApron: {
    id: "blacksmithsApron", name: "Blacksmith’s Apron", tier: "common",
    desc: "Heal 5 HP whenever you upgrade a card."
  },
  unrefinedPower: {
    id: "unrefinedPower", name: "Unrefined Power", tier: "uncommon",
    desc: "Unupgraded starter Attacks deal +3 damage."
  },
  trainingManual: {
    id: "trainingManual",
    name: "Training Manual",
    tier: "common",
    desc: "The first Attack you play each combat deals +6 damage.",
  },
  mirrorShield: {
    id: "mirrorShield",
    name: "Mirror Shield",
    tier: "common",
    desc: "The first time you gain 10 or more total Block in a turn, apply 2 Poison to the enemy.",
  },
  bloodRuby: {
    id: "bloodRuby",
    name: "Blood Ruby",
    tier: "common",
    desc: "Whenever you restore HP in combat, gain 5 Block.",
  },
  luckyThread: {
    id: "luckyThread",
    name: "Lucky Thread",
    tier: "common",
    desc: "Draw 2 extra cards on the first turn of each combat.",
  },
  batteryStone: {
    id: "batteryStone",
    name: "Battery Stone",
    tier: "uncommon",
    desc: "Carry over up to 1 unused energy to your next turn.",
  },
  quietBell: {
    id: "quietBell",
    name: "Quiet Bell",
    tier: "common",
    desc: "Once per combat, the first Skill you play with a nonzero cost costs 1 less.",
  },
  spikedPlating: {
    id: "spikedPlating",
    name: "Spiked Plating",
    tier: "uncommon",
    desc: "The first time you gain 10 or more total Block in a turn, deal 5 damage with no Strength bonus.",
  },
  stoneSigil: {
    id: "stoneSigil",
    name: "Stone Sigil",
    tier: "common",
    desc: "Whenever one card gives you 6 or more Block, deal 1 damage with no Strength bonus.",
  },
  countingBeads: {
    id: "countingBeads",
    name: "Counting Beads",
    tier: "uncommon",
    desc: "Every 4th card you play each turn deals 6 damage.",
  },
};

DCB.hasArtifact = function (G, id) {
  return G.artifacts.some(artifact => artifact.id === id);
};

DCB.getArtifactPoolByTier = function (G, tier) {
  return Object.values(DCB.ARTIFACT_LIBRARY)
    .filter(artifact => artifact.tier === tier && !DCB.hasArtifact(G, artifact.id));
};

DCB.artifactRewardChoices = function (G) {
  const commons = DCB.shuffle(DCB.getArtifactPoolByTier(G, "common"));
  const uncommons = DCB.shuffle(DCB.getArtifactPoolByTier(G, "uncommon"));
  const choices = commons.splice(0, 2);
  const rares = DCB.getArtifactPoolByTier(G, "rare");
  if (rares.length && Math.random() < 0.1) choices.push(DCB.shuffle(rares)[0]);
  choices.push(...uncommons.slice(0, 3 - choices.length));
  return DCB.shuffle([...choices, ...commons].slice(0, 3));
};

DCB.addArtifact = function (G, artifactId) {
  const artifact = DCB.ARTIFACT_LIBRARY[artifactId];
  if (!artifact || DCB.hasArtifact(G, artifactId)) return null;

  G.artifacts.push({ id: artifact.id, name: artifact.name, desc: artifact.desc });
  DCB.log(G, `You gain ${artifact.name}.`);

  if (artifact.onGain) {
    artifact.onGain(G);
  }

  return artifact;
};

DCB.resetArtifactCombatState = function (G) {
  G.hero.strength = 0;
  G.hero.nextTurnEnergy = 0;
  G.pendingDiscard = 0;
  G.artifactCombatState = {
    envenom: 0,
    blockBonus: 0,
    firstHeroTurn: true,
    trainingManualUsed: false,
    quietBellUsed: false,
    retainBlockNextTurn: 0,
  };
};

DCB.resetArtifactTurnState = function (G) {
  G.artifactTurnState = {
    drawCardsPlayed: new Set(),
    heroBlockGained: 0,
    cardsPlayedThisTurn: 0,
    mirrorShieldTriggered: false,
    spikedPlatingTriggered: false,
  };
};
