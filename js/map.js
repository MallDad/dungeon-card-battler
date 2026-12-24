window.DCB = window.DCB || {};

DCB.MAP_TEMPLATE = [
  ["fight", "fight", "fight"],
  ["shop", "fight", "campfire"],
  ["fight", "elite", "fight"],
  ["campfire", "fight", "shop"],
  ["fight", "fight", "campfire"],
  ["shop", "elite", "fight"],
  ["fight", "campfire", "fight"],
  ["elite", "fight", "shop"],
  ["fight", "fight", "fight"],
  ["shop", "elite", "fight"],
  ["campfire"],
  ["boss"]
];

DCB.generateMapFromTemplate = function () {
  const map = [];
  for (let row = 0; row < DCB.MAP_TEMPLATE.length; row++) {
    const rowTypes = DCB.MAP_TEMPLATE[row];
    const nodes = rowTypes.map((type, col) => ({
      id: `r${row}c${col}`,
      row,
      col,
      type,
      connectsTo: [],
      completed: false,
    }));
    map.push(nodes);
  }

  for (let row = 0; row < map.length - 1; row++) {
    const currentRow = map[row];
    const nextRow = map[row + 1];

    currentRow.forEach(node => {
      const candidates = [];

      if (nextRow[node.col]) candidates.push(nextRow[node.col].id);
      if (nextRow[node.col - 1]) candidates.push(nextRow[node.col - 1].id);
      if (nextRow[node.col + 1]) candidates.push(nextRow[node.col + 1].id);

      if (candidates.length === 0) {
        candidates.push(nextRow[Math.min(node.col, nextRow.length - 1)].id);
      }

      const unique = [...new Set(candidates)];
      const chosen = [];

      if (nextRow[node.col]) chosen.push(nextRow[node.col].id);

      const adjacent = unique.filter(id => !chosen.includes(id));
      if (adjacent.length > 0) {
        const pick = adjacent[Math.floor(Math.random() * adjacent.length)];
        chosen.push(pick);
      }

      node.connectsTo = [...new Set(chosen)];
    });
  }

  for (let row = 1; row < map.length; row++) {
    const prevRow = map[row - 1];
    const thisRow = map[row];
    thisRow.forEach(targetNode => {
      const hasIncoming = prevRow.some(n => n.connectsTo.includes(targetNode.id));
      if (!hasIncoming) {
        const closestPrev = prevRow[Math.min(targetNode.col, prevRow.length - 1)];
        if (!closestPrev.connectsTo.includes(targetNode.id)) {
          closestPrev.connectsTo.push(targetNode.id);
        }
      }
    });
  }

  return map;
};

DCB.getNodeById = function (id) {
  for (const row of DCB.G.map) {
    for (const node of row) {
      if (node.id === id) return node;
    }
  }
  return null;
};

DCB.getSelectableNodeIds = function () {
  if (DCB.G.runComplete) return [];

  if (DCB.G.currentMapNodeId === null) {
    return DCB.G.map[0].map(node => node.id);
  }

  const current = DCB.getNodeById(DCB.G.currentMapNodeId);
  if (!current || !current.completed) return [];
  return current.connectsTo || [];
};

DCB.nodeLabel = function (type) {
  if (type === "fight") return "Fight";
  if (type === "campfire") return "Campfire";
  if (type === "shop") return "Shop";
  if (type === "elite") return "Elite";
  if (type === "boss") return "Boss";
  if (type === "start") return "Start";
  return "Unknown";
};

DCB.nodeBadgeClass = function (type) {
  if (type === "fight") return "node-fight";
  if (type === "campfire") return "node-campfire";
  if (type === "shop") return "node-shop";
  if (type === "elite") return "node-elite";
  if (type === "boss") return "node-boss";
  return "";
};

DCB.enterNode = function (nodeId) {
  const node = DCB.getNodeById(nodeId);
  if (!node) return;

  const selectable = DCB.getSelectableNodeIds();
  if (!selectable.includes(nodeId)) return;

  DCB.closeOverlay();
  DCB.G.currentMapNodeId = node.id;
  DCB.G.currentMapRow = node.row;
  DCB.G.floor = node.row + 1;
  DCB.G.nodeType = node.type;

  DCB.log(DCB.G, "", true);
  DCB.log(DCB.G, `=== Map Row ${DCB.G.floor}: ${DCB.nodeLabel(node.type)} ===`, true);

  if (node.type === "fight" || node.type === "elite" || node.type === "boss") {
    DCB.startEncounter(node.type, node.row);
  } else if (node.type === "campfire") {
    DCB.showCampfireModal();
  } else if (node.type === "shop") {
    DCB.showShopModal();
  }

  DCB.renderAll();
};

DCB.startEncounter = function (nodeType, mapRow) {
  DCB.G.enemy = DCB.makeEnemyForNode(nodeType, mapRow);
  DCB.G.over = false;
  DCB.resetArtifactCombatState(DCB.G);
  DCB.resetArtifactTurnState(DCB.G);

  const intro =
    nodeType === "boss"
      ? "The Dungeon Boss blocks your path!"
      : nodeType === "elite"
        ? `A ${DCB.G.enemy.name} appears! It looks dangerous.`
        : `A ${DCB.G.enemy.name} appears!`;

  DCB.log(DCB.G, intro, false);
  DCB.startHeroTurn(DCB.G);
};

DCB.buildMapNodePositions = function (boardWidth, boardHeight) {
  const positions = {};
  const totalRows = DCB.G.map.length;

  for (let row = 0; row < totalRows; row++) {
    const nodes = DCB.G.map[row];
    const count = nodes.length;
    const inset = 36;
    const y = boardHeight - inset - row * (boardHeight - 2 * inset) / Math.max(1, totalRows - 1);

    for (let col = 0; col < count; col++) {
      const x = boardWidth < 480
        ? (col + 0.5) * boardWidth / count
        : (col + 1) * boardWidth / (count + 1);
      positions[nodes[col].id] = { x, y };
    }
  }

  return positions;
};

DCB.renderMapIntoBoard = function (board) {
  if (!board) return;

  board.innerHTML = "";

  const selectableIds = DCB.getSelectableNodeIds();
  const currentNode = DCB.G.currentMapNodeId ? DCB.getNodeById(DCB.G.currentMapNodeId) : null;

  const boardWidth = board.clientWidth;
  const boardHeight = board.clientHeight;
  const positions = DCB.buildMapNodePositions(boardWidth, boardHeight);

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "mapSvg");
  svg.setAttribute("viewBox", `0 0 ${boardWidth} ${boardHeight}`);
  svg.setAttribute("width", boardWidth);
  svg.setAttribute("height", boardHeight);

  for (const row of DCB.G.map) {
    for (const node of row) {
      const from = positions[node.id];
      for (const targetId of node.connectsTo) {
        const to = positions[targetId];
        if (!from || !to) continue;

        const line = document.createElementNS(svgNS, "line");
        line.setAttribute("x1", from.x);
        line.setAttribute("y1", from.y);
        line.setAttribute("x2", to.x);
        line.setAttribute("y2", to.y);

        const isPathFromCurrent =
          currentNode &&
          currentNode.connectsTo.includes(targetId) &&
          currentNode.id === node.id;

        line.setAttribute("stroke", isPathFromCurrent ? "#efbb58" : "#708888");
        line.setAttribute("stroke-width", isPathFromCurrent ? "4" : "2");
        line.setAttribute("stroke-linecap", "round");

        svg.appendChild(line);
      }
    }
  }

  board.appendChild(svg);

  for (const row of DCB.G.map) {
    for (const node of row) {
      const pos = positions[node.id];
      const nodeEl = document.createElement("button");
      nodeEl.type = "button";
      nodeEl.className = `mapNode ${node.type}`;
      nodeEl.textContent = DCB.nodeLabel(node.type);
      nodeEl.setAttribute("aria-label", `Floor ${node.row + 1}, ${nodeEl.textContent}`);
      nodeEl.style.left = `${pos.x}px`;
      nodeEl.style.top = `${pos.y}px`;

      if (node.completed) nodeEl.classList.add("completed");
      if (DCB.G.currentMapNodeId === node.id) nodeEl.classList.add("current");
      if (selectableIds.includes(node.id)) nodeEl.classList.add("selectable");

      const canSelect = selectableIds.includes(node.id);
      nodeEl.disabled = !canSelect;

      if (!canSelect) {
        nodeEl.style.cursor = "default";
      } else {
        nodeEl.addEventListener("click", () => {
          DCB.enterNode(node.id);
        });
      }

      board.appendChild(nodeEl);
    }
  }
};

DCB.mapResizeTimer = null;

DCB.rerenderOpenMapOnResize = function () {
  if (DCB.mapResizeTimer) clearTimeout(DCB.mapResizeTimer);

  DCB.mapResizeTimer = setTimeout(() => {
    const board = document.getElementById("mapBoard");
    if (board) {
      DCB.renderMapIntoBoard(board);
    }
  }, 50);
};

DCB.showMapModal = function () {
  const trigger = document.activeElement;
  DCB.closeOverlay();

  const overlay = document.createElement("div");
  overlay.id = "overlay";
  overlay.className = "overlay";

  const box = document.createElement("div");
  box.className = "modal atlas";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Dungeon Map");

  const currentNode = DCB.G.currentMapNodeId ? DCB.getNodeById(DCB.G.currentMapNodeId) : null;

  box.innerHTML = `
    <div class="row roomHeader">
      <div class="roomTitle">
        <div class="big">Dungeon Map · ${DCB.G.map.length} floors</div>
        <div class="mini">${currentNode ? `Floor ${currentNode.row + 1} · ${DCB.nodeLabel(currentNode.type)}` : "Begin on floor 1."} ${DCB.getSelectableNodeIds().length ? "Choose a gold path." : "Finish this encounter to advance."}</div>
      </div>
      <div class="spacer"></div>
      <button id="closeMapBtn" class="btn">Close</button>
    </div>

    <div class="mapWrap">
      <div id="mapBoard" class="mapBoard"></div>
    </div>

  `;

  overlay.appendChild(box);
  document.body.appendChild(overlay);
  DCB.lockBoard(true);

  const board = document.getElementById("mapBoard");
  DCB.renderMapIntoBoard(board);
  const destination = board.querySelector(".selectable") || board.querySelector(".current");
  if (destination) destination.scrollIntoView({ block: "nearest", inline: "nearest" });

  document.getElementById("closeMapBtn").addEventListener("click", () => {
    DCB.closeOverlay();
    if (trigger?.isConnected && trigger !== document.body) trigger.focus();
    else document.getElementById("openMap").focus();
  });
};
