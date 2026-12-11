// constants
const VISION_RANGE = 3;
const PAR_BONUS = 200;
const SMOKE_TURNS = 2;
const NOISE_RANGE = 6;
const NOISE_LOOK_TURNS = 2;
const TOOL_TYPES = ["smoke", "noise", "dash"];

const DIRECTIONS = {
    up: [-1, 0],
    down: [1, 0],
    left: [0, -1],
    right: [0, 1],
};

const MOVE_ACTIONS = [
    { type: "move", d_row: -1, d_col: 0 },
    { type: "move", d_row: 1, d_col: 0 },
    { type: "move", d_row: 0, d_col: -1 },
    { type: "move", d_row: 0, d_col: 1 },
    { type: "wait" },
];

// map logic
function tileAt(map, row, col) {
    if (
        row < 0 ||
        row >= map.grid.length ||
        col < 0 ||
        col >= map.grid[0].length
    ) {
        return "#";
    }
    return map.grid[row][col];
}

function isWall(map, row, col) {
    return tileAt(map, row, col) === "#";
}

function findTile(map, tile) {
    for (let row = 0; row < map.grid.length; row++) {
        const col = map.grid[row].indexOf(tile);
        if (col !== -1) return { row, col };
    }
    return null;
}

function allLootMask(map) {
    return (1 << map.loot.length) - 1;
}

function lootValue(map, loot_mask) {
    return map.loot.reduce(
        (sum, loot, index) =>
            loot_mask & (1 << index) ? sum + loot.value : sum,
        0,
    );
}

function lootCount(map, loot_mask) {
    return map.loot.filter((_, index) => loot_mask & (1 << index)).length;
}

function directionBetween(from_row, from_col, to_row, to_col) {
    return Object.keys(DIRECTIONS).find((dir) => {
        const [d_row, d_col] = DIRECTIONS[dir];
        return from_row + d_row === to_row && from_col + d_col === to_col;
    });
}

// guard logic
function guardPose(guard, turn) {
    if (guard.type === "moving") {
        const length = guard.route.length;
        const [row, col] = guard.route[turn % length];
        const [next_row, next_col] = guard.route[(turn + 1) % length];
        return {
            row,
            col,
            facing: directionBetween(row, col, next_row, next_col),
        };
    }

    const tick = Math.floor(turn / guard.turn_every);
    const count = guard.facings.length;
    let index = tick % count;
    if (guard.type === "camera" && count > 1) {
        const sweep = 2 * count - 2;
        index = tick % sweep;
        if (index >= count) index = sweep - index;
    }
    return { row: guard.row, col: guard.col, facing: guard.facings[index] };
}

function guardCycle(guard) {
    if (guard.type === "moving") return guard.route.length;
    if (guard.type === "camera" && guard.facings.length > 1) {
        return guard.turn_every * (2 * guard.facings.length - 2);
    }
    return guard.turn_every * guard.facings.length;
}

function guardsCycle(map) {
    const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
    const lcm = (a, b) => (a * b) / gcd(a, b);
    return map.guards.reduce(
        (cycle, guard) => lcm(cycle, guardCycle(guard)),
        1,
    );
}

function startGuards(map) {
    return map.guards.map(() => ({ clock: 0, detour: [] }));
}

function guardPoses(map, guards) {
    return guards.map((g, index) =>
        g.detour.length > 0
            ? g.detour[0]
            : guardPose(map.guards[index], g.clock),
    );
}

function advanceGuards(guards) {
    return guards.map((g) =>
        g.detour.length > 0
            ? { clock: g.clock, detour: g.detour.slice(1) }
            : { clock: g.clock + 1, detour: g.detour },
    );
}

// noise
function findPath(map, from_row, from_col, to_row, to_col, max_steps) {
    const key = (r, c) => `${r},${c}`;
    const came_from = new Map([[key(from_row, from_col), null]]);
    let frontier = [[from_row, from_col]];

    for (let steps = 0; steps <= max_steps && frontier.length > 0; steps++) {
        const next_frontier = [];
        for (const [row, col] of frontier) {
            if (row === to_row && col === to_col) {
                const path = [];
                for (let k = key(row, col); k !== null; k = came_from.get(k)) {
                    path.unshift(k.split(",").map(Number));
                }
                return path;
            }
            for (const [d_row, d_col] of Object.values(DIRECTIONS)) {
                const r = row + d_row;
                const c = col + d_col;
                if (isWall(map, r, c) || came_from.has(key(r, c))) continue;
                came_from.set(key(r, c), key(row, col));
                next_frontier.push([r, c]);
            }
        }
        frontier = next_frontier;
    }
    return null;
}

function distractGuards(map, guards, row, col) {
    if (isWall(map, row, col)) return null;
    const poses = guardPoses(map, guards);

    let best = null;
    map.guards.forEach((guard, index) => {
        if (guard.type === "camera" || guards[index].detour.length > 0) return;
        const pose = poses[index];
        const path = findPath(map, pose.row, pose.col, row, col, NOISE_RANGE);
        if (path && (best === null || path.length < best.path.length)) {
            best = { index, path };
        }
    });
    if (best === null) return null;

    const start = poses[best.index];
    const forward = best.path;
    const look = Array(NOISE_LOOK_TURNS).fill(forward[forward.length - 1]);
    const back = forward.slice(1, -1).reverse();
    const tiles = [...forward, ...look, ...back];

    let facing = start.facing;
    const detour = tiles.map(([r, c], i) => {
        const [next_r, next_c] =
            i + 1 < tiles.length ? tiles[i + 1] : [start.row, start.col];
        facing = directionBetween(r, c, next_r, next_c) ?? facing;
        return { row: r, col: c, facing };
    });

    return guards.map((g, index) =>
        index === best.index ? { clock: g.clock, detour } : g,
    );
}

// vision
function smokeCovers(smoke, turn, row, col) {
    return (
        smoke !== null &&
        turn <= smoke.until_turn &&
        Math.abs(row - smoke.row) <= 1 &&
        Math.abs(col - smoke.col) <= 1
    );
}

function visionTiles(map, pose, smoke = null, turn = 0) {
    const tiles = [[pose.row, pose.col]];
    if (smokeCovers(smoke, turn, pose.row, pose.col)) return tiles;
    const [d_row, d_col] = DIRECTIONS[pose.facing];

    for (let i = 1; i <= VISION_RANGE; i++) {
        const row = pose.row + d_row * i;
        const col = pose.col + d_col * i;
        if (isWall(map, row, col) || smokeCovers(smoke, turn, row, col)) break;
        tiles.push([row, col]);
    }
    return tiles;
}

function isSeen(map, poses, row, col, smoke = null, turn = 0) {
    return poses.some((pose) =>
        visionTiles(map, pose, smoke, turn).some(
            ([r, c]) => r === row && c === col,
        ),
    );
}

// turns
function startState(map, tool = null) {
    const start = findTile(map, "S");
    return {
        row: start.row,
        col: start.col,
        loot_mask: 0,
        turn: 0,
        status: "playing",
        guards: startGuards(map),
        smoke: null,
        tool,
        tool_used: false,
    };
}

function step(map, state, action) {
    if (state.status !== "playing") return null;

    const uses_tool = TOOL_TYPES.includes(action.type);
    if (uses_tool && (state.tool_used || state.tool !== action.type))
        return null;

    const path = [];
    if (action.type === "move" || action.type === "dash") {
        const distance = action.type === "dash" ? 2 : 1;
        for (let i = 1; i <= distance; i++) {
            const r = state.row + action.d_row * i;
            const c = state.col + action.d_col * i;
            if (isWall(map, r, c)) return null;
            path.push([r, c]);
        }
    }

    let smoke = state.smoke;
    if (action.type === "smoke") {
        smoke = {
            row: state.row,
            col: state.col,
            until_turn: state.turn + SMOKE_TURNS,
        };
    }

    let guards = state.guards;
    if (action.type === "noise") {
        guards = distractGuards(map, guards, action.row, action.col);
        if (guards === null) return null;
    }

    const next = {
        row: state.row,
        col: state.col,
        loot_mask: state.loot_mask,
        turn: state.turn + 1,
        status: "playing",
        guards: advanceGuards(guards),
        smoke,
        tool: state.tool,
        tool_used: state.tool_used || uses_tool,
    };

    const poses_now = guardPoses(map, guards);
    for (const [r, c] of path.length > 0 ? path : [[state.row, state.col]]) {
        next.row = r;
        next.col = c;
        map.loot.forEach((loot, index) => {
            if (loot.row === r && loot.col === c) next.loot_mask |= 1 << index;
        });

        if (isSeen(map, poses_now, r, c, smoke, state.turn)) {
            next.status = "caught";
            return next;
        }
        if (tileAt(map, r, c) === "E") {
            next.status = "escaped";
            return next;
        }
    }

    if (
        isSeen(
            map,
            guardPoses(map, next.guards),
            next.row,
            next.col,
            smoke,
            next.turn,
        )
    ) {
        next.status = "caught";
    }
    return next;
}

// solver
function solvePar(map) {
    const cycle = guardsCycle(map);
    const goal = allLootMask(map);
    const rows = map.grid.length;
    const cols = map.grid[0].length;

    const seen = [];
    for (let phase = 0; phase < cycle; phase++) {
        const poses = map.guards.map((guard) => guardPose(guard, phase));
        const grid = [];
        for (let row = 0; row < rows; row++) {
            grid.push([]);
            for (let col = 0; col < cols; col++) {
                grid[row].push(
                    !isWall(map, row, col) && isSeen(map, poses, row, col),
                );
            }
        }
        seen.push(grid);
    }

    const loot_at = {};
    map.loot.forEach((loot, index) => {
        loot_at[`${loot.row},${loot.col}`] = 1 << index;
    });

    const start = startState(map);
    const key = (row, col, mask, phase) =>
        ((row * cols + col) * (goal + 1) + mask) * cycle + phase;
    let frontier = [[start.row, start.col, 0]];
    const visited = new Set([key(start.row, start.col, 0, 0)]);

    for (let turn = 0; frontier.length > 0; turn++) {
        const now = seen[turn % cycle];
        const after = seen[(turn + 1) % cycle];
        const next_frontier = [];

        for (const [row, col, mask] of frontier) {
            for (const action of MOVE_ACTIONS) {
                const r = row + (action.d_row ?? 0);
                const c = col + (action.d_col ?? 0);
                if (isWall(map, r, c) || now[r][c]) continue;

                const new_mask = mask | (loot_at[`${r},${c}`] ?? 0);
                if (tileAt(map, r, c) === "E") {
                    if (new_mask === goal) return turn + 1;
                    continue;
                }
                if (after[r][c]) continue;

                const k = key(r, c, new_mask, (turn + 1) % cycle);
                if (visited.has(k)) continue;
                visited.add(k);
                next_frontier.push([r, c, new_mask]);
            }
        }
        frontier = next_frontier;
    }
    return null;
}

// scorer
function rating(map, state, par) {
    if (state.status !== "escaped") return "Caught";
    const all_loot = state.loot_mask === allLootMask(map);
    if (all_loot && par !== null && state.turn <= par) return "Clean";
    if (all_loot) return "Pro";
    return "Escaped";
}

function score(map, state, par) {
    if (state.status !== "escaped") return 0;
    const bonus = par !== null && state.turn <= par ? PAR_BONUS : 0;
    return lootValue(map, state.loot_mask) + bonus;
}

// exports
if (typeof module !== "undefined") {
    module.exports = {
        VISION_RANGE,
        DIRECTIONS,
        MOVE_ACTIONS,
        TOOL_TYPES,
        tileAt,
        isWall,
        findTile,
        allLootMask,
        lootValue,
        lootCount,
        guardPose,
        guardCycle,
        guardsCycle,
        startGuards,
        guardPoses,
        advanceGuards,
        findPath,
        distractGuards,
        smokeCovers,
        visionTiles,
        isSeen,
        startState,
        step,
        solvePar,
        rating,
        score,
    };
}
