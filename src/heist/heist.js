// page elements
const board_element = document.getElementById("game-board");
const move_count_element = document.getElementById("move-count");
const loot_count_element = document.getElementById("loot-count");
const par_element = document.getElementById("par");
const status_element = document.getElementById("status");
const result_dialog = document.getElementById("result-dialog");
const result_title_element = document.getElementById("result-title");

// sprites
const SPRITE_SCALE = 3;
const TILE_SIZE = 48;

const TILE_SPRITES = {
    "#": "wall",
    E: "exit",
};

const ARROWS = {
    up: "▲",
    down: "▼",
    left: "◀",
    right: "▶",
};

function spriteElement(name, scale = SPRITE_SCALE) {
    const width = SPRITE_CELL_W * scale;
    const height = SPRITE_CELL_H * scale;
    const element = document.createElement("div");
    element.classList.add("sprite");
    element.style.width = `${width}px`;
    element.style.height = `${height}px`;
    element.style.backgroundSize = `${SPRITE_COUNT * width}px ${height}px`;
    element.style.backgroundPosition = `-${SPRITES[name] * width}px 0`;
    return element;
}

function lootSprite(loot) {
    const name = `loot_${loot.value}`;
    return name in SPRITES ? name : "loot_100";
}

// level
const LEVEL = {
    grid: [
        "#########",
        "#S..#...#",
        "#.#.#.#.#",
        "#.#...#.#",
        "#...#...#",
        "#.#.#.#.#",
        "#.#...#.#",
        "#...#..E#",
        "#########",
    ],
    loot: [
        { row: 5, col: 1, value: 100, icon: "💰" },
        { row: 2, col: 5, value: 200, icon: "💍" },
        { row: 1, col: 7, value: 300, icon: "👑" },
    ],
    guards: [
        {
            type: "moving",
            route: [
                [3, 3],
                [3, 4],
                [3, 5],
                [4, 5],
                [5, 5],
                [6, 5],
                [6, 4],
                [6, 3],
                [5, 3],
                [4, 3],
            ],
        },
        {
            type: "stationary",
            row: 4,
            col: 7,
            facings: ["up", "left", "down", "left"],
            turn_every: 2,
        },
        {
            type: "camera",
            row: 7,
            col: 1,
            facings: ["right", "up"],
            turn_every: 4,
        },
    ],
};

// game state
const map = LEVEL;
const par = solvePar(map);

let game;
let thief_faces_left = false;

// win lose
function showResult() {
    const escaped = game.status === "escaped";
    result_dialog.className = game.status;
    result_title_element.textContent = escaped
        ? `🎉 ${rating(map, game, par)}!`
        : "🚨 Caught!";
    status_element.textContent = escaped
        ? `Escaped in ${game.turn} turns with $${lootValue(map, game.loot_mask)} of loot. ` +
          `Score: ${score(map, game, par)}`
        : `A guard spotted you on turn ${game.turn}.`;

    if (!result_dialog.open) result_dialog.showModal();
}

function restart() {
    if (result_dialog.open) result_dialog.close();
    game = startState(map);
    thief_faces_left = false;
    render();
}

// drawing
function renderStatus() {
    move_count_element.textContent = `Turns: ${game.turn}`;
    loot_count_element.textContent = `Loot: ${lootCount(map, game.loot_mask)}/${map.loot.length}`;
    par_element.textContent = `Par: ${par ?? "?"}`;
}

function drawBoard() {
    board_element.innerHTML = "";

    const poses_now = guardPoses(map, game.guards);
    const poses_next = guardPoses(map, advanceGuards(game.guards));
    const toKeys = (poses) =>
        new Set(
            poses
                .flatMap((pose) => visionTiles(map, pose))
                .map(([r, c]) => `${r},${c}`),
        );
    const seen_now = toKeys(poses_now);
    const seen_next = toKeys(poses_next);
    const route_tiles = new Set(
        map.guards
            .filter((guard) => guard.type === "moving")
            .flatMap((guard) => guard.route.map(([r, c]) => `${r},${c}`)),
    );

    const pieces_layer = document.createElement("div");
    pieces_layer.classList.add("pieces");

    for (let row = 0; row < map.grid.length; row++) {
        for (let col = 0; col < map.grid[row].length; col++) {
            const tile = map.grid[row][col];
            const cell = document.createElement("div");
            cell.classList.add("game-cell");
            if (tile === "#") cell.classList.add("wall");

            const tile_sprite = spriteElement(TILE_SPRITES[tile] ?? "floor");
            cell.appendChild(tile_sprite);

            const overlay = document.createElement("div");
            overlay.classList.add("overlay");
            cell.appendChild(overlay);

            const pos = `${row},${col}`;
            if (route_tiles.has(pos)) {
                cell.classList.add("route");
            }
            if (seen_now.has(pos)) {
                cell.classList.add("vision");
            } else if (seen_next.has(pos)) {
                cell.classList.add("vision-next");
            }

            const slot = document.createElement("div");
            slot.classList.add("slot");
            slot.style.left = `${col * TILE_SIZE}px`;
            slot.style.top = `${row * TILE_SIZE}px`;

            let piece = null;
            map.loot.forEach((loot, index) => {
                const collected = game.loot_mask & (1 << index);
                if (loot.row === row && loot.col === col && !collected) {
                    piece = spriteElement(lootSprite(loot));
                }
            });

            const guard = poses_now.find((g) => g.row === row && g.col === col);
            if (guard) {
                piece = spriteElement("guard");
                if (guard.facing === "left") piece.classList.add("flipped");
                const arrow = document.createElement("span");
                arrow.classList.add("facing", guard.facing);
                arrow.textContent = ARROWS[guard.facing];
                slot.appendChild(arrow);
            }

            if (row === game.row && col === game.col) {
                const caught = game.status === "caught";
                piece = spriteElement(caught ? "thief_caught" : "thief");
                if (caught) piece.classList.add("caught");
                if (thief_faces_left) piece.classList.add("flipped");
            }

            if (piece) slot.appendChild(piece);
            if (slot.hasChildNodes()) pieces_layer.appendChild(slot);

            board_element.appendChild(cell);
        }
    }
    board_element.appendChild(pieces_layer);
}

function render() {
    renderStatus();
    drawBoard();
}

// turns
function act(action) {
    if (game.status !== "playing") return false;

    const next = step(map, game, action);
    if (!next) return false;

    if (action.d_col) thief_faces_left = action.d_col < 0;
    game = next;
    render();
    if (game.status !== "playing") showResult();
    return true;
}

// input
const KEY_ACTIONS = {
    ArrowUp: { type: "move", d_row: -1, d_col: 0 },
    w: { type: "move", d_row: -1, d_col: 0 },
    ArrowDown: { type: "move", d_row: 1, d_col: 0 },
    s: { type: "move", d_row: 1, d_col: 0 },
    ArrowLeft: { type: "move", d_row: 0, d_col: -1 },
    a: { type: "move", d_row: 0, d_col: -1 },
    ArrowRight: { type: "move", d_row: 0, d_col: 1 },
    d: { type: "move", d_row: 0, d_col: 1 },
    " ": { type: "wait" },
    ".": { type: "wait" },
};

document.addEventListener("keydown", (event) => {
    if (event.key === "r") {
        restart();
        return;
    }
    if (result_dialog.open) return;

    const action = KEY_ACTIONS[event.key];
    if (!action) return;
    event.preventDefault();
    act(action);
});

// buttons
document.getElementById("try-again").addEventListener("click", restart);
document
    .getElementById("close-result")
    .addEventListener("click", () => result_dialog.close());

document.getElementById("restart").addEventListener("click", (event) => {
    event.currentTarget.blur();
    restart();
});

// start
restart();
