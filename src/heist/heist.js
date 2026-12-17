import { saveEscape, todayUTC } from "./backend.js";

// page elements
const board_element = document.getElementById("game-board");
const move_count_element = document.getElementById("move-count");
const loot_count_element = document.getElementById("loot-count");
const par_element = document.getElementById("par");
const best_turns_element = document.getElementById("best-turns");
const status_element = document.getElementById("status");
const result_dialog = document.getElementById("result-dialog");
const result_title_element = document.getElementById("result-title");
const tool_choices_element = document.getElementById("tool-choices");
const tool_heading_element = document.getElementById("tool-heading");
const tool_text_element = document.getElementById("tool-text");
const tool_button = document.getElementById("use-tool");
const title_element = document.getElementById("heist-title");
const share_element = document.getElementById("share");
const share_text_element = document.getElementById("share-text");
const copy_button = document.getElementById("copy-share");
const best_element = document.getElementById("best");
const save_element = document.getElementById("save-status");

// sprites
const SPRITE_SCALE = 3;
const TILE_SIZE = 48;

const TILE_SPRITES = {
    "#": "wall",
    E: "exit",
};

const ARROWS = {
    up: "▲",
    down: "▼",
    left: "◀",
    right: "▶",
};

function spriteElement(name, scale = SPRITE_SCALE) {
    const width = SPRITE_CELL_W * scale;
    const height = SPRITE_CELL_H * scale;
    const element = document.createElement("div");
    element.classList.add("sprite");
    element.style.width = `${width}px`;
    element.style.height = `${height}px`;
    element.style.backgroundSize = `${SPRITE_COUNT * width}px ${height}px`;
    element.style.backgroundPosition = `-${SPRITES[name] * width}px 0`;
    return element;
}

function lootSprite(loot) {
    const name = `loot_${loot.value}`;
    return name in SPRITES ? name : "loot_100";
}

// tool info
const TOOLS = {
    smoke: {
        name: "Smoke bomb",
        text: "Blocks guard sight in a 3×3 area around you for 2 turns.",
    },
    noise: {
        name: "Rattling skull",
        text: "Click a tile: the skull clatters there and the nearest guard walks over to check, then returns.",
    },
    dash: {
        name: "Swiftness potion",
        text: "Your next move goes 2 tiles in one turn.",
    },
};

// game state
const params = new URLSearchParams(location.search);
const today = todayUTC();
const daily = generateDailyMap(params.get("date") ?? today);
const map = daily.map;
const par = daily.par;
title_element.textContent = `Heist #${daily.number}`;

let game;
let chosen_tool = "smoke";
let aiming = false;
let thief_faces_left = false;
let hint = "";

// saving progress
const STORAGE_KEY = `heist-${daily.date_key}`;

function loadRecord() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
        return { best_turns: saved.best_turns ?? null, tool: saved.tool };
    } catch {
        return { best_turns: null };
    }
}

function saveRecord() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch {}
}

const record = loadRecord();

if (TOOL_TYPES.includes(params.get("tool"))) {
    chosen_tool = params.get("tool");
} else if (TOOL_TYPES.includes(record.tool)) {
    chosen_tool = record.tool;
}

function recordFinish() {
    if (game.status !== "escaped") return;
    if (record.best_turns === null || game.turn < record.best_turns) {
        record.best_turns = game.turn;
        saveRecord();
    }
}

// saving
let attempts = 0;
let save_message = "";

async function saveResult() {
    save_message = "Saving result...";
    save_message = await saveEscape({
        date: daily.date_key,
        turns: game.turn,
        points: score(map, game, par),
        details: {
            tool: game.tool,
            tool_used: game.tool_used,
            loot: lootCount(map, game.loot_mask),
            attempts,
        },
    });
    save_element.textContent = save_message;
}

// share text
function shareText() {
    const gems = map.loot
        .map((_, index) => (game.loot_mask & (1 << index) ? "💎" : "⬜"))
        .join("");
    return [
        `Heist #${daily.number} 🗝️ ${rating(map, game, par)}`,
        `${gems} ${lootCount(map, game.loot_mask)}/${map.loot.length} loot`,
        `⏱️ ${game.turn} turns (par ${par})`,
        `🧰 ${TOOLS[game.tool].name}${game.tool_used ? "" : " (unused)"}`,
    ].join("\n");
}

// win lose
function showResult() {
    const escaped = game.status === "escaped";
    result_dialog.className = game.status;
    result_title_element.textContent = escaped
        ? `🎉 ${rating(map, game, par)}!`
        : "🚨 Caught!";
    status_element.textContent = escaped
        ? `Escaped in ${game.turn} turns with $${lootValue(map, game.loot_mask)} of loot. ` +
          `Score: ${score(map, game, par)}`
        : `A guard spotted you on turn ${game.turn}.`;

    share_element.hidden = !escaped;
    if (escaped) share_text_element.textContent = shareText();
    copy_button.textContent = "Copy result";
    best_element.textContent =
        record.best_turns === null
            ? ""
            : `Best today: ${record.best_turns} turns`;
    save_element.textContent = escaped ? save_message : "";

    if (!result_dialog.open) result_dialog.showModal();
}

function restart() {
    if (result_dialog.open) result_dialog.close();
    game = startState(map, chosen_tool);
    attempts++;
    thief_faces_left = false;
    aiming = false;
    hint = "";
    render();
}

// tools
function chooseTool(tool) {
    if (game.turn > 0 || game.status !== "playing" || tool === game.tool)
        return;
    chosen_tool = tool;
    record.tool = tool;
    saveRecord();
    game = startState(map, tool);
    aiming = false;
    hint = "";
    render();
}

function useTool() {
    if (game.status !== "playing" || game.tool_used) return;

    if (game.tool === "smoke") {
        act({ type: "smoke" });
        return;
    }
    aiming = !aiming;
    hint = "";
    render();
}

function renderTool() {
    const locked = game.turn > 0 || game.status !== "playing";
    tool_heading_element.textContent = locked
        ? "Your tool for this attempt:"
        : "Pick one tool for this attempt (you can switch until your first move):";

    tool_choices_element.innerHTML = "";
    TOOL_TYPES.forEach((type, index) => {
        const button = document.createElement("button");
        button.classList.add("tool-choice");
        button.classList.toggle("selected", type === game.tool);
        button.setAttribute("aria-pressed", String(type === game.tool));
        button.disabled = locked && type !== game.tool;
        button.title = `${TOOLS[type].text} (key ${index + 1})`;

        const icon = document.createElement("span");
        icon.classList.add("tool-icon");
        icon.appendChild(spriteElement(`tool_${type}`, 2));
        button.appendChild(icon);
        button.appendChild(document.createTextNode(TOOLS[type].name));
        button.addEventListener("click", (event) => {
            event.currentTarget.blur();
            chooseTool(type);
        });
        tool_choices_element.appendChild(button);
    });

    const tool = TOOLS[game.tool];
    tool_button.disabled = game.tool_used || game.status !== "playing";

    if (game.tool_used) {
        tool_text_element.textContent = `${tool.name} used.`;
    } else if (aiming && game.tool === "dash") {
        tool_text_element.textContent =
            "Pick a direction to dash (Q to cancel).";
    } else if (aiming && game.tool === "noise") {
        tool_text_element.textContent =
            "Click a tile to make a noise (Q to cancel).";
    } else {
        tool_text_element.textContent = tool.text;
    }
    if (hint) tool_text_element.textContent += ` ${hint}`;
}

// drawing
function renderStatus() {
    move_count_element.textContent = `Turns: ${game.turn}`;
    loot_count_element.textContent = `Loot: ${lootCount(map, game.loot_mask)}/${map.loot.length}`;
    par_element.textContent = `Par: ${par ?? "?"}`;
    best_turns_element.textContent = `Best: ${record.best_turns ?? "-"}`;
}

function drawBoard() {
    board_element.innerHTML = "";
    board_element.classList.toggle("aiming", aiming && game.tool === "noise");

    const poses_now = guardPoses(map, game.guards);
    const poses_next = guardPoses(map, advanceGuards(game.guards));
    const toKeys = (poses, turn) =>
        new Set(
            poses
                .flatMap((pose) => visionTiles(map, pose, game.smoke, turn))
                .map(([r, c]) => `${r},${c}`),
        );
    const seen_now = toKeys(poses_now, game.turn);
    const seen_next = toKeys(poses_next, game.turn + 1);
    const route_tiles = new Set(
        map.guards
            .filter((guard) => guard.type === "moving")
            .flatMap((guard) => guard.route.map(([r, c]) => `${r},${c}`)),
    );

    const pieces_layer = document.createElement("div");
    pieces_layer.classList.add("pieces");

    for (let row = 0; row < map.grid.length; row++) {
        for (let col = 0; col < map.grid[row].length; col++) {
            const tile = map.grid[row][col];
            const cell = document.createElement("div");
            cell.classList.add("game-cell");
            if (tile === "#") cell.classList.add("wall");

            const tile_sprite = spriteElement(TILE_SPRITES[tile] ?? "floor");
            cell.appendChild(tile_sprite);

            const overlay = document.createElement("div");
            overlay.classList.add("overlay");
            cell.appendChild(overlay);

            const pos = `${row},${col}`;
            if (route_tiles.has(pos)) {
                cell.classList.add("route");
            }
            if (smokeCovers(game.smoke, game.turn, row, col)) {
                cell.classList.add("smoke");
            }
            if (seen_now.has(pos)) {
                cell.classList.add("vision");
            } else if (seen_next.has(pos)) {
                cell.classList.add("vision-next");
            }

            const slot = document.createElement("div");
            slot.classList.add("slot");
            slot.style.left = `${col * TILE_SIZE}px`;
            slot.style.top = `${row * TILE_SIZE}px`;

            let piece = null;
            map.loot.forEach((loot, index) => {
                const collected = game.loot_mask & (1 << index);
                if (loot.row === row && loot.col === col && !collected) {
                    piece = spriteElement(lootSprite(loot));
                }
            });

            const guard = poses_now.find((g) => g.row === row && g.col === col);
            if (guard) {
                piece = spriteElement("guard");
                if (guard.facing === "left") piece.classList.add("flipped");
                const arrow = document.createElement("span");
                arrow.classList.add("facing", guard.facing);
                arrow.textContent = ARROWS[guard.facing];
                slot.appendChild(arrow);
            }

            if (row === game.row && col === game.col) {
                const caught = game.status === "caught";
                piece = spriteElement(caught ? "thief_caught" : "thief");
                if (caught) piece.classList.add("caught");
                if (thief_faces_left) piece.classList.add("flipped");
            }

            if (piece) slot.appendChild(piece);
            if (slot.hasChildNodes()) pieces_layer.appendChild(slot);

            cell.addEventListener("click", () => clickCell(row, col));
            board_element.appendChild(cell);
        }
    }
    board_element.appendChild(pieces_layer);
}

function render() {
    renderStatus();
    renderTool();
    drawBoard();
}

// turns
function act(action) {
    if (game.status !== "playing") return false;

    const next = step(map, game, action);
    if (!next) return false;

    if (action.d_col) thief_faces_left = action.d_col < 0;
    game = next;
    recordFinish();
    aiming = false;
    hint = "";
    render();
    if (game.status === "escaped") saveResult();
    if (game.status !== "playing") showResult();
    return true;
}

function clickCell(row, col) {
    if (!aiming || game.tool !== "noise") return;
    if (!act({ type: "noise", row, col })) {
        hint = "No guard is close enough to hear that.";
        render();
    }
}

// input
const KEY_ACTIONS = {
    ArrowUp: { type: "move", d_row: -1, d_col: 0 },
    w: { type: "move", d_row: -1, d_col: 0 },
    ArrowDown: { type: "move", d_row: 1, d_col: 0 },
    s: { type: "move", d_row: 1, d_col: 0 },
    ArrowLeft: { type: "move", d_row: 0, d_col: -1 },
    a: { type: "move", d_row: 0, d_col: -1 },
    ArrowRight: { type: "move", d_row: 0, d_col: 1 },
    d: { type: "move", d_row: 0, d_col: 1 },
    " ": { type: "wait" },
    ".": { type: "wait" },
};

document.addEventListener("keydown", (event) => {
    if (event.target.closest("input, textarea, select, [contenteditable]"))
        return;
    if (event.key === "r") {
        restart();
        return;
    }
    if (result_dialog.open) return;
    if (event.key === "q") {
        useTool();
        return;
    }
    const tool_index = ["1", "2", "3"].indexOf(event.key);
    if (tool_index !== -1) {
        chooseTool(TOOL_TYPES[tool_index]);
        return;
    }
    if (event.key === "Escape" && aiming) {
        aiming = false;
        render();
        return;
    }

    let action = KEY_ACTIONS[event.key];
    if (!action) return;
    event.preventDefault();

    if (aiming && game.tool === "dash" && action.type === "move") {
        action = { ...action, type: "dash" };
        if (!act(action)) {
            hint = "Can't dash that way.";
            render();
        }
        return;
    }
    act(action);
});

copy_button.addEventListener("click", async (event) => {
    event.currentTarget.blur();
    try {
        await navigator.clipboard.writeText(shareText());
        copy_button.textContent = "Copied!";
    } catch {
        copy_button.textContent = "Select the text to copy";
    }
});

tool_button.addEventListener("click", (event) => {
    event.currentTarget.blur();
    useTool();
});

// buttons
document.getElementById("try-again").addEventListener("click", restart);
document
    .getElementById("close-result")
    .addEventListener("click", () => result_dialog.close());

document.getElementById("restart").addEventListener("click", (event) => {
    event.currentTarget.blur();
    restart();
});

// start
restart();
