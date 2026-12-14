import { supabase } from "./supabase.js";
import { requireLogin, getCurrentUser } from "./auth.js";

// Today's date in UTC as "YYYY-MM-DD", the same day the games use to pick their puzzle.
export function todayUTC() {
    return new Date().toISOString().slice(0, 10);
}

// Saves one finished puzzle for the logged-in player.
// Returns "saved", "not-logged-in", "already-played", or "error".
export async function recordResult({ puzzleType, puzzleDate, solved, timeSeconds = null, guesses = null, points = null, details = null }) {
    const user = await requireLogin();
    if (!user) {
        return "not-logged-in";
    }

    const { error } = await supabase.from("puzzle_results").insert({
        user_id: user.id,
        puzzle_type: puzzleType,
        puzzle_date: puzzleDate,
        solved,
        time_seconds: timeSeconds,
        guesses,
        points,
        details
    });

    if (!error) {
        return "saved";
    }
    if (error.code === "23505") {
        return "already-played";
    }
    console.error(error);
    return "error";
}

// Totals for one puzzle on one day, across all players.
// Returns { players, solved, average_time, average_guesses } or throws on error.
export async function getDailyStats(puzzleType, puzzleDate) {
    const { data, error } = await supabase.rpc("daily_puzzle_stats", {
        p_puzzle_type: puzzleType,
        p_puzzle_date: puzzleDate
    });
    if (error) {
        throw error;
    }
    if (!data || data.length === 0) {
        throw new Error("Daily puzzle stats returned no data.");
    }
    return data[0];
}

// The logged-in player's saved result for one puzzle on one day, or null.
export async function getMyResult(puzzleType, puzzleDate) {
    const user = await getCurrentUser();
    if (!user) {
        return null;
    }
    const { data, error } = await supabase
        .from("puzzle_results")
        .select("solved, time_seconds, guesses, points, details")
        .eq("user_id", user.id)
        .eq("puzzle_type", puzzleType)
        .eq("puzzle_date", puzzleDate)
        .maybeSingle(); // one row or null, not an array
    if (error) {
        console.error(error);
        return null;
    }
    return data;
}