// constants
const DIRECTIONS = {
    up: [-1, 0],
    down: [1, 0],
    left: [0, -1],
    right: [0, 1],
};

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

// turns
function startState(map) {
    const start = findTile(map, "S");
    return {
        row: start.row,
        col: start.col,
        turn: 0,
        status: "playing",
    };
}

function step(map, state, action) {
    if (state.status !== "playing") return null;

    const path = [];
    if (action.type === "move") {
        const r = state.row + action.d_row;
        const c = state.col + action.d_col;
        if (isWall(map, r, c)) return null;
        path.push([r, c]);
    }

    const next = {
        row: state.row,
        col: state.col,
        turn: state.turn + 1,
        status: "playing",
    };

    for (const [r, c] of path.length > 0 ? path : [[state.row, state.col]]) {
        next.row = r;
        next.col = c;
        if (tileAt(map, r, c) === "E") {
            next.status = "escaped";
            return next;
        }
    }
    return next;
}

// exports
if (typeof module !== "undefined") {
    module.exports = {
        DIRECTIONS,
        tileAt,
        isWall,
        findTile,
        startState,
        step,
    };
}
