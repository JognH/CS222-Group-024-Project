# Saving Game Results to Player Stats

This guide shows what to add to your game's HTML and JS so that each finished puzzle is saved to the player's account and shows up on the Stats page.

You only call **one function** when your game ends. Everything else has been handled for you! You do not need to read or write the database directly.

The Word Game already does all of this. If you get lost, feel free to look at my code!

---

## Contents

1. [Before you start](#before-you-start)
2. [How it works](#how-it-works)
3. [Step 1: HTML changes](#step-1-html-changes)
4. [Step 2: Import the function](#step-2-import-the-function)
5. [Step 3: Remember the puzzle date](#step-3-remember-the-puzzle-date)
6. [Step 4: Save the result when the game ends](#step-4-save-the-result-when-the-game-ends)
7. [Step 5 (optional): Show today's game again](#step-5-optional-show-todays-game-again)

---

## Before you start

**1. Get the latest `main`.** The shared files below must be on your branch:

| File | What it does |
|---|---|
| `src/js/supabase.js` | Connects to the database |
| `src/js/auth.js` | The login/signup popup |
| `src/js/results.js` | `recordResult()`: the function you'll call |
| `src/auth.css` | Styles for the popup |

```powershell
git switch main
git pull
git switch -c <your-branch-name>
```

If `src/js/results.js` doesn't exist after pulling, the code hasn't been merged yet.

**2. Run the site through a local server, not by double-clicking the HTML file.** Use either:

- VS Code's **Live Server** extension: right-click `index.html` → *Open with Live Server*.
- A terminal in the project folder: `npx serve src`, then open the address it prints.

The address bar must start with `http://`.

---

## How it works

```
Player finishes your puzzle
Your code calls recordResult({ ... })
Not logged in? Login/signup popup opens automatically
The result is saved to the player's account
It appears on the Stats page (personal stats + today's totals for all players)
```

The database allows **one result per player, per game, per day**. If someone replays today's puzzle, only their first result counts. You don't need to check this yourself; `recordResult` tells you when it happens.

---

## Step 1: HTML changes

Make three changes to your game's `.html` file.

**1. Link the popup styles** inside `<head>`, under your own stylesheet:

```html
<link rel="stylesheet" href="../auth.css">
```

**2. Add a line for the save message**, for example under your existing `#message` paragraph:

```html
<p id="save-status"></p>
```

**3. Load your script as a module**: add `type="module"` to **your game's** `<script>` tag:

```html
<script type="module" src="sudoku.js"></script>
```

`type="module"` is what allows `import` in your JS file (Step 2).

If your page loads **other plain scripts that your game depends on**, leave those as they are and keep them **above** your game's script. Here is an example:

```html
<script src="countryData.js"></script>              <!-- unchanged -->
<script type="module" src="geography.js"></script>  <!-- add type="module" -->
```

```html
<!-- BEFORE -->
<head>
    ...
    <link rel="stylesheet" href="sudoku.css">
</head>
...
    <p id="message"></p>
</main>
<script src="sudoku.js"></script>
```

```html
<!-- AFTER -->
<head>
    ...
    <link rel="stylesheet" href="sudoku.css">
    <link rel="stylesheet" href="../auth.css">
</head>
...
    <p id="message"></p>
    <p id="save-status"></p>
</main>
<script type="module" src="sudoku.js"></script>
```

---

## Step 2: Import the function

Add this as the **first line** of your game's JS file:

```js
import { recordResult, todayUTC } from "../js/results.js";
```

- `../` goes up one folder (out of `src/sudoku/`), then into `src/js/`.
- The path is relative to **your JS file**, not to the HTML page.

---

## Step 3: Remember the puzzle date

Every result is saved with the **day its puzzle belongs to**, as a `"YYYY-MM-DD"` string. The whole site uses **UTC days**: a new day starts at midnight UTC, which is **6 PM Central**. 

Save the date **when your game picks its puzzle**, not when the game ends. Otherwise, someone who starts at 5:58 PM and finishes at 6:03 PM would save their result under tomorrow's date.

```js
let puzzleDate = todayUTC();   // e.g. "2026-12-13", set once when the puzzle loads
```

---

## Step 4: Save the result when the game ends

### The function

```js
const status = await recordResult({
    puzzleType: "sudoku",   // required
    puzzleDate,             // required: from Step 3
    solved: true,           // required: did they win?
    timeSeconds: 312,       // optional
    guesses: 4,             // optional
    points: 850,            // optional
    details: { ... }        // optional: anything needed to redraw the game (Step 5)
});
```

| Field | Required? | Type | Meaning |
|---|---|---|---|
| `puzzleType` | ✅ | text | Exactly one of `"wordle"`, `"sudoku"`, `"geography"`, `"heist"` |
| `puzzleDate` | ✅ | `"YYYY-MM-DD"` | The day the puzzle belongs to (Step 3) |
| `solved` | ✅ | `true` / `false` | Whether the player won |
| `timeSeconds` | optional | whole number ≥ 0 | How long the game took, in seconds |
| `guesses` | optional | whole number ≥ 0 | How many guesses or tries they used |
| `points` | optional | whole number ≥ 0 | Your game's score |
| `details` | optional | object | Your game's own data, such as the words, moves or countries guessed It's only used to show the player their game again (Step 5). |

**Rules:**

- **Leave out what your game doesn't track.** Don't send `0` for "not tracked." A `0` is counted in averages; a missing value is skipped.
- **Send whole numbers.** The database rejects decimals like `12.5`. Use `Math.round(...)`.
- **Call it once when the game is over**, whether the player won or lost. Not after every guess.
- **Keep `details` small.** Store just enough to rebuild the board (guesses, moves, a final grid), not your whole game state. It must be plain data: strings, numbers, `true`/`false`, arrays and objects.
- **Use the exact `puzzleType` spelling above.** Any other value is rejected. A new game type needs an addition to the database, so let me know if you are changing it.

### Return values

`recordResult` returns one of four strings:

| Return value | Meaning |
|---|---|
| `"saved"` | Saved to the player's stats |
| `"not-logged-in"` | The player closed the login popup without logging in. Nothing was saved. |
| `"already-played"` | They already have a result for this puzzle today. Their first result is kept. |
| `"error"` | Something else went wrong. Details are printed in the browser console. |

### Copy-paste template

Put this in your game's JS file, after the import:

```js
const saveStatus = document.getElementById("save-status");

const SAVE_MESSAGES = {
    "saved": "Result saved to your stats.",
    "not-logged-in": "Log in to save your result.",
    "already-played": "You already played today. Only your first result counts.",
    "error": "Could not save your result."
};

async function saveResult(result) {
    saveStatus.textContent = "Saving result...";
    const status = await recordResult(result);
    saveStatus.textContent = SAVE_MESSAGES[status];
}
```

Then, wherever your game ends, call `saveResult` with your game's values:

```js
saveResult({
    puzzleType: "yourgame",
    puzzleDate,
    solved: won,
    timeSeconds: ...,
    guesses: ...
});
```

You don't need `await` in front of `saveResult(...)`. The game can finish updating the screen while the result saves in the background.

---

## Step 5 (optional): Show today's game again

Without this step, a player who comes back after finishing today's puzzle gets a new game. They can play again, but only their first result counts. With this, they see the game they already played.

**1. Save what you need in `details`.** Keep a list as the game goes and pass it to `saveResult`.

**2. Check for a saved result when the puzzle loads.** Add `getMyResult` to your import:

```js
import { recordResult, getMyResult, todayUTC } from "../js/results.js";
```

`getMyResult(puzzleType, puzzleDate)` returns the logged-in player's saved result for that day, or `null` if they haven't played it yet or aren't logged in. This will not open the login popup!

```js
{ solved: true, time_seconds: 95, guesses: 3, points: null, details: { guesses: [...] } }
```

Call it right after your game picks today's puzzle, and stop before the game starts if a result comes back:

```js
async function startGame() {
    // ...pick today's puzzle and set puzzleDate as before...

    const previous = await getMyResult("geography", puzzleDate);
    if (previous) {
        showPreviousGame(previous);
        return;                       // don't start a new game
    }

    // ...start the game normally...
}

function showPreviousGame(previous) {
    const guesses = previous.details?.guesses || [];
    guesses.forEach((country) => {
        // redraw each guess using the same function your game already uses
    });
    // disable input here, the same way your game does when it ends
    message.textContent = previous.solved ? "You already solved today's puzzle!" : "You already played today.";
    saveStatus.textContent = "Come back tomorrow for a new puzzle!";
}
```

- To test it, finish a game while logged in and refresh the page. To play again, delete your row in Supabase or ask me to.

See `showPreviousGame` and `paintRow` in `src/wordle/wordle.js` for a working example.