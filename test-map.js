const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const DCB = {};
vm.runInNewContext(fs.readFileSync('js/map.js', 'utf8'), { window: { DCB }, DCB });

const map = DCB.generateMapFromTemplate();
DCB.G = { map, currentMapNodeId: null };
assert.equal(map.length, 12);
assert.equal(map.filter(row => row.some(n => n.type === 'elite')).length, 4);
assert.equal(map.at(-2).length, 1);
assert.equal(map.at(-2)[0].type, 'campfire');
assert.equal(map.at(-1)[0].type, 'boss');
for (const [i, row] of map.entries()) {
  for (const node of row) {
    if (i) assert.ok(map[i - 1].some(prev => prev.connectsTo.includes(node.id)));
    if (i < map.length - 1) assert.ok(node.connectsTo.length > 0);
    for (const id of node.connectsTo) assert.equal(DCB.getNodeById(id).row, i + 1);
  }
}
const first = map[0][0];
assert.ok(DCB.getSelectableNodeIds().includes(first.id));
DCB.G.currentMapNodeId = first.id;
assert.equal(DCB.getSelectableNodeIds().length, 0);
DCB.enterNode(first.connectsTo[0]); // Invalid navigation must not close a reward overlay.
assert.equal(DCB.G.currentMapNodeId, first.id);
first.completed = true;
assert.ok(DCB.getSelectableNodeIds().includes(first.connectsTo[0]));
const positions = DCB.buildMapNodePositions(760, 658);
assert.ok(positions[first.id].y - positions[first.connectsTo[0]].y >= 52);
const narrow = DCB.buildMapNodePositions(330, 658);
assert.ok(narrow[map[0][1].id].x - narrow[first.id].x >= 100);
console.log('Dungeon path test passed.');
