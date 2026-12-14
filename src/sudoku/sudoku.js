import { recordResult, todayUTC } from "../js/results.js";

const MIN_CLUES = 30;
const MAX_CLUES = 36;
const MIN_CLUES_PER_ROW = 2;
const MIN_CLUES_PER_COLUMN = 2;
const MIN_CLUES_PER_BOX = 2;

let solution;
let puzzle;
let attempts = 0;
let elapsedSeconds = 0;
let timerInterval;
let puzzleDate = "";

const board = document.getElementById("sudoku-board");
const checkButton = document.getElementById("check-button");
const clearButton = document.getElementById("clear-button");
const message = document.getElementById("message");
const attemptsDisplay = document.getElementById("attempts");
const timerDisplay = document.getElementById("timer");
const scoreDisplay = document.getElementById("score");
const saveStatus = document.getElementById("save-status");
const SAVE_MESSAGES = {
    "saved": "Result saved to your stats.",
    "not-logged-in": "Log in to save your result.",
    "already-played": "You already played today. Only your first result counts.",
    "error": "Could not save your result."
};

function getDailySeed() {
    return Number(todayUTC().replaceAll("-", ""));
}

function createSeededRandom(seed) {
    let state = seed;
    return function () {
        state = (state * 1664525 + 1013904223) % 4294967296;
        return state / 4294967296;
    };
}

const dailyRandom = createSeededRandom(getDailySeed());

function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(dailyRandom() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

function isValid(board, row, col, number) {
    // Check row
    for (let c = 0; c < 9; c++) {
        if (board[row][c] === number) {
            return false;
        }
    }
    // Check column
    for (let r = 0; r < 9; r++) {
        if (board[r][col] === number) {
            return false;
        }
    }
    // Check 3x3 box
    const boxStartRow = Math.floor(row / 3) * 3;
    const boxStartCol = Math.floor(col / 3) * 3;
    for (let r = boxStartRow; r < boxStartRow + 3; r++) {
        for (let c = boxStartCol; c < boxStartCol + 3; c++) {
            if (board[r][c] === number) {
                return false;
            }
        }
    }
    return true;
}

function fillBoard(board) {
    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            if (board[row][col] === 0) {
                const numbers = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
                for (const number of numbers) {
                    if (isValid(board, row, col, number)) {
                        board[row][col] = number;
                        if (fillBoard(board)) {
                            return true;
                        }
                        board[row][col] = 0;
                    }
                }
                return false;
            }
        }
    }
    return true;
}

function generateSolvedBoard() {
    const board = Array.from(
        { length: 9 },
        () => Array(9).fill(0)
    );
    fillBoard(board);
    return board;
}

function copyBoard(board) {
    return board.map(row => [...row]);
}

function countSolutions(board, limit = 2) {
    let emptyRow = -1;
    let emptyCol = -1;

    // Find the next empty cell
    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            if (board[row][col] === 0) {
                emptyRow = row;
                emptyCol = col;
                break;
            }
        }
        if (emptyRow !== -1) {
            break;
        }
    }

    // No empty cells = one complete solution
    if (emptyRow === -1) {
        return 1;
    }

    let solutions = 0;
    for (let number = 1; number <= 9; number++) {
        if (isValid(board, emptyRow, emptyCol, number)) {
            board[emptyRow][emptyCol] = number;
            solutions += countSolutions(board, limit);
            board[emptyRow][emptyCol] = 0;
            if (solutions >= limit) {
                return solutions;
            }
        }
    }
    return solutions;
}

function countRowClues(board, row) {
    let count = 0;
    for (let col = 0; col < 9; col++) {
        if (board[row][col] !== 0) {
            count++;
        }
    }
    return count;
}

function countColumnClues(board, col) {
    let count = 0;
    for (let row = 0; row < 9; row++) {
        if (board[row][col] !== 0) {
            count++;
        }
    }
    return count;
}

function countBoxClues(board, row, col) {
    const startRow = Math.floor(row / 3) * 3;
    const startCol = Math.floor(col / 3) * 3;
    let count = 0;
    for (let r = startRow; r < startRow + 3; r++) {
        for (let c = startCol; c < startCol + 3; c++) {
            if (board[r][c] !== 0) {
                count++;
            }
        }
    }
    return count;
}

function createPuzzle(solution) {
    const puzzle = copyBoard(solution);
    const targetClues =
        Math.floor(dailyRandom() * (MAX_CLUES - MIN_CLUES + 1))
        + MIN_CLUES;
    const positions = [];

    for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 9; col++) {
            positions.push([row, col]);
        }
    }

    shuffle(positions);
    let clues = 81;

    for (const [row, col] of positions) {
        if (clues <= targetClues) {
            break;
        }
        // Don't remove if it would make this area too empty
        if (countRowClues(puzzle, row) <= MIN_CLUES_PER_ROW) {
            continue;
        }
        if (countColumnClues(puzzle, col) <= MIN_CLUES_PER_COLUMN) {
            continue;
        }
        if (countBoxClues(puzzle, row, col) <= MIN_CLUES_PER_BOX) {
            continue;
        }
        const savedValue = puzzle[row][col];
        puzzle[row][col] = 0;
        const testBoard = copyBoard(puzzle);
        const solutionCount = countSolutions(testBoard);

        if (solutionCount === 1) {
            clues--;
        } else {
            puzzle[row][col] = savedValue;
        }
    }
    return puzzle;
}

function calculateScore() {
    const BASE_SCORE = 1000;
    const FREE_MINUTES = 1;
    const POINTS_PER_MINUTE = 20;
    const POINTS_PER_EXTRA_ATTEMPT = 50;

    const elapsedMinutes = Math.floor(elapsedSeconds / 60);
    const penalizedMinutes = Math.max(0, elapsedMinutes - FREE_MINUTES);

    const timePenalty = penalizedMinutes * POINTS_PER_MINUTE;
    const attemptPenalty = Math.max(0, attempts - 1) * POINTS_PER_EXTRA_ATTEMPT;

    return Math.max(0, BASE_SCORE - timePenalty - attemptPenalty);
}

async function saveResult(score) {
    saveStatus.textContent = "Saving result...";
    const status = await recordResult({
        puzzleType: "sudoku",
        puzzleDate,
        solved: true,
        timeSeconds: elapsedSeconds,
        guesses: attempts,
        points: score
    });
    saveStatus.textContent = SAVE_MESSAGES[status];
}

function updateScoreDisplay() {
    scoreDisplay.textContent = `Score: ${calculateScore()}`;
}

function startTimer() {
    clearInterval(timerInterval);
    elapsedSeconds = 0;
    timerDisplay.textContent = "Time: 0:00";
    timerInterval = setInterval(() => {
        elapsedSeconds++;
        const minutes = Math.floor(elapsedSeconds / 60);
        const seconds = elapsedSeconds % 60;
        timerDisplay.textContent =
            `Time: ${minutes}:${seconds.toString().padStart(2, "0")}`;
        updateScoreDisplay();
    }, 1000);
}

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

    attempts++;
    attemptsDisplay.textContent = `Attempts: ${attempts}`;
    updateScoreDisplay();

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
        clearInterval(timerInterval);

        const score = calculateScore();

        const cells = document.querySelectorAll(".sudoku-cell");

        cells.forEach((cell) => {
            cell.disabled = true;
        });

        checkButton.disabled = true;
        clearButton.disabled = true;

        message.textContent =
            `Puzzle complete! ${timerDisplay.textContent}, Attempts: ${attempts}, Score: ${score}`;
        saveResult(score);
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

function loadDailyPuzzle() {
    puzzleDate = todayUTC();
    solution = generateSolvedBoard();
    puzzle = createPuzzle(solution);
    attempts = 0;
    attemptsDisplay.textContent = "Attempts: 0";
    checkButton.disabled = false;
    clearButton.disabled = false;
    startTimer();
    updateScoreDisplay();
    console.log(
        "Clue count:",
        puzzle.flat().filter(value => value !== 0).length
    );
    createBoard();
    message.textContent = "";
    saveStatus.textContent = "";
}

checkButton.addEventListener("click", checkPuzzle);
clearButton.addEventListener("click", clearAnswers);

loadDailyPuzzle();