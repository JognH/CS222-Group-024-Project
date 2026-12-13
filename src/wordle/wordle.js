import { recordResult, todayUTC } from "../js/results.js";

const WORD_LIST_URL ="https://raw.githubusercontent.com/dwyl/english-words/master/words_alpha.txt";

const WORD_LENGTH = 5;
const MAX_GUESSES = 6;

const START_DATE = Date.UTC(2026, 0, 1);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const DAY_STEP = 7919;

const board = document.getElementById("wordle-board");
const keyboard = document.getElementById("keyboard");
const message = document.getElementById("message");
const saveStatus = document.getElementById("save-status");

const SAVE_MESSAGES = {
    "saved": "Result saved to your stats.",
    "not-logged-in": "Log in to save your result.",
    "already-played": "You already played today. Only your first result counts.",
    "error": "Could not save your result."
};

const keyboardRows = [
    ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
    ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
    ["enter", "z", "x", "c", "v", "b", "n", "m", "back"]
];

let answer = "";
let validWords = new Set();
let currentRow = 0;
let currentGuess = "";
let gameOver = true; // stays true until the word list has loaded
let puzzleDate = "";  // the UTC day this puzzle belongs to, e.g. "2026-12-13"
let startTime = null; // set when the player types their first letter

function getDayNumber() {
    const now = new Date();
    const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Math.floor((todayUTC - START_DATE) / MS_PER_DAY);
}

async function loadWords() {
    const response = await fetch(WORD_LIST_URL);
    if (!response.ok) {
        throw new Error("Word list request failed: " + response.status);
    }
    const text = await response.text();
    return text.split(/\r?\n/).filter((word) => /^[a-z]{5}$/.test(word));
}

function pickDailyWord(words) {
    return words[(getDayNumber() * DAY_STEP) % words.length];
}

function createBoard() {
    board.innerHTML = "";
    for (let row = 0; row < MAX_GUESSES; row++) {
        for (let col = 0; col < WORD_LENGTH; col++) {
            const cell = document.createElement("div");
            cell.classList.add("wordle-cell");
            cell.id = `cell-${row}-${col}`;
            board.appendChild(cell);
        }
    }
}

function createKeyboard() {
    keyboard.innerHTML = "";
    keyboardRows.forEach((row) => {
        const rowDiv = document.createElement("div");
        rowDiv.classList.add("keyboard-row");
        row.forEach((key) => {
            const button = document.createElement("button");
            button.classList.add("key");
            button.dataset.key = key;
            button.textContent = key === "back" ? "⌫" : key;
            if (key === "enter" || key === "back") {
                button.classList.add("wide");
            }
            button.addEventListener("click", () => handleKey(key));
            rowDiv.appendChild(button);
        });
        keyboard.appendChild(rowDiv);
    });
}

function updateRow() {
    for (let col = 0; col < WORD_LENGTH; col++) {
        const cell = document.getElementById(`cell-${currentRow}-${col}`);
        const letter = currentGuess[col] || "";
        cell.textContent = letter;
        cell.classList.toggle("filled", letter !== "");
    }
}


function evaluateGuess(guess) {
    const result = Array(WORD_LENGTH).fill("absent");
    const remaining = {};

    for (let i = 0; i < WORD_LENGTH; i++) {
        if (guess[i] === answer[i]) {
            result[i] = "correct";
        } else {
            remaining[answer[i]] = (remaining[answer[i]] || 0) + 1;
        }
    }

    for (let i = 0; i < WORD_LENGTH; i++) {
        if (result[i] !== "correct" && remaining[guess[i]] > 0) {
            result[i] = "present";
            remaining[guess[i]]--;
        }
    }

    return result;
}

function updateKeyColor(letter, status) {
    const key = keyboard.querySelector(`[data-key="${letter}"]`);
    if (!key) return;
    const rank = { absent: 1, present: 2, correct: 3 };
    const current = ["correct", "present", "absent"].find((c) => key.classList.contains(c));
    if (!current || rank[status] > rank[current]) {
        key.classList.remove("correct", "present", "absent");
        key.classList.add(status);
    }
}

function submitGuess() {
    if (currentGuess.length < WORD_LENGTH) {
        message.textContent = "Not enough letters.";
        return;
    }

    if (!validWords.has(currentGuess)) {
        message.textContent = "Not in word list.";
        return;
    }

    const result = evaluateGuess(currentGuess);
    for (let col = 0; col < WORD_LENGTH; col++) {
        const cell = document.getElementById(`cell-${currentRow}-${col}`);
        cell.classList.add(result[col]);
        updateKeyColor(currentGuess[col], result[col]);
    }

    const guessesUsed = currentRow + 1;

    if (currentGuess === answer) {
        finishGame(true, guessesUsed);
        return;
    }

    currentRow++;
    currentGuess = "";

    if (currentRow === MAX_GUESSES) {
        finishGame(false, guessesUsed);
    }
}

function finishGame(won, guessesUsed) {
    gameOver = true;
    message.textContent = won
        ? "You got it! Great job!"
        : `Out of guesses! The word was ${answer.toUpperCase()}.`;
    saveResult(won, guessesUsed);
}

async function saveResult(won, guessesUsed) {
    saveStatus.textContent = "Saving result...";
    const timeSeconds = Math.round((Date.now() - startTime) / 1000);

    const status = await recordResult({
        puzzleType: "wordle",
        puzzleDate,
        solved: won,
        timeSeconds,
        guesses: guessesUsed
    });

    saveStatus.textContent = SAVE_MESSAGES[status];
}

function handleKey(key) {
    if (gameOver) return;
    message.textContent = "";

    if (key === "enter") {
        submitGuess();
    } else if (key === "back") {
        currentGuess = currentGuess.slice(0, -1);
        updateRow();
    } else if (/^[a-z]$/.test(key) && currentGuess.length < WORD_LENGTH) {
        if (startTime === null) {
            startTime = Date.now();
        }
        currentGuess += key;
        updateRow();
    }
}

document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "enter") {
        event.preventDefault();
        handleKey("enter");
    } else if (key === "backspace") {
        handleKey("back");
    } else if (/^[a-z]$/.test(key)) {
        handleKey(key);
    }
});

async function startGame() {
    createBoard();
    createKeyboard();
    message.textContent = "Loading words...";

    try {
        const words = await loadWords();
        validWords = new Set(words);
        answer = pickDailyWord(words);
        puzzleDate = todayUTC();
        gameOver = false;
        message.textContent = "";
    } catch (error) {
        console.error(error);
        message.textContent = "Could not load the word list. Check your connection and refresh.";
    }
}

startGame();
