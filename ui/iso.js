// The geometry of the office: an isometric projection, and the scene built from the layout of the plugin.
//
// World units are tiles of one meter. X grows to the lower right of the screen, Y to the lower left, Z up. The camera looks from
// +X +Y +Z, so of a box it sees the top, the face at +Y (lower left) and the face at +X (lower right). Everything that stands is a box
// with bounds; the boxes are drawn back to front by a topological sort, which is right for boxes that do not intersect, where sorting
// by a single depth value is not (a long table and the chairs around it).

export const TILE_W = 64;   // screen width of a tile
export const TILE_H = 32;   // screen height of a tile
export const UNIT_Z = 34;   // screen height of one meter

export const WALL = { full: 2.6, low: 0.45, cut: 0.22, thickness: 0.12 };
export const WALL_MODES = ["up", "cutaway", "down"];

export function project(x, y, z = 0) {
    return [(x - y) * TILE_W / 2, (x + y) * TILE_H / 2 - z * UNIT_Z];
}

// The point of the floor (Z = 0) under a point of the screen.
export function unproject(sx, sy) {
    const a = sx / (TILE_W / 2);
    const b = sy / (TILE_H / 2);
    return [(a + b) / 2, (b - a) / 2];
}

const points = list => list.map(([x, y, z]) => project(x, y, z).map(v => v.toFixed(1)).join(",")).join(" ");

// Colors of the scene. They are the office's own, the same in both themes, like the inside of a building seen from above.
export const PALETTE = {
    floor: {
        carpet: ["#7d93a6", "#768ca0"],
        wood: ["#c99c68", "#c29462"],
        tile: ["#ece7dc", "#dcd5c6"],
        stone: ["#d3cab8", "#cbc1ad"],
    },
    wall: "#efe6d6",
    wallTop: "#b7aa92",
    window: "#a8d2ee",
    windowFrame: "#ffffff",
    oak: "#e6d7bd",
    walnut: "#8b5a3c",
    steel: "#8a9099",
    dark: "#2b2f36",
    screen: "#78bde8",
    fabric: "#3e4b5e",
    white: "#f3f4f5",
    leaf: ["#4f9d4f", "#3e8a43", "#5fb35a"],
    pot: "#b5653d",
    rug: { "lead-rug": "#a35d6a", "lobby-rug": "#6b7f99" },
    sofa: { "lead-sofa": "#8e5a9b", "kitchen-sofa": "#c0504d", "lobby-sofa": "#4c7fb0" },
};

// A color made lighter (amount > 0) or darker (amount < 0).
export function shade(hex, amount) {
    const value = parseInt(hex.slice(1), 16);
    const mix = (channel) => {
        const c = (value >> channel) & 255;
        return Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount));
    };
    return `#${((mix(16) << 16) | (mix(8) << 8) | mix(0)).toString(16).padStart(6, "0")}`;
}

// A box: bounds, and the three faces the camera sees.
function box(key, x0, y0, z0, w, d, h, color, extra) {
    return { key, x0, y0, z0, x1: x0 + w, y1: y0 + d, z1: z0 + h, color, top: extra?.top, faces: extra?.faces ?? [] };
}

// The polygons of a box, as plain data the view draws: [{ points, fill }].
export function boxPolygons(item) {
    const { x0, y0, z0, x1, y1, z1, color } = item;
    const top = item.top ?? shade(color, 0.12);
    const polygons = [];
    if (z1 - z0 > 0.001) {
        polygons.push({ points: points([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]), fill: shade(color, -0.08) });   // +Y face
        polygons.push({ points: points([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]), fill: shade(color, -0.22) });   // +X face
    }
    polygons.push({ points: points([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]), fill: top });                      // top
    for (const face of item.faces) polygons.push({ points: points(face.corners), fill: face.fill, stroke: face.stroke });
    return polygons;
}

// A quad on the +Y face (y = constant) or the +X face (x = constant) of a box, such as a window or a screen.
const quadY = (y, xa, xb, za, zb) => [[xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb]];
const quadX = (x, ya, yb, za, zb) => [[x, ya, za], [x, yb, za], [x, yb, zb], [x, ya, zb]];

// ---- The scene -------------------------------------------------------------------------------------------------------------

export function buildScene(layout, wallMode = "cutaway") {
    const roomAt = roomIndex(layout);
    const openings = new Map(layout.openings.map(o => [`${o.axis}:${o.x}:${o.y}`, o]));
    const floors = buildFloors(layout, roomAt);
    const flats = [];
    const items = [];
    buildWalls(layout, roomAt, openings, wallMode, items, flats);
    for (const desk of layout.desks) buildDesk(desk, items);
    for (const piece of layout.furniture) buildFurniture(piece, items, flats);
    return { floors, flats, items: sortBackToFront(items), labels: buildLabels(layout), bounds: sceneBounds(layout) };
}

function roomIndex(layout) {
    const grid = Array.from({ length: layout.depth }, () => new Array(layout.width).fill(null));
    for (const room of layout.rooms) {
        for (let y = room.y; y < room.y + room.depth; y++) {
            for (let x = room.x; x < room.x + room.width; x++) grid[y][x] = room;
        }
    }
    return (x, y) => (x < 0 || y < 0 || x >= layout.width || y >= layout.depth ? null : grid[y][x]);
}

export function roomAtPoint(layout, x, y) {
    const tx = Math.floor(x), ty = Math.floor(y);
    return layout.rooms.find(r => tx >= r.x && tx < r.x + r.width && ty >= r.y && ty < r.y + r.depth) ?? null;
}

function buildFloors(layout, roomAt) {
    const tiles = [];
    for (let y = 0; y < layout.depth; y++) {
        for (let x = 0; x < layout.width; x++) {
            const room = roomAt(x, y);
            if (!room) continue;
            const colors = PALETTE.floor[room.floor] ?? PALETTE.floor.stone;
            tiles.push({ key: `f:${x}:${y}`, points: points([[x, y, 0], [x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0]]), fill: colors[(x + y) % 2] });
        }
    }
    return tiles;
}

// A wall on every tile edge between two rooms, or between a room and the outside, but where an opening is.
function buildWalls(layout, roomAt, openings, mode, items, flats) {
    const t = WALL.thickness;
    const heightOf = (back, outer) => {
        if (mode === "down") return WALL.cut;
        if (back) return WALL.full;
        if (outer) return WALL.cut;              // the front walls are always cut, so the rooms stay in view
        return mode === "up" ? WALL.full : WALL.low;
    };
    // Whether furniture stands against the back wall along the tile that starts at `from`.
    const blockedByFurniture = (axis, from) => layout.furniture.some(f =>
        axis === "x" ? f.y < 0.3 && f.x < from + 1 && f.x + f.width > from : f.x < 0.3 && f.y < from + 1 && f.y + f.depth > from);

    const edge = (axis, x, y) => {
        const a = axis === "x" ? roomAt(x, y - 1) : roomAt(x - 1, y);
        const b = roomAt(x, y);
        if (a === b) return;
        const opening = openings.get(`${axis}:${x}:${y}`);
        const outer = !a || !b;
        const back = outer && (axis === "x" ? y === 0 : x === 0);
        const h = heightOf(back, outer);
        const key = `w:${axis}:${x}:${y}`;
        if (opening) {
            if (opening.kind === "entrance") flats.push(doormat(axis, x, y));
            if (opening.kind === "door" && h === WALL.full) {
                items.push(axis === "x"
                    ? box(key + ":lintel", x, y - t / 2, 2.1, 1, t, h - 2.1, PALETTE.wall, { top: PALETTE.wallTop })
                    : box(key + ":lintel", x - t / 2, y, 2.1, t, 1, h - 2.1, PALETTE.wall, { top: PALETTE.wallTop }));
            }
            return;
        }
        const faces = [];
        // Windows on the outer back walls, where nothing stands against the wall.
        if (back && h === WALL.full && (axis === "x" ? x : y) % 2 === 0 && !blockedByFurniture(axis, axis === "x" ? x : y)) {
            faces.push(axis === "x"
                ? { corners: quadY(y + t / 2 + 0.001, x + 0.15, x + 0.85, 0.95, 2.15), fill: PALETTE.window, stroke: PALETTE.windowFrame }
                : { corners: quadX(x + t / 2 + 0.001, y + 0.15, y + 0.85, 0.95, 2.15), fill: PALETTE.window, stroke: PALETTE.windowFrame });
        }
        items.push(axis === "x"
            ? box(key, x, y - t / 2, 0, 1, t, h, PALETTE.wall, { top: PALETTE.wallTop, faces })
            : box(key, x - t / 2, y, 0, t, 1, h, PALETTE.wall, { top: PALETTE.wallTop, faces }));
    };

    for (let y = 0; y <= layout.depth; y++) for (let x = 0; x < layout.width; x++) edge("x", x, y);
    for (let x = 0; x <= layout.width; x++) for (let y = 0; y < layout.depth; y++) edge("y", x, y);
}

function doormat(axis, x, y) {
    const corners = axis === "x"
        ? [[x + 0.1, y - 0.7, 0], [x + 0.9, y - 0.7, 0], [x + 0.9, y - 0.05, 0], [x + 0.1, y - 0.05, 0]]
        : [[x - 0.7, y + 0.1, 0], [x - 0.05, y + 0.1, 0], [x - 0.05, y + 0.9, 0], [x - 0.7, y + 0.9, 0]];
    return { key: `mat:${axis}:${x}:${y}`, points: points(corners), fill: "#6b5a4a" };
}

// A desk: a top on two side panels, a monitor at the far edge, a chair where its person will sit.
function buildDesk(desk, items) {
    const { id, x, y, width: w, depth: d, facing } = desk;
    const top = 0.74, slab = 0.05, panel = 0.05;
    items.push(box(`${id}:top`, x, y, top - slab, w, d, slab, PALETTE.oak));
    if (facing === "n" || facing === "s") {
        items.push(box(`${id}:leg-a`, x + 0.04, y + 0.08, 0, panel, d - 0.16, top - slab, PALETTE.steel));
        items.push(box(`${id}:leg-b`, x + w - 0.04 - panel, y + 0.08, 0, panel, d - 0.16, top - slab, PALETTE.steel));
    } else {
        items.push(box(`${id}:leg-a`, x + 0.08, y + 0.04, 0, w - 0.16, panel, top - slab, PALETTE.steel));
        items.push(box(`${id}:leg-b`, x + 0.08, y + d - 0.04 - panel, 0, w - 0.16, panel, top - slab, PALETTE.steel));
    }

    // The monitor stands at the edge away from the person, its screen turned to the person.
    const mw = 0.9, mt = 0.06, mh = 0.48, mz = top + 0.1;
    const cx = x + w / 2, cy = y + d / 2;
    let monitor;
    switch (facing) {
        case "n": monitor = box(`${id}:monitor`, cx - mw / 2, y + 0.15, mz, mw, mt, mh, PALETTE.dark,
            { faces: [{ corners: quadY(y + 0.15 + mt + 0.001, cx - mw / 2 + 0.04, cx + mw / 2 - 0.04, mz + 0.05, mz + mh - 0.04), fill: PALETTE.screen }] }); break;
        case "s": monitor = box(`${id}:monitor`, cx - mw / 2, y + d - 0.15 - mt, mz, mw, mt, mh, PALETTE.dark); break;
        case "w": monitor = box(`${id}:monitor`, x + 0.15, cy - mw / 2, mz, mt, mw, mh, PALETTE.dark,
            { faces: [{ corners: quadX(x + 0.15 + mt + 0.001, cy - mw / 2 + 0.04, cy + mw / 2 - 0.04, mz + 0.05, mz + mh - 0.04), fill: PALETTE.screen }] }); break;
        default: monitor = box(`${id}:monitor`, x + w - 0.15 - mt, cy - mw / 2, mz, mt, mw, mh, PALETTE.dark); break;
    }
    items.push(standUnder(monitor, top, id));
    items.push(monitor);
    items.push(box(`${id}:keyboard`, ...keyboardAt(desk, top), PALETTE.white));
    chair(`${id}:chair`, desk.seatX, desk.seatY, facing, items);
}

function standUnder(monitor, top, id) {
    const cx = (monitor.x0 + monitor.x1) / 2, cy = (monitor.y0 + monitor.y1) / 2;
    return box(`${id}:stand`, cx - 0.07, cy - 0.07, top, 0.14, 0.14, monitor.z0 - top, PALETTE.dark);
}

function keyboardAt(desk, top) {
    const { x, y, width: w, depth: d, facing } = desk;
    const cx = x + w / 2, cy = y + d / 2;
    switch (facing) {
        case "n": return [cx - 0.3, y + d - 0.45, top, 0.6, 0.2, 0.02];
        case "s": return [cx - 0.3, y + 0.25, top, 0.6, 0.2, 0.02];
        case "w": return [x + w - 0.45, cy - 0.3, top, 0.2, 0.6, 0.02];
        default: return [x + 0.25, cy - 0.3, top, 0.2, 0.6, 0.02];
    }
}

// An office chair centered on (cx, cy): a seat on a post, and a back on the side opposite to where it faces.
function chair(key, cx, cy, facing, items, color = PALETTE.fabric) {
    const s = 0.5, seatZ = 0.42;
    items.push(box(`${key}:post`, cx - 0.04, cy - 0.04, 0, 0.08, 0.08, seatZ, PALETTE.steel));
    items.push(box(`${key}:seat`, cx - s / 2, cy - s / 2, seatZ, s, s, 0.08, color));
    const t = 0.08, h = 0.5;
    const back = {
        n: [cx - s / 2, cy + s / 2 - t, seatZ + 0.08, s, t, h],
        s: [cx - s / 2, cy - s / 2, seatZ + 0.08, s, t, h],
        w: [cx + s / 2 - t, cy - s / 2, seatZ + 0.08, t, s, h],
        e: [cx - s / 2, cy - s / 2, seatZ + 0.08, t, s, h],
    }[facing];
    items.push(box(`${key}:back`, ...back, shade(color, -0.1)));
}

function buildFurniture(f, items, flats) {
    const { id, kind, x, y, width: w, depth: d, facing } = f;
    switch (kind) {
        case "rug":
            flats.push({ key: id, points: points([[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0]]), fill: PALETTE.rug[id] ?? "#8a7a9a" });
            flats.push({ key: `${id}:inner`, points: points([[x + 0.2, y + 0.2, 0], [x + w - 0.2, y + 0.2, 0], [x + w - 0.2, y + d - 0.2, 0], [x + 0.2, y + d - 0.2, 0]]), fill: "none", stroke: "rgba(255,255,255,0.35)" });
            return;
        case "plant": {
            const s = Math.min(w, d);
            items.push(box(`${id}:pot`, x + s * 0.2, y + s * 0.2, 0, s * 0.6, s * 0.6, 0.38, PALETTE.pot));
            items.push({ key: `${id}:leaves`, x0: x, y0: y, z0: 0.38, x1: x + s, y1: y + s, z1: 1.2, foliage: { cx: x + s / 2, cy: y + s / 2, size: s } });
            return;
        }
        case "bookshelf": {
            items.push(box(id, x, y, 0, w, d, 1.9, PALETTE.walnut));
            // Rows of books on the front, which faces the room (+Y for a shelf on a back wall, +X for one on a side wall).
            const books = ["#c0504d", "#4c7fb0", "#e0b040", "#5a9a5a", "#8e5a9b"];
            const item = items[items.length - 1];
            for (let row = 0; row < 4; row++) {
                const z = 0.15 + row * 0.44;
                for (let i = 0; i < 6; i++) {
                    const a = x + 0.08 + i * (w - 0.16) / 6, b = a + (w - 0.16) / 6 - 0.03;
                    item.faces.push({ corners: quadY(y + d + 0.001, a, b, z, z + 0.3 - (i % 3) * 0.04), fill: books[(i + row) % books.length] });
                }
            }
            return;
        }
        case "whiteboard":
            items.push(box(id, x, y, 0.9, w, d, 1.2, "#c9ced4", { faces: [{ corners: quadY(y + d + 0.001, x + 0.06, x + w - 0.06, 0.96, 2.04), fill: "#fbfcfd" }] }));
            return;
        case "meeting-table":
            items.push(box(`${id}:base`, x + w / 2 - 0.5, y + d / 2 - 0.3, 0, 1, 0.6, 0.7, PALETTE.dark));
            items.push(box(`${id}:top`, x, y, 0.7, w, d, 0.06, PALETTE.walnut));
            return;
        case "dining-table":
            items.push(box(`${id}:base`, x + w / 2 - 0.15, y + d / 2 - 0.15, 0, 0.3, 0.3, 0.72, PALETTE.steel));
            items.push(box(`${id}:top`, x, y, 0.72, w, d, 0.05, PALETTE.white));
            return;
        case "coffee-table":
            items.push(box(`${id}:base`, x + 0.1, y + 0.1, 0, w - 0.2, d - 0.2, 0.32, PALETTE.dark));
            items.push(box(`${id}:top`, x, y, 0.32, w, d, 0.05, PALETTE.oak));
            return;
        case "chair":
            chair(id, x + w / 2, y + d / 2, facing, items);
            return;
        case "stool":
            items.push(box(`${id}:post`, x + w / 2 - 0.04, y + d / 2 - 0.04, 0, 0.08, 0.08, 0.62, PALETTE.steel));
            items.push(box(`${id}:seat`, x, y, 0.62, w, d, 0.06, "#e0b040"));
            return;
        case "sofa":
            sofa(f, items);
            return;
        case "counter":
            items.push(box(`${id}:base`, x, y, 0, w, d, 0.86, PALETTE.white));
            items.push(box(`${id}:top`, x - 0.02, y - 0.02, 0.86, w + 0.04, d + 0.04, 0.05, "#9aa3ad"));
            return;
        case "coffee-machine":
            items.push(box(id, x, y, 0.91, w, d, 0.42, PALETTE.dark, { faces: [{ corners: quadX(x + w + 0.001, y + 0.12, y + d - 0.12, 1.0, 1.12), fill: "#d94f3d" }] }));
            return;
        case "fridge":
            items.push(box(id, x, y, 0, w, d, 1.85, "#e8eaec", { faces: [{ corners: quadX(x + w + 0.001, y + 0.08, y + 0.14, 0.9, 1.6), fill: PALETTE.steel }] }));
            return;
        case "water-cooler":
            items.push(box(`${id}:base`, x, y, 0, w, d, 0.95, "#dfe3e8"));
            items.push(box(`${id}:bottle`, x + 0.08, y + 0.08, 0.95, w - 0.16, d - 0.16, 0.42, "#8ecae6"));
            return;
        case "printer":
            items.push(box(`${id}:stand`, x, y, 0, w, d, 0.6, PALETTE.steel));
            items.push(box(`${id}:body`, x + 0.05, y + 0.05, 0.6, w - 0.1, d - 0.1, 0.35, "#d9dde2"));
            return;
        case "reception":
            items.push(box(`${id}:front`, x, y + d - 0.15, 0, w, 0.15, 1.05, "#5b6b7b"));
            items.push(box(`${id}:top`, x, y, 0.74, w, d - 0.15, 0.05, PALETTE.oak));
            items.push(box(`${id}:counter`, x - 0.05, y + d - 0.3, 1.05, w + 0.1, 0.35, 0.05, PALETTE.oak));
            items.push(box(`${id}:monitor`, x + w / 2 - 0.4, y + 0.2, 0.84, 0.8, 0.06, 0.42, PALETTE.dark));
            chair(`${id}:chair`, x + w / 2, y - 0.4, "s", items);
            return;
        default:
            items.push(box(id, x, y, 0, w, d, 0.8, "#b0b0b0"));
    }
}

// A sofa whose seat faces `facing`: a base, a back on the far side, and an arm at each end.
function sofa(f, items) {
    const { id, x, y, width: w, depth: d, facing } = f;
    const color = PALETTE.sofa[id] ?? "#c0504d";
    const t = 0.25;
    items.push(box(`${id}:base`, x, y, 0, w, d, 0.42, color));
    const along = facing === "n" || facing === "s";
    const back = {
        n: [x, y + d - t, 0.42, w, t, 0.45],
        s: [x, y, 0.42, w, t, 0.45],
        w: [x + w - t, y, 0.42, t, d, 0.45],
        e: [x, y, 0.42, t, d, 0.45],
    }[facing];
    items.push(box(`${id}:back`, ...back, shade(color, -0.12)));
    if (along) {
        items.push(box(`${id}:arm-a`, x, y, 0.42, t, d, 0.22, shade(color, -0.05)));
        items.push(box(`${id}:arm-b`, x + w - t, y, 0.42, t, d, 0.22, shade(color, -0.05)));
    } else {
        items.push(box(`${id}:arm-a`, x, y, 0.42, w, t, 0.22, shade(color, -0.05)));
        items.push(box(`${id}:arm-b`, x, y + d - t, 0.42, w, t, 0.22, shade(color, -0.05)));
    }
}

function buildLabels(layout) {
    return layout.rooms.map(room => {
        const [sx, sy] = project(room.x + room.width / 2, room.y + room.depth / 2, 0);
        return { key: room.id, x: sx, y: sy, text: room.name };
    });
}

export function sceneBounds(layout) {
    const corners = [[0, 0, WALL.full], [layout.width, 0, WALL.full], [0, layout.depth, WALL.full], [layout.width, layout.depth, 0], [0, layout.depth, 0], [layout.width, 0, 0]];
    const xs = corners.map(c => project(...c)[0]), ys = corners.map(c => project(...c)[1]);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

// ---- Back to front ---------------------------------------------------------------------------------------------------------

// The rectangle a box covers on the screen.
function screenRect(item) {
    const xs = [], ys = [];
    for (const x of [item.x0, item.x1]) for (const y of [item.y0, item.y1]) for (const z of [item.z0, item.z1]) {
        const [sx, sy] = project(x, y, z);
        xs.push(sx); ys.push(sy);
    }
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

const EPS = 1e-6;

// Whether `a` is behind `b`, for two boxes that do not intersect: one is entirely before the other along X, Y or Z.
function isBehind(a, b) {
    if (a.x1 <= b.x0 + EPS) return true;
    if (b.x1 <= a.x0 + EPS) return false;
    if (a.y1 <= b.y0 + EPS) return true;
    if (b.y1 <= a.y0 + EPS) return false;
    if (a.z1 <= b.z0 + EPS) return true;
    if (b.z1 <= a.z0 + EPS) return false;
    // They intersect: the one whose center is farther back.
    return (a.x0 + a.x1 + a.y0 + a.y1) < (b.x0 + b.x1 + b.y0 + b.y1);
}

// A topological sort over the pairs that overlap on the screen: each item after everything behind it.
function sortBackToFront(items) {
    const rects = items.map(screenRect);
    const behind = items.map(() => []);
    for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
            const r = rects[i], s = rects[j];
            if (r.maxX <= s.minX || s.maxX <= r.minX || r.maxY <= s.minY || s.maxY <= r.minY) continue;
            if (isBehind(items[i], items[j])) behind[j].push(i); else behind[i].push(j);
        }
    }
    const state = new Uint8Array(items.length);   // 0 new, 1 visiting, 2 done
    const order = [];
    const visit = (start) => {
        // An explicit stack: a deep chain of walls would overflow the call stack of a recursive visit.
        const stack = [[start, 0]];
        state[start] = 1;
        while (stack.length) {
            const top = stack[stack.length - 1];
            const [node, next] = top;
            if (next < behind[node].length) {
                top[1]++;
                const other = behind[node][next];
                if (state[other] === 0) { state[other] = 1; stack.push([other, 0]); }
                // state 1 is a cycle, which boxes that do not intersect never make: it is skipped.
            } else {
                state[node] = 2;
                order.push(items[node]);
                stack.pop();
            }
        }
    };
    // Start from the items farthest back, so that the order of what does not overlap stays stable.
    const indices = items.map((_, i) => i).sort((i, j) => (items[i].x0 + items[i].y0) - (items[j].x0 + items[j].y0));
    for (const i of indices) if (state[i] === 0) visit(i);
    return order;
}

// The leaves of a plant: a few circles of green, from the back to the front.
export function foliageCircles(item) {
    const { cx, cy, size } = item.foliage;
    const r = size * 0.42;
    const spots = [[-0.12, -0.12, 0.95, 0], [0.14, -0.05, 0.85, 1], [-0.05, 0.14, 0.8, 2], [0.02, 0.02, 1.12, 1]];
    return spots.map(([dx, dy, z, color], i) => {
        const [sx, sy] = project(cx + dx * size, cy + dy * size, z);
        return { key: `${item.key}:${i}`, cx: sx, cy: sy, r: r * TILE_W / 2 * (i === 3 ? 0.75 : 0.62), fill: PALETTE.leaf[color] };
    });
}
