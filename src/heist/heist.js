// page elements
const board_element = document.getElementById("game-board");
const move_count_element = document.getElementById("move-count");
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
    guards: [],
};

// game state
const map = LEVEL;

let game;
let thief_faces_left = false;

// win lose
function showResult() {
    result_dialog.className = game.status;
    result_title_element.textContent = "🎉 Escaped!";
    status_element.textContent = `Escaped in ${game.turn} turns.`;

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
}

function drawBoard() {
    board_element.innerHTML = "";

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

            const slot = document.createElement("div");
            slot.classList.add("slot");
            slot.style.left = `${col * TILE_SIZE}px`;
            slot.style.top = `${row * TILE_SIZE}px`;

            let piece = null;
            if (row === game.row && col === game.col) {
                piece = spriteElement("thief");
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
