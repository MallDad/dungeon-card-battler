const fs = require("node:fs");
const vm = require("node:vm");

module.exports = function game(document = {}, globals = {}) {
  const DCB = {};
  const context = vm.createContext({ window: { DCB }, DCB, ...globals, document: { addEventListener() {}, ...document } });
  for (const name of ["utils", "cards", "map", "rooms", "artifacts", "game"]) {
    const filename = "js/" + name + ".js";
    vm.runInContext(fs.readFileSync(filename, "utf8"), context, { filename });
  }
  if (!document.getElementById || !document.getElementById("gameBoard")) DCB.log = DCB.renderAll = () => {};
  return DCB;
};
