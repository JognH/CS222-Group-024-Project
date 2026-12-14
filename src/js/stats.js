import { supabase } from "./supabase.js";
import { getCurrentUser } from "./auth.js";
import { getDailyStats, todayUTC } from "./results.js";
import { statsByGame } from "./statsCalc.js";

const GAME_NAMES = {
    wordle: "Word Game",
    sudoku: "Sudoku",
    geography: "Geography",
    maze: "Maze"
};

const todayMessage = document.getElementById("today-message");
const todayList = document.getElementById("today-list");
const message = document.getElementById("stats-message");
const list = document.getElementById("stats-list");

// ---------- Formatting ----------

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

// Postgres sends "numeric" values as strings ("4.2") so no precision is lost.
// Turn them into real numbers, keeping null as null.
function toNumber(value) {
    return value === null ? null : Number(value);
}

function addRow(parent, label, value) {
    const row = document.createElement("p");
    row.textContent = `${label}: ${value}`;
    parent.appendChild(row);
}

// ---------- Today's Statistics (all players) ----------

function showTodayGame(type, today) {
    const group = document.createElement("div");
    group.classList.add("today-game");

    const title = document.createElement("h3");
    title.textContent = GAME_NAMES[type];
    group.appendChild(title);

    addRow(group, "Solved", `${today.solved} of ${today.players} players`);

    const averageTime = toNumber(today.average_time);
    const averageGuesses = toNumber(today.average_guesses);
    if (averageTime !== null) {
        addRow(group, "Average time", formatTime(averageTime));
    }
    if (averageGuesses !== null) {
        addRow(group, "Average guesses", formatNumber(averageGuesses));
    }

    todayList.appendChild(group);
}

async function loadTodayStats() {
    const date = todayUTC();
    const types = Object.keys(GAME_NAMES);

    try {
        const allStats = await Promise.all(
            types.map((type) => getDailyStats(type, date))
        );

        let anyPlayed = false;
        types.forEach((type, i) => {
            const today = allStats[i];
            if (today && today.players > 0) {
                showTodayGame(type, today);
                anyPlayed = true;
            }
        });

        todayMessage.textContent = anyPlayed ? "" : "Nobody has played today's puzzles yet.";
    } catch (error) {
        console.error("Could not load today's statistics.", error);
        todayMessage.textContent = "Could not load today's statistics.";
    }
}

// ---------- Your Statistics (personal) ----------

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

async function loadPersonalStats() {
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

// ---------- Start ----------

async function loadStats() {
    const user = await getCurrentUser();
    if (!user) {
        window.location.replace("index.html?login=stats.html");
        return;
    }

    await Promise.all([loadTodayStats(), loadPersonalStats()]);
}

loadStats();