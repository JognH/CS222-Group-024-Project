const board_element = document.getElementById("game-board");
const move_count_element = document.getElementById("move-count");

let move_count = 0;

const SIZE = 11;
const board = new Array(SIZE * SIZE).fill(null);

const player = "@";
let player_row = 5;
let player_col = 5;
board[player_row * SIZE + player_col] = player;

function drawBoard() {
    board_element.innerHTML = "";

    for (let i = 0; i < board.length; i++) {
        const cell = document.createElement("div");
        cell.classList.add("game-cell");
        cell.textContent = board[i] ?? "";
        board_element.appendChild(cell);
    }
}

function movePlayer(d_row, d_col) {
    const new_row = player_row + d_row;
    const new_col = player_col + d_col;

    if (new_row < 0 || new_row >= SIZE || new_col < 0 || new_col >= SIZE) {
        return;
    }

    board[player_row * SIZE + player_col] = null;
    player_row = new_row;
    player_col = new_col;
    board[player_row * SIZE + player_col] = player;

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
    const move = MOVES[event.key];
    if (!move) return;

    event.preventDefault();
    movePlayer(move[0], move[1]);
});

drawBoard();
