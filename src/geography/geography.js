import { recordResult, todayUTC } from "../js/results.js";

const countries = [
    "Montenegro", "Namibia", "Algeria", "Vietnam", "Palau",
    "Iran", "Ghana", "Singapore", "Kuwait", "Djibouti",
    "Micronesia", "South Sudan", "Colombia", "Netherlands", "Chad",
    "Botswana", "Saint Lucia", "Bolivia", "Senegal", "Spain",
    "Burundi", "Zambia", "Latvia", "Yemen", "Venezuela",
    "Belgium", "Eritrea", "Brunei", "Vanuatu", "Ireland",
    "Bosnia and Herzegovina", "Kiribati", "Nicaragua", "Niger", "Norway",
    "Suriname", "Mongolia", "Taiwan", "Indonesia", "Switzerland",
    "Sudan", "Azerbaijan", "Israel", "The Bahamas", "Trinidad and Tobago",
    "Mauritania", "Portugal", "Georgia", "Uganda", "Czech Republic",
    "Antigua and Barbuda", "Guyana", "Thailand", "Mexico", "Grenada",
    "Argentina", "Honduras", "Saint Vincent and the Grenadines", "Myanmar", "Afghanistan",
    "Central African Republic", "Japan", "Malta", "Monaco", "Jordan",
    "Moldova", "Belarus", "Albania", "Cuba", "Palestine",
    "Democratic Republic of the Congo", "Bahrain", "Cameroon", "Cambodia", "Sierra Leone",
    "Poland", "Saudi Arabia", "Republic of the Congo", "Iceland", "Kosovo",
    "Cabo Verde", "Morocco", "Germany", "Gabon", "Mauritius",
    "Zimbabwe", "Marshall Islands", "Nauru", "Tanzania", "Samoa",
    "Luxembourg", "Finland", "Bangladesh", "Guatemala", "Maldives",
    "Papua New Guinea", "Kyrgyzstan", "Sri Lanka", "Comoros", "Pakistan",
    "Slovakia", "Lebanon", "Guinea-Bissau", "Paraguay", "San Marino",
    "China", "Italy", "Greece", "Liechtenstein", "Ethiopia",
    "Malaysia", "Haiti", "Eswatini", "El Salvador", "United Kingdom",
    "Tuvalu", "Serbia", "Panama", "Estonia", "Egypt",
    "Andorra", "Dominican Republic", "Syria", "Kazakhstan", "Jamaica",
    "Cyprus", "Ukraine", "Mali", "Denmark", "Vatican City",
    "United Arab Emirates", "Burkina Faso", "France", "Belize", "The Gambia",
    "Kenya", "Guinea", "Rwanda", "Austria", "Ecuador",
    "Qatar", "Australia", "Armenia", "Sao Tome and Principe", "Uruguay",
    "North Korea", "Russia", "North Macedonia", "Hungary", "Brazil",
    "Tajikistan", "Canada", "Seychelles", "India", "Chile",
    "Bhutan", "Lesotho", "Iraq", "Lithuania", "Angola",
    "Benin", "Somalia", "Malawi", "Togo", "Slovenia",
    "East Timor", "Mozambique", "Côte d'Ivoire", "Laos", "Nepal",
    "Saint Kitts and Nevis", "Croatia", "Costa Rica", "Barbados", "Turkmenistan",
    "South Korea", "South Africa", "Turkey", "Bulgaria", "Uzbekistan",
    "Sweden", "Liberia", "Oman", "Nigeria", "Dominica",
    "Solomon Islands", "Libya", "New Zealand", "Peru", "United States",
    "Madagascar", "Fiji", "Tonga", "Philippines", "Tunisia",
    "Equatorial Guinea", "Romania"
];

const START_DATE = Date.UTC(2026, 0, 1);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function getDayNumber() {
    const now = new Date();
    const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Math.floor((todayUTC - START_DATE) / MS_PER_DAY);
}

const dayNumber = getDayNumber();
const mysteryCountry = countries[dayNumber % countries.length];
const mysteryData = countryData[mysteryCountry];

const MAX_TRIES = 6;
const NUM_HINTS = 8;
const BASE_SCORE = 1000;
const POINTS_PER_EXTRA_TRY = 100;

function formatLanguages(languages) {
    const names = [];
    for (const language of languages) {
        names.push(language.name);
    }
    return names.join(", ");
}

function formatCurrencies(currencies) {
    if (!Array.isArray(currencies) || currencies.length === 0) {
        return "none";
    }

    const names = [];
    for (const currency of currencies) {
        const words = currency.name.split(" ");
        names.push(words[words.length - 1]);
    }
    return names.join(", ");
}

function getHintText(hintNumber) {
    if (hintNumber === 1) {
        const flagUrl = "https://flags.restcountries.com/v5/w160/" + mysteryData.code.toLowerCase() + ".png";
        return 'Flag: <img src="' + flagUrl + '" alt="Flag" width="120">';
    } else if (hintNumber === 2) {
        if (mysteryData.neighbors.length === 0) {
            return "This country borders no other countries";
        } else {
            return "Neighboring countries: " + mysteryData.neighbors.join(", ");
        }
    } else if (hintNumber === 3) {
        return "Language(s) Spoken: " + formatLanguages(mysteryData.languages);
    } else if (hintNumber === 4) {
        return "Currency Used: " + formatCurrencies(mysteryData.currencies);
    } else if (hintNumber === 5) {
        return "Population: (approximately) " + mysteryData.population.toLocaleString();
    } else if (hintNumber === 6) {
        return "Land area: (approximately) " + mysteryData.areaKm2.toLocaleString() + " km²";
    } else if (hintNumber === 7) {
        return "Continent: " + mysteryData.continents.join(", ");
    } else {
        if (mysteryData.timezones.length > 3) {
            return "Time zones: this country spans " + mysteryData.timezones.length + " time zones";
        } else {
            return "Time zone: " + mysteryData.timezones.join(", ");
        }
    }
}

const hintBoxes = document.querySelectorAll(".hint-box");
const triesElement = document.getElementById("tries");
const messageElement = document.getElementById("message");
const guessInput = document.getElementById("guess-input");
const guessButton = document.getElementById("guess-button");
const skipButton = document.getElementById("skip-button");
const scoreElement = document.getElementById("score");
const saveStatus = document.getElementById("save-status");

let triesUsed = 0;
let gameOver = false;

const puzzleDate = todayUTC();

const SAVE_MESSAGES = {
    "saved": "Result saved to your stats.",
    "not-logged-in": "Log in to save your result.",
    "already-played": "You already played today. Only your first result counts.",
    "error": "Could not save your result."
};

function showHint(turn) {
    const hintNumber = ((dayNumber + turn) % NUM_HINTS) + 1;
    const box = hintBoxes[turn];
    box.innerHTML = getHintText(hintNumber);
    box.classList.add("unlocked");
}

function updateTries() {
    triesElement.textContent = "Tries used: " + triesUsed + " of " + MAX_TRIES;
}

function calculateScore() {
    return Math.max(0,
        BASE_SCORE - triesUsed * POINTS_PER_EXTRA_TRY);
}

function updateScore() {
    scoreElement.textContent = "Score: " + calculateScore();
}

async function saveResult(won, score) {
    saveStatus.textContent = "Saving result...";

    const status = await recordResult({
        puzzleType: "geography",
        puzzleDate,
        solved: won,
        guesses: won ? triesUsed + 1 : triesUsed,
        points: score
    });

    saveStatus.textContent = SAVE_MESSAGES[status];
}

function endGame(won) {
    gameOver = true;
    guessInput.disabled = true;
    guessButton.disabled = true;
    skipButton.disabled = true;

    const score = won ? calculateScore() : 0;

    if (won) {
        messageElement.textContent =
            "Correct! It is " + mysteryCountry +
            ". You got it in " + (triesUsed + 1) +
            " tries. Score: " + score;
    } else {
        scoreElement.textContent = "Score: 0";
        messageElement.textContent =
            "No more tries! The answer is " + mysteryCountry +
            ". Score: 0";
    }

    saveResult(won, score);
}

function nextAttempt() {
    triesUsed = triesUsed + 1;
    updateTries();
    updateScore();

    if (triesUsed >= MAX_TRIES) {
        endGame(false);
    } else {
        showHint(triesUsed);
    }
}

function makeGuess() {
    if (gameOver) {
        return;
    }

    const guess = guessInput.value.trim().toLowerCase();
    if (guess === "") {
        return;
    }
    guessInput.value = "";

    if (guess === mysteryCountry.toLowerCase()) {
        endGame(true);
    } else {
        messageElement.textContent = "Incorrect! :(";
        nextAttempt();
    }
}

function skip() {
    if (gameOver) {
        return;
    }
    messageElement.textContent = "";
    nextAttempt();
}

guessButton.addEventListener("click", makeGuess);
skipButton.addEventListener("click", skip);
guessInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
        makeGuess();
    }
});

showHint(0);
updateTries();
updateScore();