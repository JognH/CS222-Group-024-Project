const hints = [
    "Placeholder hint 1",
    "Placeholder hint 2",
    "Placeholder hint 3"
];

const hintElement = document.getElementById("hint");

function showRandomHint() {
    const randomIndex = Math.floor(Math.random() * hints.length);
    hintElement.textContent = "Hint: " + hints[randomIndex];
}

showRandomHint();