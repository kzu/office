// Where people can walk in the office, and the way from one point to another: a grid over the floor, blocked by the walls (but
// where a door or an opening is) and by the furniture, searched with A* and then pulled tight, after the trabajo project.
//
// Coordinates are those of the world, in meters (see iso.js). The grid also covers the street in front of the entrance, where the
// people who arrive start and where those who leave go.

const CELL = 0.2;    // the side of a cell, in meters
const RADIUS = 0.2;  // half the width of a walking person
const STREET = 1.6;  // how far the street goes in front of the entrance

const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

export function buildWalk(layout) {
    const gw = Math.ceil(layout.width / CELL), gh = Math.ceil((layout.depth + STREET) / CELL);
    const roomAt = (x, y) => layout.rooms.find(r => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.depth) ?? null;
    const openings = new Set(layout.openings.map(o => `${o.axis}:${o.x}:${o.y}`));
    const entrances = layout.openings.filter(o => o.kind === "entrance");

    // The walls: every tile edge between two rooms or between a room and the outside, but the openings.
    const walls = [];
    const edge = (axis, x, y) => {
        const a = axis === "x" ? roomAt(x + 0.5, y - 0.5) : roomAt(x - 0.5, y + 0.5);
        const b = roomAt(x + 0.5, y + 0.5);
        if (a === b || openings.has(`${axis}:${x}:${y}`)) return;
        walls.push(axis === "x" ? [x, y, x + 1, y] : [x, y, x, y + 1]);
    };
    for (let y = 0; y <= layout.depth; y++) for (let x = 0; x < layout.width; x++) edge("x", x, y);
    for (let x = 0; x <= layout.width; x++) for (let y = 0; y < layout.depth; y++) edge("y", x, y);

    // What stands on the floor: the furniture but the rugs, and the desks.
    const solids = [
        ...layout.furniture.filter(f => f.kind !== "rug").map(f => [f.x, f.y, f.x + f.width, f.y + f.depth]),
        ...layout.desks.map(d => [d.x, d.y, d.x + d.width, d.y + d.depth]),
    ];
    const inStreet = (x, y) => y >= layout.depth && y < layout.depth + STREET
        && entrances.some(o => o.axis === "x" && x >= o.x - 0.5 && x < o.x + 1.5);
    const nearWall = (x, y) => walls.some(([ax, ay, bx, by]) => {
        const px = Math.max(Math.min(x, Math.max(ax, bx)), Math.min(ax, bx)), py = Math.max(Math.min(y, Math.max(ay, by)), Math.min(ay, by));
        return Math.hypot(x - px, y - py) < RADIUS;
    });
    const nearSolid = (x, y) => solids.some(([x0, y0, x1, y1]) => x > x0 - RADIUS && x < x1 + RADIUS && y > y0 - RADIUS && y < y1 + RADIUS);

    const blocked = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
            const x = (gx + 0.5) * CELL, y = (gy + 0.5) * CELL;
            const inside = roomAt(x, y) || inStreet(x, y);
            blocked[gy * gw + gx] = !inside || nearWall(x, y) || nearSolid(x, y) ? 1 : 0;
        }
    }

    const cellOf = (x, y) => Math.min(gh - 1, Math.max(0, Math.floor(y / CELL))) * gw + Math.min(gw - 1, Math.max(0, Math.floor(x / CELL)));
    const center = i => ({ x: (i % gw + 0.5) * CELL, y: (Math.floor(i / gw) + 0.5) * CELL });
    const isFree = (x, y) => x >= 0 && y >= 0 && x < gw * CELL && y < gh * CELL && !blocked[cellOf(x, y)];

    function nearestFree(p) {
        const start = cellOf(p.x, p.y);
        if (!blocked[start]) return start;
        const sx = start % gw, sy = Math.floor(start / gw);
        for (let r = 1; r < 30; r++) {
            let best = -1, bestDistance = Infinity;
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    const x = sx + dx, y = sy + dy;
                    if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
                    const i = y * gw + x;
                    if (blocked[i]) continue;
                    const c = center(i), d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2;
                    if (d < bestDistance) { bestDistance = d; best = i; }
                }
            }
            if (best >= 0) return best;
        }
        return start;
    }

    // Whether a person can walk the straight segment from a to b.
    function clearLine(a, b) {
        const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL / 2));
        for (let i = 1; i < n; i++) {
            const t = i / n;
            if (!isFree(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
        }
        return true;
    }

    const size = gw * gh;
    const gScore = new Float32Array(size), fScore = new Float32Array(size), came = new Int32Array(size), state = new Uint8Array(size);

    /**
     * The way from `from` to `to`: the points to walk to after `from`, the last one exactly `to`, also when `to` is in furniture (a
     * chair, a seat of a sofa).
     */
    function findPath(from, to) {
        if (Math.hypot(to.x - from.x, to.y - from.y) < 0.02) return [];
        if (isFree(from.x, from.y) && isFree(to.x, to.y) && clearLine(from, to)) return [{ x: to.x, y: to.y }];
        const s = nearestFree(from), g = nearestFree(to);
        state.fill(0);
        const heap = [];
        const push = i => {
            heap.push(i);
            for (let k = heap.length - 1; k > 0;) {
                const p = (k - 1) >> 1;
                if (fScore[heap[p]] <= fScore[heap[k]]) break;
                [heap[p], heap[k]] = [heap[k], heap[p]];
                k = p;
            }
        };
        const pop = () => {
            const top = heap[0], last = heap.pop();
            if (heap.length) {
                heap[0] = last;
                for (let k = 0; ;) {
                    const l = k * 2 + 1, r = l + 1;
                    let m = k;
                    if (l < heap.length && fScore[heap[l]] < fScore[heap[m]]) m = l;
                    if (r < heap.length && fScore[heap[r]] < fScore[heap[m]]) m = r;
                    if (m === k) break;
                    [heap[m], heap[k]] = [heap[k], heap[m]];
                    k = m;
                }
            }
            return top;
        };
        const gx = g % gw, gy = Math.floor(g / gw);
        const h = i => {
            const dx = Math.abs(i % gw - gx), dy = Math.abs(Math.floor(i / gw) - gy);
            return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
        };
        gScore[s] = 0;
        fScore[s] = h(s);
        came[s] = -1;
        state[s] = 1;
        push(s);
        let found = false;
        while (heap.length) {
            const cur = pop();
            if (state[cur] === 2) continue;
            if (cur === g) { found = true; break; }
            state[cur] = 2;
            const cx = cur % gw, cy = Math.floor(cur / gw);
            for (const [dx, dy, cost] of DIRS) {
                const nx = cx + dx, ny = cy + dy;
                if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
                const ni = ny * gw + nx;
                if (blocked[ni] || state[ni] === 2) continue;
                if (dx && dy && (blocked[cy * gw + nx] || blocked[ny * gw + cx])) continue;   // no cutting corners
                const tentative = gScore[cur] + cost;
                if (state[ni] === 1 && tentative >= gScore[ni]) continue;
                gScore[ni] = tentative;
                fScore[ni] = tentative + h(ni);
                came[ni] = cur;
                state[ni] = 1;
                push(ni);
            }
        }
        if (!found) return [{ x: to.x, y: to.y }];
        const cells = [];
        for (let i = g; i !== -1; i = came[i]) cells.push(center(i));
        cells.reverse();
        // Pull the way tight: only the points needed to walk around what is in the way.
        const out = [];
        let anchor = isFree(from.x, from.y) ? from : cells[0];
        if (anchor !== from) out.push(anchor);
        for (let i = anchor === from ? 0 : 1; i < cells.length;) {
            let j = cells.length - 1;
            while (j > i && !clearLine(anchor, cells[j])) j--;
            anchor = cells[j];
            out.push(anchor);
            i = j + 1;
        }
        const last = out[out.length - 1];
        if (isFree(to.x, to.y) && out.length >= 2 && clearLine(out[out.length - 2], to)) out[out.length - 1] = { x: to.x, y: to.y };
        else if (!last || Math.hypot(last.x - to.x, last.y - to.y) > 0.05) out.push({ x: to.x, y: to.y });
        return out;
    }

    // The street in front of the first entrance: where people arrive from and leave to.
    const door = entrances[0];
    const street = door ? { x: door.x + (entrances.filter(o => o.y === door.y).length > 1 ? 1 : 0.5), y: layout.depth + STREET - 0.3 } : { x: 1, y: 1 };

    return { isFree, findPath, street, freePoint: p => (isFree(p.x, p.y) ? p : center(nearestFree(p))) };
}
