import { recordResult, getMyResult } from "../js/results.js";
import { isAdmin } from "../js/auth.js";

const WORD_LIST_URL ="https://raw.githubusercontent.com/dwyl/english-words/master/words_alpha.txt";

const WORD_LENGTH = 5;
const MAX_GUESSES = 6;
const SCORE_BY_GUESS = [1000, 750, 500, 300, 200, 100];

const START_DATE = Date.UTC(2026, 0, 1);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const DAY_STEP = 7919;

const board = document.getElementById("wordle-board");
const keyboard = document.getElementById("keyboard");
const message = document.getElementById("message");
const saveStatus = document.getElementById("save-status");
const hint = document.getElementById("hint");
const scoreDisplay = document.getElementById("score");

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
let puzzleDate = "";  // the Chicago day this puzzle belongs to, e.g. "2026-12-13"
let startTime = null; // set when the player types their first letter
let guessedWords = []; // every submitted guess, saved so the board can be shown again later
let isAdminReplay = false; // an admin playing again from the picker; nothing is saved

// Today's date in Chicago time as "YYYY-MM-DD" (same clock as the Sudoku puzzle)
function getChicagoDate() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Chicago",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date());
}

function getDayNumber() {
function getDayNumber() {
    const [year, month, day] = getChicagoDate().split("-").map(Number);
    return Math.floor((Date.UTC(year, month - 1, day) - START_DATE) / MS_PER_DAY);
}
    return Math.floor((Date.UTC(year, month - 1, day) - START_DATE) / MS_PER_DAY);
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

function calculateScore(guessesUsed) {
    return SCORE_BY_GUESS[guessesUsed - 1] ?? 0;
}

function updateScore() {
    const nextGuess = currentRow + 1;
    scoreDisplay.textContent =
        `Score: ${SCORE_BY_GUESS[nextGuess - 1] ?? 0}`;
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
    highlightActive();
}

// Glows the current row and pulses the next empty tile so it's clear where typing goes.
function highlightActive() {
    document.querySelectorAll(".wordle-cell.active, .wordle-cell.next").forEach((cell) => {
        cell.classList.remove("active", "next");
    });
    if (gameOver || currentRow >= MAX_GUESSES) return;

    for (let col = 0; col < WORD_LENGTH; col++) {
        document.getElementById(`cell-${currentRow}-${col}`).classList.add("active");
    }
    if (currentGuess.length < WORD_LENGTH) {
        document.getElementById(`cell-${currentRow}-${currentGuess.length}`).classList.add("next");
    }
}

// Shakes a row when the guess is rejected.
function shakeRow(row) {
    for (let col = 0; col < WORD_LENGTH; col++) {
        const cell = document.getElementById(`cell-${row}-${col}`);
        cell.classList.remove("shake");
        void cell.offsetWidth; // restarts the animation if it is already running
        cell.classList.add("shake");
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

// Writes a guess into a row and colors its cells and the matching keyboard keys.
function paintRow(row, guess, animate = false) {
    const result = evaluateGuess(guess);
    for (let col = 0; col < WORD_LENGTH; col++) {
        const cell = document.getElementById(`cell-${row}-${col}`);
        cell.textContent = guess[col];
        cell.classList.add("filled", result[col]);
        if (animate) {
            cell.style.setProperty("--i", col);
            cell.classList.add("reveal");
        }
        updateKeyColor(guess[col], result[col]);
    }
}

function submitGuess() {
    if (currentGuess.length < WORD_LENGTH) {
        message.textContent = "Not enough letters.";
        shakeRow(currentRow);
        return;
    }

    if (!validWords.has(currentGuess)) {
        message.textContent = "Not in word list.";
        shakeRow(currentRow);
        return;
    }

    paintRow(currentRow, currentGuess, true);
    guessedWords.push(currentGuess);

    const guessesUsed = currentRow + 1;

    if (currentGuess === answer) {
        finishGame(true, guessesUsed);
        return;
    }

    currentRow++;
    currentGuess = "";

    if (currentRow === MAX_GUESSES) {
        finishGame(false, guessesUsed);
    } else {
        updateRow();
        updateScore();
    }
}

function finishGame(won, guessesUsed) {
    gameOver = true;
    hint.hidden = true;
    highlightActive();

    const score = won ? calculateScore(guessesUsed) : 0;
    scoreDisplay.textContent = `Score: ${score}`;

    message.textContent = won
        ? `You got it! Great job! Score: ${score}`
        : `Out of guesses! The word was ${answer.toUpperCase()}. Score: 0`;

    saveResult(won, guessesUsed, score);
}

async function saveResult(won, guessesUsed, score) {
    if (isAdminReplay) {
        saveStatus.textContent = "Test mode: result not saved.";
        return;
    }

    saveStatus.textContent = "Saving result...";
    const timeSeconds = Math.round((Date.now() - startTime) / 1000);

    const status = await recordResult({
        puzzleType: "wordle",
        puzzleDate,
        solved: won,
        timeSeconds,
        guesses: guessesUsed,
        points: score,
        details: { words: guessedWords }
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
            hint.hidden = true;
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

// Rebuilds the board from a saved result and keeps the game locked.
function showPreviousGame(previous) {
    const words = previous.details?.words || [];
    words.forEach((word, row) => paintRow(row, word));

    const outcome = previous.solved
        ? `You solved it in ${previous.guesses} ${previous.guesses === 1 ? "guess" : "guesses"}.`
        : `The word was ${answer.toUpperCase()}.`;
    message.textContent = `You already played today. ${outcome}`;
    saveStatus.textContent = "Come back tomorrow for a new word!";
}

async function startGame() {
    createBoard();
    createKeyboard();
    message.textContent = "Loading words...";

    try {
        const words = await loadWords();
        validWords = new Set(words);
        answer = pickDailyWord(words);
        puzzleDate = getChicagoDate();

        // A logged-in player who already finished today sees their board instead of a new game.
        // ?replay=1 only works for admins; everyone else gets the normal check.
        const wantsReplay = new URLSearchParams(window.location.search).has("replay");
        isAdminReplay = wantsReplay && await isAdmin();
        const previous = isAdminReplay ? null : await getMyResult("wordle", puzzleDate);
        if (previous) {
            showPreviousGame(previous);
            return;
        }

        gameOver = false;
        message.textContent = "";
        hint.hidden = false;
        updateScore();
        highlightActive();
    } catch (error) {
        console.error(error);
        message.textContent = "Could not load the word list. Check your connection and refresh.";
    }
}

startGame();
