window.DCB = window.DCB || {};

DCB.CARD_LIBRARY = {};
DCB.SPECIAL_CARDS = [];

(() => {
  const library = DCB.CARD_LIBRARY;
  const attack = (id, name, cost, desc, play) => ({ id, name, cost, desc, play, type: "Attack" });
  const skill = (id, name, cost, desc, play) => ({ id, name, cost, desc, play, type: "Skill" });
  const path = (...cards) => cards.forEach((card, level) => {
    library[card.id] = { ...card, level, next: cards[level + 1]?.id };
  });
  const special = card => {
    DCB.SPECIAL_CARDS.push(card.id);
    library[card.id] = card;
  };
  const hit = amount => G => DCB.dealDamage(G, "enemy", amount);
  const guard = amount => G => DCB.gainBlock(G, "hero", amount);
  const draw = card => ({ ...card, draws: true });
  const once = (card, spent = "exhausted") => ({
    ...card,
    desc: card.desc + " Once per battle.",
    play(G, copy) {
      // Transform before a possible lethal trigger so cleanup can restore this copy.
      if (copy) {
        DCB.setCardToLibraryEntry(copy, spent);
        copy.resetsTo = card.id;
      }
      card.play(G);
    }
  });

  path(
    attack("strike", "Strike", 1, "Deal 6 damage.", hit(6)),
    attack("strikePlus", "Strike+", 1, "Deal 8 damage.", hit(8)),
    attack("powerStrike", "Power Strike", 1, "Deal 8 damage, then gain 1 Strength this combat.", G => {
      hit(8)(G);
      if (!G.over) G.hero.strength++;
    })
  );
  path(
    skill("defend", "Defend", 1, "Gain 5 Block.", guard(5)),
    skill("defendPlus", "Defend+", 1, "Gain 7 Block.", guard(7)),
    skill("ironWall", "Iron Wall", 1, "Gain 10 Block.", guard(10))
  );
  path(
    attack("quickStrike", "Quick Strike", 0, "Deal 3 damage.", hit(3)),
    attack("quickStrikePlus", "Quick Strike+", 0, "Deal 5 damage.", hit(5)),
    attack("lightningBlade", "Lightning Blade", 0, "Deal 5 damage. Gain 1 energy.", G => {
      hit(5)(G);
      if (!G.over) G.energy++;
    })
  );
  const poisonHit = amount => G => {
    hit(4)(G);
    if (!G.over) DCB.applyPoison(G, "enemy", amount);
  };
  path(
    attack("poisonDart", "Poison Dart", 1, "Deal 4 damage. Apply 2 Poison.", poisonHit(2)),
    attack("poisonBlade", "Poison Blade", 1, "Deal 4 damage. Apply 4 Poison.", poisonHit(4)),
    attack("venomFang", "Venom Fang", 1, "Deal 4 damage. Apply 4 Poison, or 6 if already poisoned.",
      G => poisonHit(G.enemy.poison ? 6 : 4)(G))
  );
  const cure = amount => G => {
    if (G.hero.poison) G.hero.poison = Math.max(0, G.hero.poison - amount);
    else guard(amount)(G);
  };
  path(
    skill("antidote", "Antidote", 1, "Remove up to 3 Poison. If clean, gain 3 Block instead.", cure(3)),
    skill("cure", "Cure", 0, "Remove up to 5 Poison. If clean, gain 5 Block instead.", cure(5)),
    skill("purify", "Purify", 0, "Remove all Poison. Gain 7 Block.", G => {
      G.hero.poison = 0;
      guard(7)(G);
    })
  );
  const heal = amount => G => DCB.healTarget(G, "hero", amount);
  path(
    once(skill("heal", "Bandage", 1, "Heal 8 HP.", heal(8))),
    once(skill("healingPotion", "Healing Potion", 1, "Heal 12 HP.", heal(12))),
    once(skill("elixirOfLife", "Elixir of Life", 0, "Heal 16 HP.", heal(16)))
  );
  const retain = (amount, limit) => G => {
    guard(amount)(G);
    if (G.over) return;
    const state = G.artifactCombatState;
    state.retainBlockNextTurn = Math.max(state.retainBlockNextTurn, limit);
    if (DCB.hasArtifact(G, "arcaneShieldGenerator")) {
      state.blockBonus = Math.min(3, state.blockBonus + 1);
    }
  };
  path(
    skill("barricade", "Barricade", 1, "Gain 3 Block. Retain up to 5 unused Block next turn.", retain(3, 5)),
    skill("barricadePlus", "Barricade+", 1, "Gain 5 Block. Retain up to 10 unused Block next turn.", retain(5, 10)),
    skill("forceField", "Force Field", 1, "Gain 5 Block. Retain all unused Block next turn.", retain(5, Infinity))
  );
  special(draw(skill("tactician", "Tactician", 1, "Draw 2, then discard 1.", G => {
    DCB.drawCards(G, 2);
    G.pendingDiscard = Math.min(1, G.hand.length);
  })));

  special(attack("shieldBash", "Shield Bash", 1, "Deal damage equal to your Block.", G => hit(G.hero.block)(G)));
  special(attack("flurry", "Flurry", 1, "Deal 2 damage per card already played this turn.",
    G => hit(2 * DCB.getCardsPlayedThisTurn(G))(G)));
  special(once(skill("poisonMaster", "Poison Master", 0, "Double enemy Poison. Becomes Own Medicine this battle.", G => {
    if (G.enemy.poison) DCB.applyPoison(G, "enemy", G.enemy.poison);
  }), "ownMedicine"));
  special(once(skill("adrenaline", "Adrenaline", 0, "Gain 1 energy.", G => G.energy++)));
  special(attack("fireball", "Fireball", 2, "Deal 12 damage. Gain 1 energy next turn.", G => {
    hit(12)(G);
    if (!G.over) G.hero.nextTurnEnergy++;
  }));
  special(attack("cleave", "Cleave", 1, "Deal 5 damage twice.", G => {
    hit(5)(G);
    if (!G.over) hit(5)(G);
  }));
  special(once(skill("fortify", "Fortify", 1, "Double your Block.", G => {
    if (G.hero.block) guard(G.hero.block)(G);
  })));
  special(once(skill("envenom", "Envenom", 1, "Each Attack applies 1 Poison this combat.", G => {
    G.artifactCombatState.envenom++;
  })));
  special(once(skill("secondWind", "Second Wind", 0, "Discard your hand and draw 5.", G => {
    DCB.discardHand(G);
    DCB.drawCards(G, 5);
  })));

  library.ownMedicine = {
    ...skill("ownMedicine", "Own Medicine", 0, "Take 1 damage. Play before ending the turn.",
      G => DCB.dealDamage(G, "hero", 1, { ignoreStrength: true })),
    mustPlayBeforeEndTurn: true
  };
  library.exhausted = {
    ...skill("exhausted", "Exhausted", 0, "Cannot be played this battle.", () => {}),
    unplayable: true
  };
})();
