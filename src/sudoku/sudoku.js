const puzzle = [
    [0, 0, 0, 2, 6, 0, 7, 0, 1],
    [6, 8, 0, 0, 7, 0, 0, 9, 0],
    [1, 9, 0, 0, 0, 4, 5, 0, 0],
    [8, 2, 0, 1, 0, 0, 0, 4, 0],
    [0, 0, 4, 6, 0, 2, 9, 0, 0],
    [0, 5, 0, 0, 0, 3, 0, 2, 8],
    [0, 0, 9, 3, 0, 0, 0, 7, 4],
    [0, 4, 0, 0, 5, 0, 0, 3, 6],
    [7, 0, 3, 0, 1, 8, 0, 0, 0]
];

const solution = [
    [4, 3, 5, 2, 6, 9, 7, 8, 1],
    [6, 8, 2, 5, 7, 1, 4, 9, 3],
    [1, 9, 7, 8, 3, 4, 5, 6, 2],
    [8, 2, 6, 1, 9, 5, 3, 4, 7],
    [3, 7, 4, 6, 8, 2, 9, 1, 5],
    [9, 5, 1, 7, 4, 3, 6, 2, 8],
    [5, 1, 9, 3, 2, 6, 8, 7, 4],
    [2, 4, 8, 9, 5, 7, 1, 3, 6],
    [7, 6, 3, 4, 1, 8, 2, 5, 9]
];

const board = document.getElementById("sudoku-board");
const checkButton = document.getElementById("check-button");
const clearButton = document.getElementById("clear-button");
const message = document.getElementById("message");

function createBoard() {
    board.innerHTML = "";
    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            const cell = document.createElement("input");
            cell.classList.add("sudoku-cell");
            cell.type = "text";
            cell.maxLength = 1;
            cell.dataset.row = row;
            cell.dataset.col = col;

            if (puzzle[row][col] !== 0) {
                cell.value = puzzle[row][col];
                cell.disabled = true;
                cell.classList.add("given");
            }

            cell.addEventListener("input", function () {
                if (!/^[1-9]$/.test(cell.value)) {
                    cell.value = "";
                }
                cell.classList.remove("incorrect");
                message.textContent = "";
            });
            board.appendChild(cell);
        }
    }
}

function checkPuzzle() {
    const cells = document.querySelectorAll(".sudoku-cell");
    let complete = true;
    let correct = true;
    cells.forEach((cell) => {
        const row = Number(cell.dataset.row);
        const col = Number(cell.dataset.col);
        if (!cell.disabled) {
            if (cell.value === "") {
                complete = false;
                cell.classList.remove("incorrect");
            } else if (Number(cell.value) !== solution[row][col]) {
                correct = false;
                cell.classList.add("incorrect");
            } else {
                cell.classList.remove("incorrect");
            }
        }
    });
    if (!complete) {
        message.textContent = "The puzzle is not complete yet.";
    } else if (!correct) {
        message.textContent = "Some answers are incorrect.";
    } else {
        message.textContent = "Puzzle complete! Great job!";
    }
}

function clearAnswers() {
    const cells = document.querySelectorAll(".sudoku-cell");
    cells.forEach((cell) => {
        if (!cell.disabled) {
            cell.value = "";
            cell.classList.remove("incorrect");
        }
    });
    message.textContent = "";
}

checkButton.addEventListener("click", checkPuzzle);
clearButton.addEventListener("click", clearAnswers);

createBoard();