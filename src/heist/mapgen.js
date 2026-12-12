// constants
const LAUNCH_DATE = "2026-12-01";
const MAX_TRIES = 200;
const MAX_GUARD_CYCLE = 48;
const MIN_PAR = 16;
const MAX_PAR = 60;
const MIN_GUARD_DELAY = 4;

const LOOT_TYPES = [
    { value: 100, icon: "💰" },
    { value: 200, icon: "💍" },
    { value: 300, icon: "👑" },
    { value: 400, icon: "🏺" },
    { value: 500, icon: "💎" },
];

// fallback map
const FALLBACK_LEVEL = {
    grid: [
        "#########",
        "#S..#...#",
        "#.#.#.#.#",
        "#.#...#.#",
        "#...#...#",
        "#.#.#.#.#",
        "#.#...#.#",
        "#...#..E#",
        "#########",
    ],
    loot: [
        { row: 5, col: 1, value: 100, icon: "💰" },
        { row: 2, col: 5, value: 200, icon: "💍" },
        { row: 1, col: 7, value: 300, icon: "👑" },
    ],
    guards: [
        {
            type: "moving",
            route: [
                [3, 3],
                [3, 4],
                [3, 5],
                [4, 5],
                [5, 5],
                [6, 5],
                [6, 4],
                [6, 3],
                [5, 3],
                [4, 3],
            ],
        },
        {
            type: "stationary",
            row: 4,
            col: 7,
            facings: ["up", "left", "down", "left"],
            turn_every: 2,
        },
        {
            type: "camera",
            row: 7,
            col: 1,
            facings: ["right", "up"],
            turn_every: 4,
        },
    ],
};

// daily seed
function dateKey(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function heistNumber(date_key) {
    const day_ms = 24 * 60 * 60 * 1000;
    return (
        Math.round((Date.parse(date_key) - Date.parse(LAUNCH_DATE)) / day_ms) +
        1
    );
}

function hashString(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function createRng(seed) {
    let a = seed >>> 0;
    const next = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const int = (n) => Math.floor(next() * n);
    const pick = (list) => list[int(list.length)];
    const shuffle = (list) => {
        const copy = [...list];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = int(i + 1);
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    };
    return { next, int, pick, shuffle };
}

// maze
const SIZE = 9;
const CELLS = [1, 3, 5, 7];

function openNeighbors(grid, row, col) {
    return Object.keys(DIRECTIONS).filter((dir) => {
        const [d_row, d_col] = DIRECTIONS[dir];
        return grid[row + d_row]?.[col + d_col] !== "#";
    });
}

function floorTiles(grid) {
    const tiles = [];
    for (let row = 0; row < SIZE; row++) {
        for (let col = 0; col < SIZE; col++) {
            if (grid[row][col] !== "#") tiles.push([row, col]);
        }
    }
    return tiles;
}

function carveMaze(rng) {
    const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill("#"));
    const visited = new Set();
    const stack = [[rng.pick(CELLS), rng.pick(CELLS)]];
    visited.add(stack[0].join(","));
    grid[stack[0][0]][stack[0][1]] = ".";

    while (stack.length > 0) {
        const [row, col] = stack[stack.length - 1];
        const options = rng
            .shuffle(Object.values(DIRECTIONS))
            .filter(([d_row, d_col]) => {
                const r = row + d_row * 2;
                const c = col + d_col * 2;
                return (
                    CELLS.includes(r) &&
                    CELLS.includes(c) &&
                    !visited.has(`${r},${c}`)
                );
            });
        if (options.length === 0) {
            stack.pop();
            continue;
        }
        const [d_row, d_col] = options[0];
        grid[row + d_row][col + d_col] = ".";
        grid[row + d_row * 2][col + d_col * 2] = ".";
        visited.add(`${row + d_row * 2},${col + d_col * 2}`);
        stack.push([row + d_row * 2, col + d_col * 2]);
    }

    for (let row = 1; row < SIZE - 1; row++) {
        for (let col = 1; col < SIZE - 1; col++) {
            const between_rooms = (row % 2 === 1) !== (col % 2 === 1);
            if (between_rooms && grid[row][col] === "#" && rng.next() < 0.3) {
                grid[row][col] = ".";
            }
        }
    }
    return grid;
}

// guard placement
function findLoops(grid) {
    const loops = [];
    for (const r1 of CELLS)
        for (const r2 of CELLS)
            for (const c1 of CELLS)
                for (const c2 of CELLS) {
                    if (r2 <= r1 || c2 <= c1) continue;
                    const route = [];
                    for (let c = c1; c < c2; c++) route.push([r1, c]);
                    for (let r = r1; r < r2; r++) route.push([r, c2]);
                    for (let c = c2; c > c1; c--) route.push([r2, c]);
                    for (let r = r2; r > r1; r--) route.push([r, c1]);
                    if (route.every(([r, c]) => grid[r][c] !== "#"))
                        loops.push(route);
                }
    return loops;
}

function findCorridors(grid) {
    const corridors = [];
    for (const [d_row, d_col] of [
        [0, 1],
        [1, 0],
    ]) {
        for (let row = 1; row < SIZE - 1; row++) {
            for (let col = 1; col < SIZE - 1; col++) {
                const before = grid[row - d_row][col - d_col];
                if (grid[row][col] === "#" || before !== "#") continue;
                const run = [];
                let r = row;
                let c = col;
                while (grid[r][c] !== "#") {
                    run.push([r, c]);
                    r += d_row;
                    c += d_col;
                }
                if (run.length >= 3)
                    corridors.push([...run, ...run.slice(1, -1).reverse()]);
            }
        }
    }
    return corridors;
}

function makeMoving(rng, grid, is_free) {
    const options = [...findLoops(grid), ...findCorridors(grid)].filter(
        (route) => route.every(([r, c]) => is_free(r, c)),
    );
    if (options.length === 0) return null;

    let route = rng.pick(options);
    if (rng.next() < 0.5) route = [...route].reverse();
    const offset = rng.int(route.length);
    route = [...route.slice(offset), ...route.slice(0, offset)];
    return { type: "moving", route };
}

function makeWatcher(rng, grid, type, is_free) {
    const options = floorTiles(grid).filter(
        ([r, c]) => is_free(r, c) && openNeighbors(grid, r, c).length >= 2,
    );
    if (options.length === 0) return null;

    const [row, col] = rng.pick(options);
    const open = openNeighbors(grid, row, col);
    if (type === "stationary") {
        return { type, row, col, facings: rng.shuffle(open), turn_every: 2 };
    }
    const clockwise = ["up", "right", "down", "left"].filter((dir) =>
        open.includes(dir),
    );
    return {
        type,
        row,
        col,
        facings: clockwise.slice(0, 3),
        turn_every: 1 + rng.int(3),
    };
}

// map building
function manhattan(a_row, a_col, b_row, b_col) {
    return Math.abs(a_row - b_row) + Math.abs(a_col - b_col);
}

function buildCandidate(rng) {
    const grid = carveMaze(rng);

    const corners = [
        [1, 1],
        [1, 7],
        [7, 1],
        [7, 7],
    ];
    const corner = rng.int(4);
    const [start_row, start_col] = corners[corner];
    const [exit_row, exit_col] = corners[3 - corner];
    grid[start_row][start_col] = "S";
    grid[exit_row][exit_col] = "E";

    const taken = new Set();
    const is_free = (r, c) =>
        manhattan(r, c, start_row, start_col) > 3 &&
        !(r === exit_row && c === exit_col) &&
        !taken.has(`${r},${c}`);

    const guards = [];
    const guard_count = 2 + rng.int(2);
    for (let i = 0; i < guard_count; i++) {
        const type =
            i === 0 ? "moving" : rng.pick(["moving", "stationary", "camera"]);
        const guard =
            type === "moving"
                ? makeMoving(rng, grid, is_free)
                : makeWatcher(rng, grid, type, is_free);
        if (!guard) continue;
        const tiles =
            guard.type === "moving" ? guard.route : [[guard.row, guard.col]];
        tiles.forEach(([r, c]) => taken.add(`${r},${c}`));
        guards.push(guard);
    }

    rng.pick(TOOL_TYPES);

    const map = {
        grid: grid.map((row) => row.join("")),
        loot: [],
        guards,
    };

    const cycle = guardsCycle(map);
    const exposure = (r, c) => {
        let seen = 0;
        for (let t = 0; t < cycle; t++) {
            const poses = map.guards.map((guard) => guardPose(guard, t));
            if (isSeen(map, poses, r, c)) seen++;
        }
        return seen / cycle;
    };
    const loot_options = floorTiles(grid).filter(
        ([r, c]) =>
            map.grid[r][c] === "." &&
            !taken.has(`${r},${c}`) &&
            manhattan(r, c, start_row, start_col) >= 3 &&
            !(r === exit_row && c === exit_col),
    );
    const loot_count = 3 + rng.int(3);
    const chosen = [];
    for (const [r, c] of rng.shuffle(loot_options)) {
        if (chosen.length === loot_count) break;
        if (chosen.some(([cr, cc]) => manhattan(r, c, cr, cc) < 3)) continue;
        chosen.push([r, c]);
    }
    chosen
        .map(([r, c]) => ({ row: r, col: c, risk: exposure(r, c) }))
        .sort((a, b) => a.risk - b.risk)
        .forEach((spot, index) => {
            const type = LOOT_TYPES[index + LOOT_TYPES.length - chosen.length];
            map.loot.push({ row: spot.row, col: spot.col, ...type });
        });

    return map;
}

// daily map
function generateDailyMap(date_key) {
    const rng = createRng(hashString(`heist-${date_key}`));
    const number = heistNumber(date_key);

    for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
        const map = buildCandidate(rng);
        if (map.loot.length < 3 || map.guards.length < 2) continue;
        if (guardsCycle(map) > MAX_GUARD_CYCLE) continue;

        const par = solvePar(map);
        if (par === null || par < MIN_PAR || par > MAX_PAR) continue;

        const free_par = solvePar({ ...map, guards: [] });
        if (par - free_par < MIN_GUARD_DELAY) continue;

        return { map, par, number, date_key };
    }
    return {
        map: FALLBACK_LEVEL,
        par: solvePar(FALLBACK_LEVEL),
        number,
        date_key,
    };
}

// exports
if (typeof module !== "undefined") {
    module.exports = {
        dateKey,
        heistNumber,
        hashString,
        createRng,
        buildCandidate,
        generateDailyMap,
        FALLBACK_LEVEL,
    };
}
