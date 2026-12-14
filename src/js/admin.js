
// "For Admins" button on the home page: opens a popup that lets admins jump to any game.
// The game links are only built after the admin check passes, so regular players never get them.
import * as auth from "./auth.js";

const GAMES = [
    { name: "Sudoku", href: "sudoku/sudoku.html" },
    // ?replay=1 is wordle.js's admin test mode (nothing gets saved to stats)
    { name: "Word Game", href: "wordle/wordle.html?replay=1" },
    { name: "Maze", href: null }, // not built yet
    { name: "Geography", href: "geography/geography.html" }
];

const openButton = document.getElementById("admin-open");
const dialog = document.getElementById("admin-dialog");
const closeButton = document.getElementById("admin-close");
const gamesBox = document.getElementById("admin-games");
const message = document.getElementById("admin-message");

async function userIsAdmin() {
    if (typeof auth.isAdmin !== "function") {
        console.warn("isAdmin() is missing from js/auth.js");
        return false;
    }
    try {
        return await auth.isAdmin();
    } catch (error) {
        console.error(error);
        return false;
    }
}

function showGames() {
    gamesBox.innerHTML = "";
    for (const game of GAMES) {
        if (game.href) {
            const link = document.createElement("a");
            link.className = "play-button";
            link.href = game.href;
            link.textContent = game.name;
            gamesBox.appendChild(link);
        } else {
            const button = document.createElement("button");
            button.disabled = true;
            button.textContent = game.name + " (soon)";
            gamesBox.appendChild(button);
        }
    }
}

openButton.addEventListener("click", async () => {
    gamesBox.innerHTML = "";
    message.textContent = "Checking...";
    dialog.showModal();

    if (await userIsAdmin()) {
        message.textContent = "Pick a game";
        showGames();
    } else if (await auth.getCurrentUser()) {
        message.textContent = "This account isn't an admin.";
    } else {
        message.textContent = "Log in with an admin account to use this.";
    }
});

closeButton.addEventListener("click", () => dialog.close());
