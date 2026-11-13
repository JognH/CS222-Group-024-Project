const board_element = document.getElementById("game-board");
const move_count_element = document.getElementById("move-count");

let move_count = 0;

// Map legend: # wall, . floor, S thief start, E exit, $ loot
const LEVEL = [
    ["#", "#", "#", "#", "#", "#", "#", "#", "#"],
    ["#", "S", ".", ".", "#", ".", ".", "$", "#"],
    ["#", ".", "#", ".", "#", ".", "#", ".", "#"],
    ["#", ".", "#", ".", ".", ".", "#", ".", "#"],
    ["#", ".", ".", ".", "#", ".", ".", ".", "#"],
    ["#", "$", "#", ".", "#", ".", "#", ".", "#"],
    ["#", ".", "#", ".", ".", ".", "#", ".", "#"],
    ["#", ".", ".", ".", "#", ".", ".", "E", "#"],
    ["#", "#", "#", "#", "#", "#", "#", "#", "#"],
];

const ROWS = LEVEL.length;
const COLS = LEVEL[0].length;

const TILE_CLASSES = {
    "#": "wall",
    E: "exit",
};

const TILE_TEXT = {
    E: "🚪",
    $: "💎",
};

const player = "@";
let player_row = 0;
let player_col = 0;

function restart() {
    for (let row = 0; row < ROWS; row++) {
        const col = LEVEL[row].indexOf("S");
        if (col !== -1) {
            player_row = row;
            player_col = col;
        }
    }

    move_count = 0;
    move_count_element.textContent = `Moves: ${move_count}`;

    drawBoard();
}

function drawBoard() {
    board_element.innerHTML = "";

    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
            const tile = LEVEL[row][col];
            const cell = document.createElement("div");
            cell.classList.add("game-cell");

            if (TILE_CLASSES[tile]) {
                cell.classList.add(TILE_CLASSES[tile]);
            }
            cell.textContent = TILE_TEXT[tile] ?? "";

            if (row === player_row && col === player_col) {
                cell.textContent = player;
            }

            board_element.appendChild(cell);
        }
    }
}

function movePlayer(d_row, d_col) {
    const new_row = player_row + d_row;
    const new_col = player_col + d_col;

    if (new_row < 0 || new_row >= ROWS || new_col < 0 || new_col >= COLS) {
        return;
    }

    if (LEVEL[new_row][new_col] === "#") {
        return;
    }

    player_row = new_row;
    player_col = new_col;

    move_count++;
    move_count_element.textContent = `Moves: ${move_count}`;

    drawBoard();
}

const MOVES = {
    ArrowUp: [-1, 0],
    w: [-1, 0],
    ArrowDown: [1, 0],
    s: [1, 0],
    ArrowLeft: [0, -1],
    a: [0, -1],
    ArrowRight: [0, 1],
    d: [0, 1],
};

document.addEventListener("keydown", (event) => {
    if (event.key === "r") {
        restart();
        return;
    }

    const move = MOVES[event.key];
    if (!move) return;

    event.preventDefault();
    movePlayer(move[0], move[1]);
});

document.getElementById("restart").addEventListener("click", restart);

restart();
