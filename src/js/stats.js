import { supabase } from "./supabase.js";
import { getCurrentUser } from "./auth.js";
import { todayUTC } from "./results.js";
import { statsByGame } from "./statsCalc.js";

const GAME_NAMES = {
    wordle: "Word Game",
    sudoku: "Sudoku",
    geography: "Geography",
    maze: "Maze"
};

const message = document.getElementById("stats-message");
const list = document.getElementById("stats-list");

function formatTime(seconds) {
    if (seconds === null) {
        return "-";
    }
    const total = Math.round(seconds);
    const minutes = Math.floor(total / 60);
    return minutes > 0 ? `${minutes}m ${total % 60}s` : `${total}s`;
}

function formatNumber(value) {
    return value === null ? "-" : value.toFixed(1);
}

function addRow(card, label, value) {
    const row = document.createElement("p");
    row.textContent = `${label}: ${value}`;
    card.appendChild(row);
}

function showGame(type, stats) {
    const card = document.createElement("div");
    card.classList.add("puzzle-card");

    const title = document.createElement("h3");
    title.textContent = GAME_NAMES[type] || type;
    card.appendChild(title);

    addRow(card, "Played", stats.played);
    addRow(card, "Win rate", `${stats.winRate}%`);
    addRow(card, "Average time (solved)", formatTime(stats.averageTime));
    if (stats.averageGuesses !== null) {
        addRow(card, "Average guesses (solved)", formatNumber(stats.averageGuesses));
    }
    addRow(card, "Current streak", stats.currentStreak);
    addRow(card, "Best streak", stats.bestStreak);

    list.appendChild(card);
}

async function loadStats() {
    const user = await getCurrentUser();
    if (!user) {
        window.location.replace("index.html?login=stats.html");
        return;
    }

    const { data, error } = await supabase
        .from("puzzle_results")
        .select("puzzle_type, puzzle_date, solved, time_seconds, guesses")
        .order("puzzle_date");

    if (error) {
        console.error(error);
        message.textContent = "Could not load your stats.";
        return;
    }

    if (data.length === 0) {
        message.textContent = "You haven't finished any puzzles yet. Go play one!";
        return;
    }

    message.textContent = "";
    const stats = statsByGame(data, todayUTC());
    for (const type in GAME_NAMES) {
        if (stats[type]) {
            showGame(type, stats[type]);
        }
    }
}

loadStats();