// The geometry of the office: an isometric projection, and the scene built from the layout of the plugin.
//
// World units are tiles of one meter. X grows to the lower right of the screen, Y to the lower left, Z up. The camera looks from
// +X +Y +Z, so of a box it sees the top, the face at +Y (lower left) and the face at +X (lower right). Everything that stands is a box
// with bounds; the boxes are drawn back to front by a topological sort, which is right for boxes that do not intersect, where sorting
// by a single depth value is not (a long table and the chairs around it).
//
// What a box cannot give (planks, a plant, a clock, a screen with content) is painted by a function of art.js or sky.js on a plane
// of the scene (`plane`): a face or a flat with `draw` and `plane`, or an item that is only a `draw` on its `plane` in its box (an
// upright sprite). render.js bakes them with the rest; `draw(c, env)` gets { sky, lamps } (see render.js).
import {
    bookRows, boardInk, carpetTile, ceramicTile, clockFace, coffeeFront, deskItem, deskLamp, deskTop, faucet, floorLamp, flowerVase, framed,
    fruitBowl, hash, keys, magazines, meetingScreen, microwaveFront, plant, poster, rug, screenOff, screenOn, shade, sink, trophy, waterBottle,
    wallShade, woodTile,
} from "./art.js";
import { BEAM_REACH, paintBeam, paintWindow } from "./sky.js";

const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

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

// The transform that paints on a plane of the scene in centimeters from a point of it: a wall facing +Y ("wall-y": u along +X), a
// wall facing +X ("wall-x": u along −Y, so that what is written there reads from left to right), v down both; the floor or a top
// ("top": u along +X, v along +Y; "top-y": u along +Y, v along +X). A "sprite" paints upright in pixels of the scene from the point.
export function plane(kind, x, y, z = 0) {
    const [ox, oy] = project(x, y, z);
    const a = TILE_W / 200, b = TILE_H / 200, v = UNIT_Z / 100;
    switch (kind) {
        case "wall-y": return [a, b, 0, v, ox, oy];
        case "wall-x": return [a, -b, 0, v, ox, oy];
        case "top": return [a, b, -a, b, ox, oy];
        case "top-y": return [-a, b, a, b, ox, oy];
        default: return [1, 0, 0, 1, ox, oy];
    }
}

// An upright sprite standing at (x, y, z) in the box (x0, y0, z0)–(x1, y1, z1), painted by `draw(c, env)`.
const sprite = (key, [x0, y0, z0, x1, y1, z1], [x, y, z], draw) => ({ key, x0, y0, z0, x1, y1, z1, faces: [], draw, plane: plane("sprite", x, y, z) });

// Colors of the scene, the same in both themes, like the inside of a building seen from above: warm cream walls, honey wood, soft
// carpets, and furniture in a few muted colors with bright accents. A box takes one color (its +Y face; the top is lighter and the
// +X face darker, as lit from the upper left) or three: { top, left (+Y), right (+X) }.
export const PALETTE = {
    floor: {
        carpet: { base: "#a5b9c9", rooms: { lead: "#86789f" } },   // the color of a carpet, by the id of its room
        wood: { base: "#dcb48a" },
        tile: { tiles: ["#f4efe7", "#e3dbcf"], grout: "rgba(150,135,115,0.3)", size: 50 },     // small tiles, in centimeters
        stone: { tiles: ["#ece6dc", "#ddd3c4"], grout: "rgba(150,135,115,0.18)", size: 100 },
    },
    slab: ["#3b2f25", "#2c231b"],
    wallpaper: "rgba(160,130,100,0.07)",
    shadow: "rgba(40,28,16,0.16)",
    wall: { top: "#7a6857", left: "#efe3d3", right: "#e8dccb" },
    outside: { top: "#7a6857", left: "#d8cab8", right: "#cdbfae" },
    roomWall: { meeting: "#d9e2ea", lead: "#e4d6c4" },   // the paint of a room, by its id
    lowWall: { top: "#e6dacb", left: "#cdbfae", right: "#b7a894" },
    baseboard: "#b8987a",
    baseboardEdge: "#cfb398",
    glass: { top: "rgba(220,240,250,0.9)", left: "rgba(175,215,238,0.55)", right: "rgba(140,185,215,0.55)" },
    glassBase: "#9aa5b1",
    glassRail: "#7b8794",
    windowFrame: "#fbf8f3",
    windowSill: "#e9e0d2",
    blind: "#e9dcc4",
    blindRail: "#b8987a",
    desk: { top: "#ead5b2", left: "#c9a97f", right: "#b08a60" },
    deskLeg: "#8d6844",
    drawers: "#a47c53",
    handle: "#d4b58c",
    monitor: { top: "#3d405b", left: "#2b2d42", right: "#1f2133" },
    ink: "#2b2d42",
    screenColors: ["#06d6a0", "#118ab2", "#ef476f", "#ffd166", "#8338ec"],   // the color of a desk's screen, by the desk
    note: "#fff3b0",
    keys: "#f1f3f5",
    coffee: "#6f4e37",
    mugs: ["#e07a5f", "#3a86ff", "#e9c46a", "#2a9d8f", "#8338ec", "#ef476f"],
    chair: {
        desk: { seat: "#4a4e69", back: "#3d405b", stem: "#2b2d42" },
        meeting: { seat: "#e3e8ee", back: "#c4cfdb", stem: "#8d99ae" },
        boss: { seat: "#2f2f45", back: "#1f1f2e", stem: "#14141f" },
    },
    walnut: { top: "#946240", left: "#7a4f32", right: "#5c3a24" },
    books: ["#e76f51", "#2a9d8f", "#e9c46a", "#264653", "#f4a261", "#8338ec", "#3a86ff", "#d62828", "#6a994e"],
    meetingTable: { top: "#b07e5d", left: "#9c6b4f", right: "#7d543c" },
    tableLeg: "#5d4037",
    kitchenTable: { top: "#e6ccb2", left: "#b08968", right: "#9a7655" },
    kitchenLeg: "#8a6a4f",
    coffeeTable: { top: "#c08a5b", left: "#8b5e3c", right: "#734c30" },
    coffeeLeg: "#6b4a30",
    stool: { top: "#e9c29b", left: "#b98a5e", right: "#9c7249" },
    counter: { top: "#ece8e1", left: "#7f5f45", right: "#6b4f3a" },
    machine: { top: "#4a4e5a", left: "#33363f", right: "#25272e" },
    appliance: { top: "#f1f3f5", left: "#e9ecef", right: "#c9ced3" },
    fridge: { top: "#e3e8ee", left: "#f4f7fa", right: "#d3dae2" },
    steel: "#9aa5b1",
    cooler: { top: "#ced4da", left: "#e9ecef", right: "#c3c9cf" },
    lights: { red: "#e63946", blue: "#1d4ed8" },
    magnets: ["#e63946", "#3a86ff", "#f4d35e"],
    whiteboard: { frame: "#aab4be", board: "#fdfefe", tray: "#8c96a0", markers: ["#e63946", "#1d4ed8", "#2a9d8f"] },
    reception: { top: "#4a4e69", left: "#3d405b", right: "#2b2d42" },
    sign: "#f4d35e",
    pots: ["#c4683f", "#e9c46a", "#8d99ae"],
    rug: { "lead-rug": ["#2f3e66", "#d4af37"], "lobby-rug": ["#e07a5f", "#f4e3c3"], "kitchen-rug": ["#6a994e", "#f2e8cf"] },   // the rug and its border, by id
    sofa: { "lead-sofa": "#6d597a", "kitchen-sofa": "#e07a5f", "lobby-sofa": "#2f6b72" },
    cushions: ["#e9c46a", "#8ecae6"],
    doormat: "#8d6e63",
};

// The three colors of a box from one color, or the three it was given.
const colorsOf = color => (typeof color === "string" ? { top: shade(color, 0.14), left: color, right: shade(color, -0.2) } : color);

// A box: bounds, its colors (none: only its faces are drawn), and quads drawn on its faces.
function box(key, x0, y0, z0, w, d, h, color, faces = []) {
    return { key, x0, y0, z0, x1: x0 + w, y1: y0 + d, z1: z0 + h, colors: color ? colorsOf(color) : null, faces };
}

// The polygons of a box, as plain data the view draws: [{ points, fill, stroke?, draw?, plane?, clip? }]. Boxes have no outline:
// their faces are told apart by their shading.
export function boxPolygons(item) {
    const { x0, y0, z0, x1, y1, z1, colors } = item;
    const polygons = [];
    const face = f => ({ points: points(f.corners), fill: f.fill ?? "none", stroke: f.stroke, draw: f.draw, plane: f.plane, clip: f.clip });
    if (!colors) return item.faces.map(face);
    if (z1 - z0 > 0.001) {
        polygons.push({ points: points([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]), fill: colors.left });    // +Y face
        polygons.push({ points: points([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]), fill: colors.right });   // +X face
    }
    polygons.push({ points: points([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]), fill: colors.top });         // top
    for (const f of item.faces) polygons.push(face(f));
    return polygons;
}

// A quad on the +Y face (y = constant) or the +X face (x = constant) of a box, such as a window or a screen, and one on a top.
const quadY = (y, xa, xb, za, zb) => [[xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb]];
const quadX = (x, ya, yb, za, zb) => [[x, ya, za], [x, yb, za], [x, yb, zb], [x, ya, zb]];
const quadZ = (z, xa, ya, xb, yb) => [[xa, ya, z], [xb, ya, z], [xb, yb, z], [xa, yb, z]];

// What lies on the floor: a rectangle, and the soft shadow under what stands on it.
const flat = (key, x, y, w, d, fill, stroke) => ({ key, points: points(quadZ(0, x, y, x + w, y + d)), fill, stroke });
const shadow = (key, x, y, w, d) => flat(`${key}:shadow`, x - 0.06, y - 0.02, w + 0.18, d + 0.18, PALETTE.shadow);

function roundShadow(key, cx, cy, r) {
    const corners = Array.from({ length: 12 }, (_, i) => [cx + 0.03 + Math.cos(i * Math.PI / 6) * r, cy + 0.03 + Math.sin(i * Math.PI / 6) * r, 0]);
    return { key: `${key}:shadow`, points: points(corners), fill: PALETTE.shadow };
}

// ---- The scene -------------------------------------------------------------------------------------------------------------

// `staff` is who sits where: [{ name, sessionId, deskId }]. A desk of the staff loses its note and its screen is on.
//
// `fixtures` are what render.js lights or animates: `lights` [{ kind, at: [x, y, z], radius (pixels of the scene), color ("r,g,b"),
// alpha, deskId? }] glow at night; `clocks`, `screens`, `coffee` and `boards` [{ key, box, plane, … }] are where the hands of a
// clock, the code of a screen at work, the cup of a brewing machine and the ink written on a whiteboard are drawn at each frame,
// `fridges` [{ key, inside, door }] where an open fridge shows its inside and its door, and `tvs` [{ key, box, plane, w, h }] the wall
// screens where a presentation shows its slide. `outline` is the polygon of the scene on the screen.
export function buildScene(layout, wallMode = "cutaway", staff = []) {
    const seated = new Map(staff.map(employee => [employee.deskId, employee]));
    const roomAt = roomIndex(layout);
    const openings = new Map(layout.openings.map(o => [`${o.axis}:${o.x}:${o.y}`, o]));
    const floors = buildFloors(layout, roomAt);
    const flats = buildWallShade(layout);
    const items = [], windows = [];
    const fixtures = { lights: roomLights(layout), clocks: [], screens: [], coffee: [], boards: [], fridges: [], tvs: [] };
    buildWalls(layout, roomAt, openings, wallMode, items, flats, windows);
    for (const desk of layout.desks) buildDesk(desk, items, flats, seated.has(desk.id), fixtures);
    const backWalls = wallMode !== "down";
    for (const piece of layout.furniture) buildFurniture(piece, items, flats, fixtures, backWalls);
    flats.push(...windows.map(w => beam(layout, w)));   // last: the light falls on the rugs and the shadows too
    return {
        slab: buildSlab(layout), floors, flats, items: sortBackToFront(items), labels: buildLabels(layout), bounds: sceneBounds(layout),
        outline: sceneOutline(layout, backWalls ? WALL.full : WALL.cut), fixtures,
    };
}

// The soft light of the ceiling of each room, which the night shows.
function roomLights(layout) {
    return layout.rooms.map(room => ({
        kind: "room", at: [room.x + room.width / 2, room.y + room.depth / 2, 2.2], radius: 40 + Math.min(room.width, room.depth) * 22,
        color: "255,225,170", alpha: 0.13,
    }));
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

// The floor of each tile, filled with its color (which closes the seams between tiles) and painted: planks of wood that run on
// across the tiles, the fleck of a carpet, small tiles with their grout; large stone tiles are one tile each.
function buildFloors(layout, roomAt) {
    const tiles = [];
    for (let y = 0; y < layout.depth; y++) {
        for (let x = 0; x < layout.width; x++) {
            const room = roomAt(x, y);
            if (!room) continue;
            const floor = PALETTE.floor[room.floor] ?? PALETTE.floor.stone;
            const key = `f:${x}:${y}`, tile = { key, points: points(quadZ(0, x, y, x + 1, y + 1)), plane: plane("top", x, y) };
            if (room.floor === "wood") {
                const seed = hash(room.id);
                tiles.push({ ...tile, fill: floor.base, draw: c => woodTile(c, floor.base, seed, room.x, x, y) });
            } else if (floor.tiles && floor.size < 100) {
                tiles.push({ ...tile, fill: floor.tiles[0], draw: c => ceramicTile(c, floor.tiles, floor.grout, x, y, floor.size) });
            } else if (floor.tiles) {
                tiles.push({ key, points: tile.points, fill: shade(floor.tiles[(x + y) % 2], ((x * 7 + y * 13) % 5 - 2) * 0.008), stroke: floor.grout });
            } else {
                const base = shade(floor.rooms?.[room.id] ?? floor.base, ((x * 7 + y * 13) % 5 - 2) * 0.006);
                tiles.push({ ...tile, fill: base, draw: c => carpetTile(c, hash(key)) });
            }
        }
    }
    return tiles;
}

// The shade the two back walls cast on the floor along them, darker near the wall.
function buildWallShade(layout) {
    return [
        { key: "shade:x", points: points(quadZ(0, 0, 0, layout.width, 0.9)), draw: c => wallShade(c, layout.width * 100), plane: plane("top", 0, 0) },
        { key: "shade:y", points: points(quadZ(0, 0, 0, 0.9, layout.depth)), draw: c => wallShade(c, layout.depth * 100), plane: plane("top-y", 0, 0) },
    ];
}

// The light a window throws on the floor of its room, kept to the floor in front of it.
function beam(layout, { axis, from, to, room }) {
    const { side, depth } = BEAM_REACH, t = WALL.thickness / 2;
    if (axis === "x") {
        const corners = quadZ(0, Math.max(room.x, from - side), t, Math.min(room.x + room.width, to + side), Math.min(room.y + room.depth, depth));
        return { key: `beam:x:${from}`, points: points(corners), draw: (c, env) => paintBeam(c, env.sky, (to - from) * 100), plane: plane("top", from, t), clip: true };
    }
    const corners = quadZ(0, t, Math.max(room.y, from - side), Math.min(room.x + room.width, depth), Math.min(room.y + room.depth, to + side));
    return { key: `beam:y:${from}`, points: points(corners), draw: (c, env) => paintBeam(c, env.sky, (to - from) * 100, -0.5), plane: plane("top-y", t, from), clip: true };
}

// The scene on the screen: the floor, its thickness and the back walls up to `height`.
function sceneOutline(layout, height) {
    const { width: w, depth: d } = layout, t = WALL.thickness / 2;
    return [[-t, -t, height], [w, -t, height], [w, -t, -0.4], [w, d, -0.4], [-t, d, -0.4], [-t, d, height]].map(p => project(...p));
}

// The thickness of the floor under its two front edges.
function buildSlab(layout) {
    const { width: w, depth: d } = layout, z = -0.4;
    return [
        { key: "slab:y", points: points([[0, d, 0], [w, d, 0], [w, d, z], [0, d, z]]), fill: PALETTE.slab[0] },
        { key: "slab:x", points: points([[w, 0, 0], [w, d, 0], [w, d, z], [w, 0, z]]), fill: PALETTE.slab[1] },
    ];
}

// A wall on every tile edge between two rooms, or between a room and the outside, but where an opening is. The walls of a meeting
// room or an office are glass, the back walls are painted and have a baseboard, and the low walls are plain.
function buildWalls(layout, roomAt, openings, mode, items, flats, windows) {
    const t = WALL.thickness;
    const heightOf = (back, outer) => {
        if (mode === "down") return WALL.cut;
        if (back) return WALL.full;
        if (outer) return WALL.cut;              // the front walls are always cut, so the rooms stay in view
        return mode === "up" ? WALL.full : WALL.low;
    };
    const glassy = room => room?.kind === "meeting" || room?.kind === "office";
    const windowStarts = new Set(backWindows(layout).map(w => `${w.axis}:${w.start}`));

    const edge = (axis, x, y) => {
        const a = axis === "x" ? roomAt(x, y - 1) : roomAt(x - 1, y);
        const b = roomAt(x, y);
        if (a === b) return;
        const opening = openings.get(`${axis}:${x}:${y}`);
        const outer = !a || !b;
        const back = outer && (axis === "x" ? y === 0 : x === 0);
        const glass = !outer && (glassy(a) || glassy(b));
        const h = heightOf(back, outer);
        const key = `w:${axis}:${x}:${y}`;
        // The box of a piece of this wall between two heights.
        const piece = (suffix, za, zb, color, faces = []) => items.push(axis === "x"
            ? box(key + suffix, x, y - t / 2, za, 1, t, zb - za, color, faces)
            : box(key + suffix, x - t / 2, y, za, t, 1, zb - za, color, faces));

        if (opening) {
            if (opening.kind === "entrance") flats.push(doormat(axis, x, y));
            if (opening.kind === "door" && h === WALL.full) piece(":lintel", 2.1, h, glass ? PALETTE.glassRail : paint(b));
            return;
        }
        if (glass) {
            piece(":base", 0, 0.08, PALETTE.glassBase);
            piece("", 0.08, h - 0.05, PALETTE.glass);
            piece(":rail", h - 0.05, h, PALETTE.glassRail);
            return;
        }
        if (h !== WALL.full) {
            piece("", 0, h, outer ? PALETTE.outside : PALETTE.lowWall);
            return;
        }
        // A full wall: its face to the room (+Y or +X, the room b), striped wallpaper with a baseboard and, on the back walls, wide
        // windows of two tiles.
        const face = axis === "x"
            ? (za, zb, from = 0, to = 1) => quadY(y + t / 2 + 0.001, x + from, x + to, za, zb)
            : (za, zb, from = 0, to = 1) => quadX(x + t / 2 + 0.001, y + from, y + to, za, zb);
        const faces = [0.05, 0.3, 0.55, 0.8].map(s => ({ corners: face(0.15, h - 0.1, s, s + 0.12), fill: PALETTE.wallpaper }));
        faces.push({ corners: face(0, 0.1), fill: PALETTE.baseboard }, { corners: face(0.1, 0.125), fill: PALETTE.baseboardEdge });
        const along = axis === "x" ? x : y;
        const windowAt = from => back && windowStarts.has(`${axis}:${from}`);
        // The sky of a window starting at `start`, painted from the top left corner of its glass (the high Y end on a wall facing
        // +X); the sun and the moon cross the back wall along X.
        const length = axis === "x" ? layout.width : layout.depth;
        const skyOf = start => ({
            plane: axis === "x" ? plane("wall-y", start + GLASS.a, y + t / 2 + 0.002, GLASS.top) : plane("wall-x", x + t / 2 + 0.002, start + GLASS.b, GLASS.top),
            at: axis === "x" ? start + GLASS.a : length - start - GLASS.b, length, celestial: axis === "x", seed: hash(`${axis}:${start}`),
        });
        if (windowAt(along)) {
            faces.push(...windowFaces(face, along, 0, skyOf(along)));
            windows.push({ axis, from: along + GLASS.a, to: along + GLASS.b, room: b });
        }
        if (windowAt(along - 1)) faces.push(...windowFaces(face, along - 1, 1, skyOf(along - 1)));
        piece("", 0, h, paint(b), faces);
    };

    for (let y = 0; y <= layout.depth; y++) for (let x = 0; x < layout.width; x++) edge("x", x, y);
    for (let x = 0; x <= layout.width; x++) for (let y = 0; y < layout.depth; y++) edge("y", x, y);
}

/**
 * The windows of the back walls: wide ones of two tiles, from every third tile, where both tiles are of one room and no furniture
 * stands against the wall. [{ axis ("x": the wall Y = 0, "y": the wall X = 0), start (its first tile along the wall), room }]: for the
 * walls, and for the people who look out of them (places.js).
 */
export function backWindows(layout) {
    const roomAt = roomIndex(layout);
    const blocked = (axis, from) => layout.furniture.some(f =>
        axis === "x" ? f.y < 0.3 && f.x < from + 1 && f.x + f.width > from : f.x < 0.3 && f.y < from + 1 && f.y + f.depth > from);
    const list = [];
    for (const axis of ["x", "y"]) {
        const length = axis === "x" ? layout.width : layout.depth;
        for (let start = 1; start + 1 < length; start += 3) {
            const a = axis === "x" ? roomAt(start, 0) : roomAt(0, start), b = axis === "x" ? roomAt(start + 1, 0) : roomAt(0, start + 1);
            if (a && a === b && !blocked(axis, start) && !blocked(axis, start + 1)) list.push({ axis, start, room: a });
        }
    }
    return list;
}

// The colors of a full wall seen from a room: the paint of the room on both faces the camera sees.
function paint(room) {
    const color = room && PALETTE.roomWall[room.id];
    return color ? { top: PALETTE.wall.top, left: color, right: shade(color, -0.05) } : PALETTE.wall;
}

// The glass of a window, in meters along the window and up the wall.
const GLASS = { a: 0.12, b: 1.88, bottom: 0.8, top: 2.3 };

// A wide window over two tiles of a back wall, from `start`: the frame and its sill, the glass with the sky of the hour (sky.js,
// `sky` places it), the mullion between its two panes, and an office roller blind on one pane, down to a height that differs from
// window to window. The wall of each tile draws its half: `half` is 0 or 1, and `face(za, zb, from, to)` is the quad of that tile's
// wall between two heights and two places along it.
function windowFaces(face, start, half, sky) {
    const { bottom, top, a, b } = GLASS;
    const faces = [];
    // A quad given in places along the whole window (0 to 2), cut to this tile.
    const add = (ga, gb, za, zb, fill, paint) => {
        const from = Math.max(ga, half) - half, to = Math.min(gb, half + 1) - half;
        if (to > from + 0.001) faces.push({ corners: face(za, zb, from, to), fill, ...paint });
    };
    add(a - 0.06, b + 0.06, bottom - 0.06, top + 0.06, PALETTE.windowFrame);
    add(a - 0.12, b + 0.12, bottom - 0.12, bottom - 0.05, PALETTE.windowSill);
    const glass = { w: (b - a) * 100, h: (top - bottom) * 100, ...sky };
    add(a, b, bottom, top, "none", { draw: (c, env) => paintWindow(c, env.sky, glass), plane: sky.plane, clip: true });
    add(0.97, 1.03, bottom, top, PALETTE.windowFrame);
    const [pa, pb] = start % 2 ? [a, 0.97] : [1.03, b];
    const drop = top - [0.45, 0.75, 0.3][start % 3];
    add(pa, pb, drop, top, PALETTE.blind);
    add(pa, pb, drop - 0.04, drop, PALETTE.blindRail);
    add(pa - 0.02, pb + 0.02, top - 0.06, top + 0.02, PALETTE.blindRail);
    return faces;
}

function doormat(axis, x, y) {
    const corners = axis === "x"
        ? quadZ(0, x + 0.1, y - 0.7, x + 0.9, y - 0.05)
        : quadZ(0, x - 0.7, y + 0.1, x - 0.05, y + 0.9);
    return { key: `mat:${axis}:${x}:${y}`, points: points(corners), fill: PALETTE.doormat, stroke: "rgba(255,255,255,0.35)" };
}

// A desk: a top on a side panel and a pedestal of drawers, a monitor at the far edge, a keyboard, a mug, what lies on it, and a
// chair where its person will sit. Its monitor glows at night (`fixtures.lights`, kind "desk").
function buildDesk(desk, items, flats, taken, fixtures) {
    const { id, x, y, width: w, depth: d, facing } = desk;
    const top = 0.74, slab = 0.05, panel = 0.05, ped = 0.45;
    flats.push(shadow(id, x, y, w, d));
    if (facing === "n" || facing === "s") {
        items.push(box(`${id}:leg`, x + 0.04, y + 0.08, 0, panel, d - 0.16, top - slab, PALETTE.deskLeg));
        const handles = facing === "n"
            ? [0.15, 0.4].map(z => ({ corners: quadY(y + d - 0.04 + 0.001, x + w - 0.04 - ped * 0.65, x + w - 0.04 - ped * 0.35, top - slab - z - 0.03, top - slab - z), fill: PALETTE.handle }))
            : [];
        items.push(box(`${id}:drawers`, x + w - 0.04 - ped, y + 0.06, 0, ped, d - 0.1, top - slab, PALETTE.drawers, handles));
    } else {
        items.push(box(`${id}:leg`, x + 0.08, y + 0.04, 0, w - 0.16, panel, top - slab, PALETTE.deskLeg));
        const handles = facing === "w"
            ? [0.15, 0.4].map(z => ({ corners: quadX(x + w - 0.04 + 0.001, y + d - 0.04 - ped * 0.65, y + d - 0.04 - ped * 0.35, top - slab - z - 0.03, top - slab - z), fill: PALETTE.handle }))
            : [];
        items.push(box(`${id}:drawers`, x + 0.06, y + d - 0.04 - ped, 0, w - 0.1, ped, top - slab, PALETTE.drawers, handles));
    }

    // The monitor stands at the edge away from the person, its screen turned to the person: off on a free desk, on at rest on a desk
    // of the staff (render.js draws the code of one at work over it). From behind, a light logo.
    const mw = 0.9, mt = 0.06, mh = 0.48, mz = top + 0.1;
    const cx = x + w / 2, cy = y + d / 2;
    const seed = hash(id), color = PALETTE.screenColors[seed % PALETTE.screenColors.length];
    const glass = { w: (mw - 0.08) * 100, h: (mh - 0.09) * 100, seed, color };
    const paintScreen = taken ? c => screenOn(c, glass.w, glass.h, seed, color) : c => screenOff(c, glass.w, glass.h);
    const [toX, toY] = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[facing];
    let monitor;
    if (facing === "n" || facing === "s") {
        const my = facing === "n" ? y + 0.15 : y + d - 0.15 - mt;
        const front = my + mt + 0.001;
        const faces = facing === "n"
            ? [{ corners: quadY(front, cx - mw / 2 + 0.04, cx + mw / 2 - 0.04, mz + 0.05, mz + mh - 0.04), draw: paintScreen, plane: plane("wall-y", cx - mw / 2 + 0.04, front, mz + mh - 0.04) }]
            : [{ corners: quadY(front, cx - 0.05, cx + 0.05, mz + mh / 2 - 0.04, mz + mh / 2 + 0.06), fill: "#5c6080" }];
        monitor = box(`${id}:monitor`, cx - mw / 2, my, mz, mw, mt, mh, PALETTE.monitor, faces);
        if (facing === "n") fixtures.screens.push({ ...glass, deskId: id, box: { x0: cx - mw / 2, x1: cx + mw / 2, y0: front, y1: front + 0.004, z0: mz, z1: mz + mh }, plane: faces[0].plane });
    } else {
        const mx = facing === "w" ? x + 0.15 : x + w - 0.15 - mt;
        const front = mx + mt + 0.001;
        const faces = facing === "w"
            ? [{ corners: quadX(front, cy - mw / 2 + 0.04, cy + mw / 2 - 0.04, mz + 0.05, mz + mh - 0.04), draw: paintScreen, plane: plane("wall-x", front, cy + mw / 2 - 0.04, mz + mh - 0.04) }]
            : [{ corners: quadX(front, cy - 0.05, cy + 0.05, mz + mh / 2 - 0.04, mz + mh / 2 + 0.06), fill: "#5c6080" }];
        monitor = box(`${id}:monitor`, mx, cy - mw / 2, mz, mt, mw, mh, PALETTE.monitor, faces);
        if (facing === "w") fixtures.screens.push({ ...glass, deskId: id, box: { x0: front, x1: front + 0.004, y0: cy - mw / 2, y1: cy + mw / 2, z0: mz, z1: mz + mh }, plane: faces[0].plane });
    }
    fixtures.lights.push({ kind: "desk", deskId: id, at: [(monitor.x0 + monitor.x1) / 2 + toX * 0.35, (monitor.y0 + monitor.y1) / 2 + toY * 0.35, 1.0], radius: 52 });
    items.push(standUnder(monitor, top, id));
    items.push(monitor);
    const [kx, ky, kz, kw, kd, kh] = keyboardAt(desk, top);
    items.push(box(`${id}:keyboard`, kx, ky, kz, kw, kd, kh, PALETTE.keys,
        [{ corners: quadZ(kz + kh + 0.001, kx, ky, kx + kw, ky + kd), draw: c => keys(c, kw * 100, kd * 100), plane: plane("top", kx, ky, kz + kh + 0.001) }]));
    const [mx, my] = mugAt(desk);
    items.push(box(`${id}:mug`, mx, my, top, 0.1, 0.1, 0.12, PALETTE.mugs[seed % PALETTE.mugs.length],
        [{ corners: quadZ(top + 0.121, mx + 0.015, my + 0.015, mx + 0.085, my + 0.085), fill: PALETTE.coffee }]));
    // A desk of the staff has a mouse at the right hand and, in the far corner, a thing of its own or a few sheets; a free desk has
    // the yellow note that says so, on the side of the keyboard away from the mug.
    const deskTopFace = (mouse, papers) => ({
        corners: quadZ(top + 0.001, x, y, x + w, y + d), plane: plane("top", x, y, top + 0.001),
        draw: c => deskTop(c, w * 100, d * 100, mouse && [(mouse[0] - x) * 100, (mouse[1] - y) * 100], papers && [(papers[0] - x) * 100, (papers[1] - y) * 100]),
    });
    if (taken) {
        const mouse = { n: [kx + kw + 0.12, ky + kd / 2], s: [kx - 0.12, ky + kd / 2], w: [kx + kw / 2, ky + kd + 0.12] }[facing] ?? [kx + kw / 2, ky - 0.12];
        const corner = { n: [x + w - 0.3, y + 0.3], s: [x + 0.3, y + d - 0.3], w: [x + 0.3, y + d - 0.3] }[facing] ?? [x + w - 0.3, y + 0.3];
        const kind = hash(`${id}:item`) % 5;
        items.push(box(`${id}:top`, x, y, top - slab, w, d, slab, PALETTE.desk, [deskTopFace(mouse, kind === 4 ? corner : null)]));
        if (kind < 4) {
            const [ix, iy] = corner;
            items.push(sprite(`${id}:item`, [ix - 0.1, iy - 0.1, top, ix + 0.1, iy + 0.1, top + 0.4], [ix, iy, top], c => { c.scale(0.6, 0.6); deskItem(c, kind); }));
        }
    } else {
        items.push(box(`${id}:top`, x, y, top - slab, w, d, slab, PALETTE.desk, [deskTopFace(null, null)]));
        const note = { n: [kx + kw + 0.1, ky, 0.32, 0.22], s: [kx - 0.42, ky, 0.32, 0.22], w: [kx, ky + kd + 0.1, 0.22, 0.32] }[facing] ?? [kx, ky - 0.42, 0.22, 0.32];
        items.push(box(`${id}:note`, note[0], note[1], top, note[2], note[3], 0.004, { top: PALETTE.note, left: PALETTE.note, right: PALETTE.note }));
    }
    // The lead's desk has a banker's lamp, which glows at night.
    if (id === "desk-lead") {
        const [lx, ly] = { n: [x + 0.25, y + 0.25], s: [x + 0.25, y + d - 0.25], w: [x + 0.25, y + 0.25] }[facing] ?? [x + w - 0.25, y + 0.25];
        items.push(sprite(`${id}:lamp`, [lx - 0.15, ly - 0.15, top, lx + 0.15, ly + 0.15, top + 0.65], [lx, ly, top], c => deskLamp(c)));
        fixtures.lights.push({ kind: "lamp", at: [lx, ly, top + 0.5], radius: 70, color: "255,210,140", alpha: 0.3, always: true });
    }
    chair(`${id}:chair`, desk.seatX, desk.seatY, facing, items, flats, id === "desk-lead" ? "boss" : "desk");
}

function standUnder(monitor, top, id) {
    const cx = (monitor.x0 + monitor.x1) / 2, cy = (monitor.y0 + monitor.y1) / 2;
    return box(`${id}:stand`, cx - 0.07, cy - 0.07, top, 0.14, 0.14, monitor.z0 - top, PALETTE.ink);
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

// The mug stands at the person's left hand.
function mugAt(desk) {
    const { x, y, width: w, depth: d, facing } = desk;
    switch (facing) {
        case "n": return [x + 0.25, y + d - 0.4];
        case "s": return [x + w - 0.35, y + 0.3];
        case "w": return [x + w - 0.4, y + 0.25];
        default: return [x + 0.3, y + d - 0.35];
    }
}

// An office chair centered on (cx, cy): a seat on a post, and a back on the side opposite to where it faces.
function chair(key, cx, cy, facing, items, flats, style = "desk") {
    const colors = PALETTE.chair[style];
    const s = 0.5, seatZ = 0.42;
    flats.push(roundShadow(key, cx, cy, 0.3));
    items.push(box(`${key}:feet-x`, cx - 0.26, cy - 0.025, 0, 0.52, 0.05, 0.05, colors.stem));
    items.push(box(`${key}:feet-y`, cx - 0.025, cy - 0.26, 0, 0.05, 0.52, 0.05, colors.stem));
    items.push(box(`${key}:post`, cx - 0.04, cy - 0.04, 0.05, 0.08, 0.08, seatZ - 0.05, colors.stem));
    items.push(box(`${key}:seat`, cx - s / 2, cy - s / 2, seatZ, s, s, 0.08, colors.seat));
    const t = 0.08, h = style === "boss" ? 0.75 : 0.5;
    const back = {
        n: [cx - s / 2, cy + s / 2 - t, seatZ + 0.08, s, t, h],
        s: [cx - s / 2, cy - s / 2, seatZ + 0.08, s, t, h],
        w: [cx + s / 2 - t, cy - s / 2, seatZ + 0.08, t, s, h],
        e: [cx - s / 2, cy - s / 2, seatZ + 0.08, t, s, h],
    }[facing];
    items.push(box(`${key}:back`, ...back, colors.back));
}

// The front of a piece that faces +X ("e") or +Y (any other) between two heights: its quad, the plane that paints it from its top
// left corner, its width in centimeters, and a thin box just before it, where render.js draws what moves on it.
function frontOf(f, za, zb) {
    const { x, y, width: w, depth: d, facing } = f;
    if (facing === "e") {
        const fx = x + w + 0.002;
        return { corners: quadX(fx, y, y + d, za, zb), plane: plane("wall-x", fx, y + d, zb), span: d * 100, before: { x0: fx, x1: fx + 0.004, y0: y, y1: y + d, z0: za, z1: zb } };
    }
    const fy = y + d + 0.002;
    return { corners: quadY(fy, x, x + w, za, zb), plane: plane("wall-y", x, fy, zb), span: w * 100, before: { x0: x, x1: x + w, y0: fy, y1: fy + 0.004, z0: za, z1: zb } };
}

const centerOf = b => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];

// What hangs on a back wall: from what height, and how tall for its width.
const HUNG = { "wall-clock": [1.75, 1], poster: [1.2, 0.8], frame: [1.45, 0.8], tv: [1.1, 0.56] };

// `backWalls` is false when the back walls are cut: nothing hangs on them then.
function buildFurniture(f, items, flats, fixtures, backWalls) {
    const { id, kind, x, y, width: w, depth: d, facing } = f;
    if (!["rug", "plant", "chair", "stool", "whiteboard", "floor-lamp", "pet-bed"].includes(kind) && !HUNG[kind]) flats.push(shadow(id, x, y, w, d));
    switch (kind) {
        case "rug": {
            const [color, border] = PALETTE.rug[id] ?? ["#e07a5f", "#f4e3c3"];
            flats.push(flat(`${id}:under`, x + 0.06, y + 0.08, w, d, "rgba(60,40,20,0.15)"));
            flats.push({ key: id, points: points(quadZ(0, x, y, x + w, y + d)), draw: c => rug(c, w * 100, d * 100, color, border), plane: plane("top", x, y) });
            return;
        }
        case "plant": {
            const s = Math.min(w, d), seed = hash(id), scale = s / 0.6;
            items.push(sprite(id, [x, y, 0, x + s, y + s, 1.55 * scale], [x + s / 2, y + s / 2, 0],
                c => plant(c, seed % 3, scale, PALETTE.pots[(seed >>> 3) % PALETTE.pots.length])));
            return;
        }
        case "floor-lamp": {
            const cx = x + w / 2, cy = y + d / 2;
            items.push(sprite(id, [x, y, 0, x + w, y + d, 1.95], [cx, cy, 0], (c, env) => floorLamp(c, env.lamps)));
            fixtures.lights.push({ kind: "lamp", at: [cx, cy, 1.6], radius: 95, color: "255,200,120", alpha: 0.32 });
            return;
        }
        case "wall-clock": case "poster": case "frame": case "tv": {
            if (!backWalls) return;
            const [za, ratio] = HUNG[kind], span = facing === "e" ? d : w;
            const front = frontOf(f, za, za + span * ratio), fw = front.span, fh = span * ratio * 100;
            const paint = { "wall-clock": c => clockFace(c, fw / 2), poster: c => poster(c, fw, fh, FONT), frame: c => framed(c, fw, fh, hash(id), FONT), tv: c => meetingScreen(c, fw, fh, FONT) }[kind];
            items.push(box(id, x, y, za, w, d, span * ratio, null, [{ corners: front.corners, draw: paint, plane: front.plane }]));
            if (kind === "wall-clock") fixtures.clocks.push({ key: id, box: front.before, plane: front.plane, r: fw / 2 });
            if (kind === "tv") {
                fixtures.lights.push({ kind: "screen", at: centerOf(front.before), radius: 60, color: "110,160,255", alpha: 0.2 });
                fixtures.tvs.push({ key: id, box: front.before, plane: front.plane, w: fw, h: fh });   // where a presentation shows
            }
            return;
        }
        case "bookshelf": {
            // Shelves on the front, which faces the room (+Y for a shelf on a back wall), with rows of books; on top, a trophy and a
            // small plant.
            const h = 1.9, rows = [0, 1, 2, 3].map(row => [(h - 0.5 - row * 0.44) * 100, 38]);
            items.push(box(id, x, y, 0, w, d, h, PALETTE.walnut, [{
                corners: quadY(y + d + 0.001, x, x + w, 0, h), plane: plane("wall-y", x, y + d + 0.001, h),
                draw: c => bookRows(c, w * 100, rows, hash(id), PALETTE.books),
            }]));
            items.push(sprite(`${id}:trophy`, [x + 0.3, y + 0.12, h, x + 0.5, y + 0.32, h + 0.5], [x + 0.4, y + 0.22, h], c => { c.scale(0.8, 0.8); trophy(c); }));
            items.push(sprite(`${id}:plant`, [x + w - 0.55, y + 0.08, h, x + w - 0.25, y + 0.38, h + 0.75], [x + w - 0.4, y + 0.23, h], c => plant(c, 2, 0.5, PALETTE.pots[0])));
            return;
        }
        case "whiteboard": {
            const wb = PALETTE.whiteboard, front = y + d + 0.001;
            items.push(box(id, x, y, 0.9, w, d, 1.2, wb.frame, [
                { corners: quadY(front, x + 0.06, x + w - 0.06, 0.96, 2.04), fill: wb.board, draw: c => boardInk(c, (w - 0.12) * 100, 108, hash(id)), plane: plane("wall-y", x + 0.06, front, 2.04) },
                { corners: quadY(front + 0.001, x + w - 0.6, x + w - 0.4, 0.96, 2.04), fill: "rgba(180,200,220,0.18)" },
                { corners: quadY(front, x + 0.3, x + w - 0.3, 0.88, 0.92), fill: wb.tray },
                ...wb.markers.map((color, i) => ({ corners: quadY(front + 0.001, x + 0.45 + i * 0.18, x + 0.58 + i * 0.18, 0.9, 0.93), fill: color })),
            ]));
            // Where render.js draws what people write on it: the board, in centimeters from its top left corner.
            const area = boardArea(f);
            fixtures.boards.push({
                key: id, ...area, plane: plane("wall-y", area.x0, front + 0.002, 2.04),
                box: { x0: area.x0, x1: area.x0 + area.w / 100, y0: front + 0.002, y1: front + 0.006, z0: 0.96, z1: 2.04 },
            });
            return;
        }
        case "meeting-table": {
            // Sheets, a laptop open toward the far side and a vase of flowers in the middle.
            const z = 0.761;
            items.push(box(`${id}:leg-a`, x + 0.4, y + d / 2 - 0.2, 0, 0.4, 0.4, 0.7, PALETTE.tableLeg));
            items.push(box(`${id}:leg-b`, x + w - 0.8, y + d / 2 - 0.2, 0, 0.4, 0.4, 0.7, PALETTE.tableLeg));
            items.push(box(`${id}:top`, x, y, 0.7, w, d, 0.06, PALETTE.meetingTable, [
                { corners: quadZ(z, x + 0.25, y + 0.2, x + w - 0.25, y + d - 0.2), fill: "rgba(255,255,255,0.1)" },
                { corners: quadZ(z, x, y, x + w, y + d), draw: c => deskTop(c, w * 100, d * 100, null, [70, d * 100 - 45]), plane: plane("top", x, y, z) },
            ]));
            const lx = x + w - 1.1, ly = y + 0.3;
            items.push(box(`${id}:laptop`, lx, ly, 0.76, 0.36, 0.26, 0.02, PALETTE.appliance));
            items.push(box(`${id}:lid`, lx, ly - 0.02, 0.76, 0.36, 0.02, 0.24, { top: "#ced4da", left: "#adb5bd", right: "#8d959c" },
                [{ corners: quadY(ly + 0.001, lx + 0.03, lx + 0.33, 0.79, 0.98), fill: "#26304d" }]));
            items.push(sprite(`${id}:vase`, [x + w / 2 - 0.12, y + d / 2 - 0.12, 0.76, x + w / 2 + 0.12, y + d / 2 + 0.12, 1.3], [x + w / 2, y + d / 2, 0.76], c => flowerVase(c)));
            return;
        }
        case "dining-table":
            items.push(box(`${id}:base`, x + w / 2 - 0.15, y + d / 2 - 0.15, 0, 0.3, 0.3, 0.72, PALETTE.kitchenLeg));
            items.push(box(`${id}:top`, x, y, 0.72, w, d, 0.05, PALETTE.kitchenTable,
                [{ corners: quadZ(0.771, x + 0.15, y + 0.12, x + w * 0.45, y + d * 0.4), fill: "rgba(255,255,255,0.22)" }]));
            items.push(sprite(`${id}:vase`, [x + w / 2 - 0.12, y + d / 2 - 0.12, 0.77, x + w / 2 + 0.12, y + d / 2 + 0.12, 1.3], [x + w / 2, y + d / 2, 0.77], c => flowerVase(c)));
            return;
        case "coffee-table":
            items.push(box(`${id}:leg-a`, x + 0.1, y + 0.1, 0, 0.12, d - 0.2, 0.32, PALETTE.coffeeLeg));
            items.push(box(`${id}:leg-b`, x + w - 0.22, y + 0.1, 0, 0.12, d - 0.2, 0.32, PALETTE.coffeeLeg));
            items.push(box(`${id}:top`, x, y, 0.32, w, d, 0.06, PALETTE.coffeeTable,
                [{ corners: quadZ(0.381, x, y, x + w, y + d), draw: c => magazines(c, w * 100, d * 100), plane: plane("top", x, y, 0.381) }]));
            return;
        case "chair":
            chair(id, x + w / 2, y + d / 2, facing, items, flats, id.startsWith("meeting") ? "meeting" : "desk");
            return;
        case "stool":
            flats.push(roundShadow(id, x + w / 2, y + d / 2, w * 0.55));
            items.push(box(`${id}:post`, x + w / 2 - 0.04, y + d / 2 - 0.04, 0, 0.08, 0.08, 0.62, PALETTE.stool.left));
            items.push(box(`${id}:seat`, x, y, 0.62, w, d, 0.08, PALETTE.stool));
            return;
        case "sofa":
            sofa(f, items);
            return;
        case "counter": {
            // Cabinet doors on the front, which faces the room (+X for a counter on the left wall).
            const doors = [];
            for (let a = y + 0.08; a + 0.8 <= y + d; a += 0.9) {
                doors.push({ corners: quadX(x + w + 0.001, a, a + 0.82, 0.1, 0.76), fill: "none", stroke: "rgba(0,0,0,0.25)" });
                doors.push({ corners: quadX(x + w + 0.002, a + 0.36, a + 0.46, 0.66, 0.69), fill: "#c9b8a6" });
            }
            items.push(box(`${id}:base`, x, y, 0, w, d, 0.86, PALETTE.counter, doors));
            // On a long counter, after the coffee machine of the layout: a sink and its tap, a microwave and a bowl of fruit.
            const top = 0.91, extras = d >= 3.3 && facing === "e";
            items.push(box(`${id}:top`, x - 0.02, y - 0.02, 0.86, w + 0.04, d + 0.04, 0.05, PALETTE.counter.top, extras
                ? [{ corners: quadZ(top + 0.001, x + 0.12, y + 1.0, x + w - 0.1, y + 1.7), draw: c => sink(c, (w - 0.22) * 100, 70), plane: plane("top", x + 0.12, y + 1.0, top + 0.001) }]
                : []));
            if (extras) {
                items.push(sprite(`${id}:tap`, [x + 0.04, y + 1.3, top, x + 0.12, y + 1.4, top + 0.35], [x + 0.08, y + 1.35, top], c => faucet(c)));
                const microwave = frontOf({ x: x + 0.1, y: y + 2.0, width: 0.5, depth: 0.6, facing }, top, top + 0.32);
                items.push(box(`${id}:microwave`, x + 0.1, y + 2.0, top, 0.5, 0.6, 0.32, PALETTE.appliance,
                    [{ corners: microwave.corners, draw: c => microwaveFront(c, microwave.span, 32, FONT), plane: microwave.plane }]));
                items.push(sprite(`${id}:fruit`, [x + w / 2 - 0.15, y + 3.0, top, x + w / 2 + 0.15, y + 3.3, top + 0.3], [x + w / 2, y + 3.15, top], c => fruitBowl(c)));
            }
            return;
        }
        case "coffee-machine": {
            // Its front shows it on; render.js draws the cup and the blinking light while it brews, and its glow at night.
            const z0 = 0.91, h = 0.42, front = frontOf(f, z0, z0 + h);
            items.push(box(id, x, y, z0, w, d, h, PALETTE.machine, [{ corners: front.corners, draw: c => coffeeFront(c, front.span, h * 100, false), plane: front.plane }]));
            fixtures.coffee.push({ key: id, box: front.before, plane: front.plane, w: front.span, h: h * 100 });
            fixtures.lights.push({ kind: "coffee", at: centerOf(front.before), radius: 26 });
            return;
        }
        case "fridge":
            fixtures.lights.push({ kind: "fridge", at: facing === "e" ? [x + w + 0.35, y + d / 2, 1.0] : [x + w / 2, y + d + 0.35, 1.0], radius: 70, color: "220,240,255", alpha: 0.35 });
            items.push(box(id, x, y, 0, w, d, 1.85, PALETTE.fridge, [
                { corners: quadX(x + w + 0.001, y + 0.04, y + d - 0.04, 1.2, 1.22), fill: "#cfd6de" },
                { corners: quadX(x + w + 0.002, y + 0.08, y + 0.13, 1.35, 1.6), fill: PALETTE.steel },
                { corners: quadX(x + w + 0.002, y + 0.08, y + 0.13, 0.5, 1.05), fill: PALETTE.steel },
                ...PALETTE.magnets.map((color, i) => ({ corners: quadX(x + w + 0.002, y + 0.4 + i * 0.15, y + 0.5 + i * 0.15, 1.45 - i * 0.3, 1.55 - i * 0.3), fill: color })),
            ]));
            fixtures.fridges.push(fridgeFixture(f));
            return;
        case "pet-bed": {
            // A round cushion with a rim, where the cat sleeps.
            const cx = x + w / 2, cy = y + d / 2;
            items.push(sprite(id, [x, y, 0, x + w, y + d, 0.15], [cx, cy, 0], c => petBed(c, w)));
            return;
        }
        case "vacuum-dock":
            // The base of the robot vacuum, against a wall, its light toward the room.
            items.push(box(id, x, y, 0, w, d, 0.12, { top: "#565b7a", left: "#3d405b", right: "#2b2d42" },
                [{ corners: quadY(y + d + 0.001, x + w / 2 - 0.03, x + w / 2 + 0.03, 0.06, 0.09), fill: "#06d6a0" }]));
            return;
        case "water-cooler":
            items.push(box(`${id}:base`, x, y, 0, w, d, 0.95, PALETTE.cooler, [
                { corners: quadY(y + d + 0.001, x + 0.1, x + 0.2, 0.75, 0.82), fill: PALETTE.lights.red },
                { corners: quadY(y + d + 0.001, x + w - 0.2, x + w - 0.1, 0.75, 0.82), fill: PALETTE.lights.blue },
            ]));
            items.push(sprite(`${id}:bottle`, [x + 0.08, y + 0.08, 0.95, x + w - 0.08, y + d - 0.08, 1.5], [x + w / 2, y + d / 2, 0.95], c => waterBottle(c, 16, 18)));
            return;
        case "printer":
            items.push(box(`${id}:stand`, x, y, 0, w, d, 0.6, PALETTE.steel));
            items.push(box(`${id}:body`, x + 0.05, y + 0.05, 0.6, w - 0.1, d - 0.1, 0.35, PALETTE.appliance,
                [{ corners: quadZ(0.951, x + 0.2, y + 0.15, x + w - 0.2, y + d - 0.3), fill: "#f8f9fa" }]));
            return;
        case "reception":
            items.push(box(`${id}:front`, x, y + d - 0.15, 0, w, 0.15, 1.05, PALETTE.reception,
                [{ corners: quadY(y + d + 0.001, x + w / 2 - 0.5, x + w / 2 + 0.5, 0.55, 0.75), fill: PALETTE.sign }]));
            items.push(box(`${id}:top`, x, y, 0.74, w, d - 0.15, 0.05, PALETTE.desk));
            items.push(box(`${id}:counter`, x - 0.05, y + d - 0.3, 1.05, w + 0.1, 0.35, 0.05, PALETTE.desk));
            items.push(box(`${id}:monitor`, x + w / 2 - 0.4, y + 0.2, 0.84, 0.8, 0.06, 0.42, PALETTE.monitor));
            fixtures.lights.push({ kind: "screen", at: [x + w / 2, y + 0.6, 1.0], radius: 45, color: "190,210,255", alpha: 0.18 });
            chair(`${id}:chair`, x + w / 2, y - 0.4, "s", items, flats);
            return;
        default:
            items.push(box(id, x, y, 0, w, d, 0.8, "#b0b0b0"));
    }
}

/** The surface of a whiteboard people write on: where it starts along X (meters), and its size in centimeters. */
export const boardArea = f => ({ x0: f.x + 0.06, w: (f.width - 0.12) * 100, h: 108 });

// An open fridge (render.js, while `light.fridge`): its lit inside on its front, and its door swung open on the side of the wall,
// so that it does not hide the inside. Only for a fridge facing +X; one facing +Y shows its inside alone.
function fridgeFixture(f) {
    const { id, x, y, width: w, depth: d, facing } = f;
    const front = frontOf(f, 0.08, 1.78);
    const inside = { box: front.before, plane: front.plane, w: front.span, h: 170 };
    const door = facing === "e"
        ? { box: { x0: x + w, x1: x + w + d * 0.9, y0: y, y1: y + 0.03, z0: 0.05, z1: 1.8 }, plane: plane("wall-y", x + w, y + 0.03, 1.8), w: d * 90, h: 175 }
        : null;
    return { key: id, inside, door };
}

// The bed of the cat, `w` meters wide, as a sprite: a rim and a cushion, seen from above at the angle of the scene.
function petBed(c, w) {
    const rx = w * 26, ry = rx * 0.5;
    c.fillStyle = "rgba(40,30,20,0.2)";
    c.beginPath(); c.ellipse(2, 1, rx + 2, ry + 1, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#8d5a3b";
    c.beginPath(); c.ellipse(0, -2, rx, ry, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#a9714d";
    c.beginPath(); c.ellipse(0, -5, rx, ry, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#e9c46a";
    c.beginPath(); c.ellipse(0, -4, rx * 0.72, ry * 0.66, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "rgba(255,255,255,0.25)";
    c.beginPath(); c.ellipse(-rx * 0.2, -5.5, rx * 0.3, ry * 0.25, 0, 0, Math.PI * 2); c.fill();
}

// A sofa whose seat faces `facing`: a base, a back on the far side, an arm at each end, and two cushions against the back.
function sofa(f, items) {
    const { id, x, y, width: w, depth: d, facing } = f;
    const color = PALETTE.sofa[id] ?? "#2f6b72";
    const seat = { top: shade(color, 0.25), left: color, right: shade(color, -0.15) };
    const dark = { top: shade(color, 0.12), left: shade(color, -0.15), right: shade(color, -0.3) };
    const t = 0.25, c = 0.42;
    // The seams between the seat cushions, in thirds between the arms.
    const along = facing === "n" || facing === "s";
    const seams = [1, 2].map(k => {
        if (along) {
            const sx = x + t + k * (w - 2 * t) / 3, [ya, yb] = facing === "n" ? [y, y + d - t] : [y + t, y + d];
            return { corners: quadZ(c + 0.001, sx - 0.008, ya + 0.04, sx + 0.008, yb - 0.04), fill: "rgba(0,0,0,0.14)" };
        }
        const sy = y + t + k * (d - 2 * t) / 3, [xa, xb] = facing === "w" ? [x, x + w - t] : [x + t, x + w];
        return { corners: quadZ(c + 0.001, xa + 0.04, sy - 0.008, xb - 0.04, sy + 0.008), fill: "rgba(0,0,0,0.14)" };
    });
    items.push(box(`${id}:base`, x, y, 0, w, d, c, seat, seams));
    const back = {
        n: [x, y + d - t, c, w, t, 0.45],
        s: [x, y, c, w, t, 0.45],
        w: [x + w - t, y, c, t, d, 0.45],
        e: [x, y, c, t, d, 0.45],
    }[facing];
    items.push(box(`${id}:back`, ...back, dark));
    if (along) {
        items.push(box(`${id}:arm-a`, x, y, c, t, d, 0.22, dark));
        items.push(box(`${id}:arm-b`, x + w - t, y, c, t, d, 0.22, dark));
    } else {
        items.push(box(`${id}:arm-a`, x, y, c, w, t, 0.22, dark));
        items.push(box(`${id}:arm-b`, x, y + d - t, c, w, t, 0.22, dark));
    }
    // The cushions lean on the back, near each arm.
    const [ca, cb] = PALETTE.cushions, size = 0.4, thick = 0.12;
    const cushion = {
        n: i => [i ? x + w - t - size - 0.05 : x + t + 0.05, y + d - t - thick, c, size, thick, 0.32],
        s: i => [i ? x + w - t - size - 0.05 : x + t + 0.05, y + t, c, size, thick, 0.32],
        w: i => [x + w - t - thick, i ? y + d - t - size - 0.05 : y + t + 0.05, c, thick, size, 0.32],
        e: i => [x + t, i ? y + d - t - size - 0.05 : y + t + 0.05, c, thick, size, 0.32],
    }[facing];
    items.push(box(`${id}:cushion-a`, ...cushion(0), ca));
    items.push(box(`${id}:cushion-b`, ...cushion(1), cb));
}

function buildLabels(layout) {
    return layout.rooms.map(room => {
        const [sx, sy] = project(room.x + room.width / 2, room.y + room.depth / 2, 0);
        return { key: room.id, x: sx, y: sy, text: room.name };
    });
}

// The desk under a point of the floor: its top, or its chair.
export function deskAtPoint(layout, x, y) {
    return layout.desks.find(desk => {
        const x0 = Math.min(desk.x, desk.seatX - 0.3), x1 = Math.max(desk.x + desk.width, desk.seatX + 0.3);
        const y0 = Math.min(desk.y, desk.seatY - 0.3), y1 = Math.max(desk.y + desk.depth, desk.seatY + 0.3);
        return x >= x0 && x < x1 && y >= y0 && y < y1;
    }) ?? null;
}

export function sceneBounds(layout) {
    const corners = [[0, 0, WALL.full], [layout.width, 0, WALL.full], [0, layout.depth, WALL.full], [layout.width, layout.depth, -0.4], [0, layout.depth, -0.4], [layout.width, 0, -0.4]];
    const xs = corners.map(c => project(...c)[0]), ys = corners.map(c => project(...c)[1]);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

// ---- Back to front ---------------------------------------------------------------------------------------------------------

// The rectangle a box covers on the screen.
export function screenRect(item) {
    const xs = [], ys = [];
    for (const x of [item.x0, item.x1]) for (const y of [item.y0, item.y1]) for (const z of [item.z0, item.z1]) {
        const [sx, sy] = project(x, y, z);
        xs.push(sx); ys.push(sy);
    }
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

const EPS = 1e-6;

// Whether `a` is behind `b`, for two boxes that do not intersect: one is entirely before the other along X, Y or Z. Right for boxes
// that cover each other on the screen (see `overlapOnScreen`); for others, either answer is.
export function isBehind(a, b) {
    if (a.x1 <= b.x0 + EPS) return true;
    if (b.x1 <= a.x0 + EPS) return false;
    if (a.y1 <= b.y0 + EPS) return true;
    if (b.y1 <= a.y0 + EPS) return false;
    if (a.z1 <= b.z0 + EPS) return true;
    if (b.z1 <= a.z0 + EPS) return false;
    // They intersect: the one whose center is farther back.
    return (a.x0 + a.x1 + a.y0 + a.y1) < (b.x0 + b.x1 + b.y0 + b.y1);
}

// Whether two boxes cover each other on the screen. A box is drawn as a hexagon whose sides follow X, Y and Z: two hexagons meet when
// they meet across each of the three, measured by x − y, y − kz and x − kz (k = UNIT_Z / TILE_H).
const SLOPE = UNIT_Z / TILE_H;
const apart = (a0, a1, b0, b1) => a1 <= b0 + 0.002 || b1 <= a0 + 0.002;
export function overlapOnScreen(a, b) {
    return !apart(a.x0 - a.y1, a.x1 - a.y0, b.x0 - b.y1, b.x1 - b.y0)
        && !apart(a.y0 - SLOPE * a.z1, a.y1 - SLOPE * a.z0, b.y0 - SLOPE * b.z1, b.y1 - SLOPE * b.z0)
        && !apart(a.x0 - SLOPE * a.z1, a.x1 - SLOPE * a.z0, b.x0 - SLOPE * b.z1, b.x1 - SLOPE * b.z0);
}

// A topological sort over the pairs that cover each other on the screen: each item after everything behind it. Pairs that only
// share a bounding rectangle are left out: either order is right for them alone, and a wrong pick could close a cycle with a third.
function sortBackToFront(items) {
    const behind = items.map(() => []);
    for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
            if (!overlapOnScreen(items[i], items[j])) continue;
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
