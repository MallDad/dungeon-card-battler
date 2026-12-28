# Dungeon Card Battler

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Donovan plays solo on desktop. The intended audience beyond the current playtests is still open.

## Players and purpose
A solo player climbs a 12-floor dungeon. Victory develops individual cards rather than flooding the deck. Players choose their battles, manage energy, and combine upgrades with shop gear and elite artifacts.

## Positioning

The starting deck already includes every base ability. A win before the boss offers up to two distinct eligible card types to upgrade. The player can spend 50 gold to reveal up to two more types, but can still upgrade only one copy. Final upgrades unlock on floor 5 or with the first elite victory, whichever comes first. Victory does not automatically heal the player. Shops offer standalone abilities and equipment, while elites also award artifacts.

## Operating Context

Players alternate between choosing a route, reading enemy intent, spending energy and comparing upgrades. Desktop is the primary playtest environment. Keep the game usable at narrow browser widths.

## Capabilities and Constraints

The game uses static HTML, CSS and classic JavaScript. Each of the seven starting card types has two upgrades. Group identical copies for comparison, but upgrade only one on confirmation. Shop cards, including Tactician, cannot be upgraded. Equipment has three slots; artifacts do not consume slots. Preserve the rules, run progression and statistics when changing the interface.

## Evidence on Hand

- `index.html` is the playable game. `js/cards.js` defines card effects and progression, `js/rooms.js` handles rewards and `js/map.js` defines the dungeon.
- `test-board.js` and `test-rooms.js` exercise battle information, upgrade previews and confirmation. Use the running game to judge readability.
- Desktop playtest feedback identified readability as the main problem, particularly during battle and card upgrades.

## Product Principles

1. Keep incoming damage, health, Block, energy and playable cards readable together.
2. Show what changes before the player spends an upgrade.
3. Make the battle log optional. Players should not need to reconstruct the current turn from history.

Open question: when readability is equal, should future changes favor build variety, ease of learning or tactical difficulty?
