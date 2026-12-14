import { recordResult, todayUTC } from "../js/results.js";

export { todayUTC };

// messages
const SAVE_MESSAGES = {
    saving: "Saving result...",
    practice: "Practice map: not saved.",
    saved: "Result saved.",
    "not-logged-in": "Log in to save your result.",
    "already-played":
        "You already saved a result today. Only your first escape counts.",
    error: "Could not save your result.",
};

// saving
let status = null;

export async function saveEscape({ date, turns, points, details }) {
    if (date !== todayUTC()) {
        return SAVE_MESSAGES.practice;
    }
    if (status !== null) {
        return SAVE_MESSAGES[status];
    }

    status = "saving";
    const result = await recordResult({
        puzzleType: "heist",
        puzzleDate: date,
        solved: true,
        guesses: turns,
        points,
        details,
    });

    status = result === "saved" || result === "already-played" ? result : null;
    return SAVE_MESSAGES[result];
}
