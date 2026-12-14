// Pure stats functions: a list of results in, numbers out.
// No Supabase and no HTML here, so they are easy to test.

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// "2026-12-13" -> a whole number of days, so consecutive days differ by exactly 1.
function dayNumber(dateString) {
    return Math.round(Date.parse(dateString) / MS_PER_DAY);
}

function average(numbers) {
    if (numbers.length === 0) {
        return null;
    }
    const total = numbers.reduce((sum, n) => sum + n, 0);
    return total / numbers.length;
}

export function gamesPlayed(results) {
    return results.length;
}

// Percentage of games solved, 0-100.
export function winRate(results) {
    if (results.length === 0) {
        return 0;
    }
    const wins = results.filter((r) => r.solved).length;
    return Math.round((wins / results.length) * 100);
}

// Solved games only, skipping games that did not record a time.
export function averageTime(results) {
    const times = results
        .filter((r) => r.solved && r.time_seconds !== null)
        .map((r) => r.time_seconds);
    return average(times);
}

export function averageGuesses(results) {
    const guesses = results
        .filter((r) => r.solved && r.guesses !== null)
        .map((r) => r.guesses);
    return average(guesses);
}

// Consecutive solved days ending today, or yesterday if today isn't played yet.
// Results must all be for one game type.
export function currentStreak(results, today) {
    const solvedOnDay = new Map();
    for (const r of results) {
        solvedOnDay.set(dayNumber(r.puzzle_date), r.solved);
    }

    let day = dayNumber(today);
    if (!solvedOnDay.has(day)) {
        day = day - 1; // not played today yet: the streak is still alive from yesterday
    }

    let streak = 0;
    while (solvedOnDay.get(day) === true) {
        streak++;
        day--;
    }
    return streak;
}

// Longest run of consecutive solved days ever.
export function bestStreak(results) {
    const days = results
        .filter((r) => r.solved)
        .map((r) => dayNumber(r.puzzle_date))
        .sort((a, b) => a - b);

    let best = 0;
    let run = 0;
    let previous = null;
    for (const day of days) {
        run = previous !== null && day === previous + 1 ? run + 1 : 1;
        best = Math.max(best, run);
        previous = day;
    }
    return best;
}

// All stats for one game type.
export function summarize(results, today) {
    return {
        played: gamesPlayed(results),
        winRate: winRate(results),
        averageTime: averageTime(results),
        averageGuesses: averageGuesses(results),
        currentStreak: currentStreak(results, today),
        bestStreak: bestStreak(results)
    };
}

// Splits results by puzzle_type and summarizes each:
// { wordle: { played, winRate, ... }, sudoku: { ... } }
export function statsByGame(results, today) {
    const groups = {};
    for (const r of results) {
        if (!groups[r.puzzle_type]) {
            groups[r.puzzle_type] = [];
        }
        groups[r.puzzle_type].push(r);
    }

    const stats = {};
    for (const type in groups) {
        stats[type] = summarize(groups[type], today);
    }
    return stats;
}