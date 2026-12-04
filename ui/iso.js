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

// Colors of the scene, the same in both themes, like the inside of a building seen from above: warm cream walls, honey wood, soft
// carpets, and furniture in a few muted colors with bright accents. A box takes one color (its +Y face; the top is lighter and the
// +X face darker, as lit from the upper left) or three: { top, left (+Y), right (+X) }.
export const PALETTE = {
    floor: {
        carpet: { base: "#a5b9c9", rooms: { lead: "#86789f" } },   // the color of a carpet, by the id of its room
        wood: { base: "#dcb48a" },
        tile: { tiles: ["#f4efe7", "#e3dbcf"], grout: "rgba(150,135,115,0.25)" },
        stone: { tiles: ["#ece6dc", "#ddd3c4"], grout: "rgba(150,135,115,0.18)" },
    },
    slab: ["#3b2f25", "#2c231b"],
    wallShade: "rgba(60,40,20,0.06)",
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
    sky: ["#6fb1e4", "#a9d6f5"],   // from the top of a window down
    cloud: "#ffffff",
    city: ["#9cb4cc", "#8aa3bd"],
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
    screen: "#26304d",
    screenGlow: ["#06d6a0", "#118ab2", "#ef476f", "#ffd166", "#8338ec"],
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
    shelfBack: "#4a2e1c",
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
    water: { top: "rgba(150,205,245,0.8)", left: "rgba(120,190,240,0.75)", right: "rgba(95,165,220,0.75)" },
    lights: { on: "#06d6a0", red: "#e63946", blue: "#1d4ed8" },
    magnets: ["#e63946", "#3a86ff", "#f4d35e"],
    whiteboard: { frame: "#aab4be", board: "#fdfefe", tray: "#8c96a0", markers: ["#e63946", "#1d4ed8", "#2a9d8f"] },
    reception: { top: "#4a4e69", left: "#3d405b", right: "#2b2d42" },
    sign: "#f4d35e",
    leaf: ["#2d6a4f", "#40916c", "#52b788"],
    leafLight: "#74c69d",
    pots: ["#c4683f", "#e9c46a", "#8d99ae"],
    soil: "#5b3a29",
    rug: { "lead-rug": ["#2f3e66", "#d4af37"], "lobby-rug": ["#e07a5f", "#f4e3c3"] },   // the rug and its border, by id
    sofa: { "lead-sofa": "#6d597a", "kitchen-sofa": "#e07a5f", "lobby-sofa": "#2f6b72" },
    cushions: ["#e9c46a", "#8ecae6"],
    doormat: "#8d6e63",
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

// The three colors of a box from one color, or the three it was given.
const colorsOf = color => (typeof color === "string" ? { top: shade(color, 0.14), left: color, right: shade(color, -0.2) } : color);

// A stable number for a string, and a stable sequence of numbers in [0, 1) from a seed, so that the look of the office does not
// change from one drawing to the next.
function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
}

function seeded(seed) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// A box: bounds, its colors, and quads drawn on its faces.
function box(key, x0, y0, z0, w, d, h, color, faces = []) {
    return { key, x0, y0, z0, x1: x0 + w, y1: y0 + d, z1: z0 + h, colors: colorsOf(color), faces };
}

// The polygons of a box, as plain data the view draws: [{ points, fill, stroke? }]. Boxes have no outline: their faces are told
// apart by their shading.
export function boxPolygons(item) {
    const { x0, y0, z0, x1, y1, z1, colors } = item;
    const polygons = [];
    if (z1 - z0 > 0.001) {
        polygons.push({ points: points([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]), fill: colors.left });    // +Y face
        polygons.push({ points: points([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]), fill: colors.right });   // +X face
    }
    polygons.push({ points: points([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]), fill: colors.top });         // top
    for (const face of item.faces) polygons.push({ points: points(face.corners), fill: face.fill, stroke: face.stroke });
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

// `staff` is who sits where: [{ name, sessionId, deskId }]. A desk of the staff loses its note and gets a name tag.
export function buildScene(layout, wallMode = "cutaway", staff = []) {
    const seated = new Map(staff.map(employee => [employee.deskId, employee]));
    const roomAt = roomIndex(layout);
    const openings = new Map(layout.openings.map(o => [`${o.axis}:${o.x}:${o.y}`, o]));
    const floors = buildFloors(layout, roomAt);
    const flats = buildWallShade(layout);
    const items = [];
    buildWalls(layout, roomAt, openings, wallMode, items, flats);
    for (const desk of layout.desks) buildDesk(desk, items, flats, seated.has(desk.id));
    for (const piece of layout.furniture) buildFurniture(piece, items, flats);
    return { slab: buildSlab(layout), floors, flats, items: sortBackToFront(items), labels: buildLabels(layout), tags: buildTags(layout, seated), bounds: sceneBounds(layout) };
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

// The floor of each tile: planks of wood that differ a little in color, a carpet, or square tiles with their grout.
function buildFloors(layout, roomAt) {
    const tiles = [];
    for (let y = 0; y < layout.depth; y++) {
        for (let x = 0; x < layout.width; x++) {
            const room = roomAt(x, y);
            if (!room) continue;
            const floor = PALETTE.floor[room.floor] ?? PALETTE.floor.stone;
            const key = `f:${x}:${y}`;
            if (room.floor === "wood") {
                const random = seeded(hash(key));
                for (let i = 0; i < 4; i++) {
                    const ya = y + i / 4, yb = ya + 1 / 4;
                    tiles.push({ key: `${key}:${i}`, points: points(quadZ(0, x, ya, x + 1, yb)), fill: shade(floor.base, (random() - 0.5) * 0.12), stroke: "rgba(90,60,30,0.18)" });
                }
            } else if (floor.tiles) {
                tiles.push({ key, points: points(quadZ(0, x, y, x + 1, y + 1)), fill: floor.tiles[(x + y) % 2], stroke: floor.grout });
            } else {
                const base = floor.rooms?.[room.id] ?? floor.base;
                tiles.push({ key, points: points(quadZ(0, x, y, x + 1, y + 1)), fill: shade(base, ((x * 7 + y * 13) % 5 - 2) * 0.006) });
            }
        }
    }
    return tiles;
}

// The shade the two back walls cast on the floor along them: a few strips, darker near the wall.
function buildWallShade(layout) {
    const shades = [];
    for (let i = 1; i <= 4; i++) {
        const s = i * 0.15;
        shades.push(flat(`shade:x:${i}`, 0, 0, layout.width, s, PALETTE.wallShade));
        shades.push(flat(`shade:y:${i}`, 0, s, s, layout.depth - s, PALETTE.wallShade));
    }
    return shades;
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
function buildWalls(layout, roomAt, openings, mode, items, flats) {
    const t = WALL.thickness;
    const heightOf = (back, outer) => {
        if (mode === "down") return WALL.cut;
        if (back) return WALL.full;
        if (outer) return WALL.cut;              // the front walls are always cut, so the rooms stay in view
        return mode === "up" ? WALL.full : WALL.low;
    };
    const glassy = room => room?.kind === "meeting" || room?.kind === "office";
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
        const windowAt = from => back && from % 3 === 1 && !blockedByFurniture(axis, from) && !blockedByFurniture(axis, from + 1)
            && (axis === "x" ? roomAt(from + 1, 0) : roomAt(0, from + 1)) === b;
        if (windowAt(along)) faces.push(...windowFaces(face, along, 0));
        if (windowAt(along - 1)) faces.push(...windowFaces(face, along - 1, 1));
        piece("", 0, h, paint(b), faces);
    };

    for (let y = 0; y <= layout.depth; y++) for (let x = 0; x < layout.width; x++) edge("x", x, y);
    for (let x = 0; x <= layout.width; x++) for (let y = 0; y < layout.depth; y++) edge("y", x, y);
}

// The colors of a full wall seen from a room: the paint of the room on both faces the camera sees.
function paint(room) {
    const color = room && PALETTE.roomWall[room.id];
    return color ? { top: PALETTE.wall.top, left: color, right: shade(color, -0.05) } : PALETTE.wall;
}

// A wide window over two tiles of a back wall, from `start`: the frame and its sill, the sky with a cloud or two and the city below
// it, the mullion between its two panes, and an office roller blind on one pane, down to a height that differs from window to
// window. The wall of each tile draws its half: `half` is 0 or 1, and `face(za, zb, from, to)` is the quad of that tile's wall
// between two heights and two places along it.
function windowFaces(face, start, half) {
    const bottom = 0.8, top = 2.3, a = 0.12, b = 1.88;
    const random = seeded(start * 7919 + 17);
    const faces = [];
    // A quad given in places along the whole window (0 to 2), cut to this tile.
    const add = (ga, gb, za, zb, fill) => {
        const from = Math.max(ga, half) - half, to = Math.min(gb, half + 1) - half;
        if (to > from + 0.001) faces.push({ corners: face(za, zb, from, to), fill });
    };
    add(a - 0.06, b + 0.06, bottom - 0.06, top + 0.06, PALETTE.windowFrame);
    add(a - 0.12, b + 0.12, bottom - 0.12, bottom - 0.05, PALETTE.windowSill);
    add(a, b, (bottom + top) / 2, top, PALETTE.sky[0]);
    add(a, b, bottom, (bottom + top) / 2, PALETTE.sky[1]);
    for (let i = 0; i < 2; i++) {
        const c = a + 0.15 + random() * 1.2, w = 0.25 + random() * 0.2, z = 1.75 + random() * 0.35;
        add(c, c + w, z, z + 0.07, PALETTE.cloud);
        add(c + w * 0.25, c + w * 0.7, z + 0.06, z + 0.12, PALETTE.cloud);
    }
    for (let g = a; g < b;) {
        const w = Math.min(0.12 + random() * 0.18, b - g), h = 0.15 + random() * 0.45;
        add(g, g + w, bottom, bottom + h, PALETTE.city[Math.floor(random() * 2)]);
        g += w;
    }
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

// A desk: a top on a side panel and a pedestal of drawers, a monitor at the far edge, a keyboard, a mug, and a chair where its
// person will sit.
function buildDesk(desk, items, flats, taken) {
    const { id, x, y, width: w, depth: d, facing } = desk;
    const top = 0.74, slab = 0.05, panel = 0.05, ped = 0.45;
    flats.push(shadow(id, x, y, w, d));
    items.push(box(`${id}:top`, x, y, top - slab, w, d, slab, PALETTE.desk));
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

    // The monitor stands at the edge away from the person, its screen turned to the person.
    const mw = 0.9, mt = 0.06, mh = 0.48, mz = top + 0.1;
    const cx = x + w / 2, cy = y + d / 2;
    let monitor;
    switch (facing) {
        case "n": monitor = box(`${id}:monitor`, cx - mw / 2, y + 0.15, mz, mw, mt, mh, PALETTE.monitor,
            screen(id, (a, b, za, zb) => quadY(y + 0.15 + mt + 0.001, cx - mw / 2 + a, cx - mw / 2 + b, mz + za, mz + zb), mw, mh)); break;
        case "s": monitor = box(`${id}:monitor`, cx - mw / 2, y + d - 0.15 - mt, mz, mw, mt, mh, PALETTE.monitor); break;
        case "w": monitor = box(`${id}:monitor`, x + 0.15, cy - mw / 2, mz, mt, mw, mh, PALETTE.monitor,
            screen(id, (a, b, za, zb) => quadX(x + 0.15 + mt + 0.001, cy - mw / 2 + a, cy - mw / 2 + b, mz + za, mz + zb), mw, mh)); break;
        default: monitor = box(`${id}:monitor`, x + w - 0.15 - mt, cy - mw / 2, mz, mt, mw, mh, PALETTE.monitor); break;
    }
    items.push(standUnder(monitor, top, id));
    items.push(monitor);
    items.push(box(`${id}:keyboard`, ...keyboardAt(desk, top), PALETTE.keys));
    const [mx, my] = mugAt(desk);
    items.push(box(`${id}:mug`, mx, my, top, 0.1, 0.1, 0.12, PALETTE.mugs[hash(id) % PALETTE.mugs.length],
        [{ corners: quadZ(top + 0.121, mx + 0.015, my + 0.015, mx + 0.085, my + 0.085), fill: PALETTE.coffee }]));
    // A free desk has the yellow note that says so, on the side of the keyboard away from the mug.
    if (!taken) {
        const [kx, ky, , kw, kd] = keyboardAt(desk, top);
        const note = { n: [kx + kw + 0.1, ky, 0.32, 0.22], s: [kx - 0.42, ky, 0.32, 0.22], w: [kx, ky + kd + 0.1, 0.22, 0.32] }[facing] ?? [kx, ky - 0.42, 0.22, 0.32];
        items.push(box(`${id}:note`, note[0], note[1], top, note[2], note[3], 0.004, { top: PALETTE.note, left: PALETTE.note, right: PALETTE.note }));
    }
    chair(`${id}:chair`, desk.seatX, desk.seatY, facing, items, flats, id === "desk-lead" ? "boss" : "desk");
}

// A screen that is on: dark, with the bars of a chart in colors of their own and a glare across it. `quad(a, b, za, zb)` is the
// quad between two places along the monitor and two heights above its bottom.
function screen(id, quad, mw, mh) {
    const random = seeded(hash(id));
    const faces = [{ corners: quad(0.04, mw - 0.04, 0.05, mh - 0.04), fill: PALETTE.screen }];
    for (let i = 0; i < 5; i++) {
        const a = 0.12 + i * 0.13;
        faces.push({ corners: quad(a, a + 0.08, 0.1, 0.1 + 0.06 + random() * 0.22), fill: PALETTE.screenGlow[i] });
    }
    faces.push({ corners: [...quad(0.1, 0.22, mh - 0.06, mh - 0.06).slice(0, 2), ...quad(0.3, 0.42, 0.06, 0.06).slice(0, 2).reverse()], fill: "rgba(255,255,255,0.08)" });
    return faces;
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

function buildFurniture(f, items, flats) {
    const { id, kind, x, y, width: w, depth: d, facing } = f;
    if (kind !== "rug" && kind !== "plant" && kind !== "chair" && kind !== "stool" && kind !== "whiteboard") flats.push(shadow(id, x, y, w, d));
    switch (kind) {
        case "rug": {
            const [color, border] = PALETTE.rug[id] ?? ["#e07a5f", "#f4e3c3"];
            flats.push(flat(`${id}:under`, x + 0.06, y + 0.08, w, d, "rgba(60,40,20,0.15)"));
            flats.push(flat(id, x, y, w, d, color));
            flats.push(flat(`${id}:border`, x + 0.18, y + 0.18, w - 0.36, d - 0.36, "none", border));
            return;
        }
        case "plant": {
            const s = Math.min(w, d);
            const pot = PALETTE.pots[hash(id) % PALETTE.pots.length];
            flats.push(roundShadow(id, x + s / 2, y + s / 2, s * 0.4));
            items.push(box(`${id}:pot`, x + s * 0.2, y + s * 0.2, 0, s * 0.6, s * 0.6, 0.38, pot,
                [{ corners: quadZ(0.381, x + s * 0.26, y + s * 0.26, x + s * 0.74, y + s * 0.74), fill: PALETTE.soil }]));
            items.push({ key: `${id}:leaves`, x0: x, y0: y, z0: 0.38, x1: x + s, y1: y + s, z1: 1.2, foliage: { cx: x + s / 2, cy: y + s / 2, size: s } });
            return;
        }
        case "bookshelf": {
            // Shelves on the front, which faces the room (+Y for a shelf on a back wall), with rows of books of many widths.
            const h = 1.9, faces = [], random = seeded(hash(id));
            for (let row = 0; row < 4; row++) {
                const za = 0.12 + row * 0.44, zb = za + 0.38;
                faces.push({ corners: quadY(y + d + 0.001, x + 0.06, x + w - 0.06, za, zb), fill: PALETTE.shelfBack });
                for (let a = x + 0.08; ;) {
                    const bw = 0.05 + Math.floor(random() * 4) * 0.015, bh = 0.22 + random() * 0.12;
                    if (a + bw > x + w - 0.08) break;
                    faces.push({ corners: quadY(y + d + 0.002, a, a + bw, za, za + bh), fill: PALETTE.books[Math.floor(random() * PALETTE.books.length)] });
                    a += bw + 0.008;
                }
            }
            items.push(box(id, x, y, 0, w, d, h, PALETTE.walnut, faces));
            return;
        }
        case "whiteboard": {
            const wb = PALETTE.whiteboard, front = y + d + 0.001;
            items.push(box(id, x, y, 0.9, w, d, 1.2, wb.frame, [
                { corners: quadY(front, x + 0.06, x + w - 0.06, 0.96, 2.04), fill: wb.board },
                { corners: quadY(front + 0.001, x + w - 0.6, x + w - 0.4, 0.96, 2.04), fill: "rgba(180,200,220,0.18)" },
                { corners: quadY(front, x + 0.3, x + w - 0.3, 0.88, 0.92), fill: wb.tray },
                ...wb.markers.map((color, i) => ({ corners: quadY(front + 0.001, x + 0.45 + i * 0.18, x + 0.58 + i * 0.18, 0.9, 0.93), fill: color })),
            ]));
            return;
        }
        case "meeting-table":
            items.push(box(`${id}:leg-a`, x + 0.4, y + d / 2 - 0.2, 0, 0.4, 0.4, 0.7, PALETTE.tableLeg));
            items.push(box(`${id}:leg-b`, x + w - 0.8, y + d / 2 - 0.2, 0, 0.4, 0.4, 0.7, PALETTE.tableLeg));
            items.push(box(`${id}:top`, x, y, 0.7, w, d, 0.06, PALETTE.meetingTable,
                [{ corners: quadZ(0.761, x + 0.25, y + 0.2, x + w - 0.25, y + d - 0.2), fill: "rgba(255,255,255,0.1)" }]));
            return;
        case "dining-table":
            items.push(box(`${id}:base`, x + w / 2 - 0.15, y + d / 2 - 0.15, 0, 0.3, 0.3, 0.72, PALETTE.kitchenLeg));
            items.push(box(`${id}:top`, x, y, 0.72, w, d, 0.05, PALETTE.kitchenTable));
            return;
        case "coffee-table":
            items.push(box(`${id}:leg-a`, x + 0.1, y + 0.1, 0, 0.12, d - 0.2, 0.32, PALETTE.coffeeLeg));
            items.push(box(`${id}:leg-b`, x + w - 0.22, y + 0.1, 0, 0.12, d - 0.2, 0.32, PALETTE.coffeeLeg));
            items.push(box(`${id}:top`, x, y, 0.32, w, d, 0.06, PALETTE.coffeeTable));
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
            items.push(box(`${id}:top`, x - 0.02, y - 0.02, 0.86, w + 0.04, d + 0.04, 0.05, PALETTE.counter.top));
            return;
        }
        case "coffee-machine":
            items.push(box(id, x, y, 0.91, w, d, 0.42, PALETTE.machine, [
                { corners: quadX(x + w + 0.001, y + 0.1, y + d - 0.1, 0.98, 1.2), fill: "#1e2028" },
                { corners: quadX(x + w + 0.002, y + d - 0.12, y + d - 0.06, 1.26, 1.29), fill: PALETTE.lights.on },
            ]));
            return;
        case "fridge":
            items.push(box(id, x, y, 0, w, d, 1.85, PALETTE.fridge, [
                { corners: quadX(x + w + 0.001, y + 0.04, y + d - 0.04, 1.2, 1.22), fill: "#cfd6de" },
                { corners: quadX(x + w + 0.002, y + 0.08, y + 0.13, 1.35, 1.6), fill: PALETTE.steel },
                { corners: quadX(x + w + 0.002, y + 0.08, y + 0.13, 0.5, 1.05), fill: PALETTE.steel },
                ...PALETTE.magnets.map((color, i) => ({ corners: quadX(x + w + 0.002, y + 0.4 + i * 0.15, y + 0.5 + i * 0.15, 1.45 - i * 0.3, 1.55 - i * 0.3), fill: color })),
            ]));
            return;
        case "water-cooler":
            items.push(box(`${id}:base`, x, y, 0, w, d, 0.95, PALETTE.cooler, [
                { corners: quadY(y + d + 0.001, x + 0.1, x + 0.2, 0.75, 0.82), fill: PALETTE.lights.red },
                { corners: quadY(y + d + 0.001, x + w - 0.2, x + w - 0.1, 0.75, 0.82), fill: PALETTE.lights.blue },
            ]));
            items.push(box(`${id}:bottle`, x + 0.08, y + 0.08, 0.95, w - 0.16, d - 0.16, 0.42, PALETTE.water));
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
            chair(`${id}:chair`, x + w / 2, y - 0.4, "s", items, flats);
            return;
        default:
            items.push(box(id, x, y, 0, w, d, 0.8, "#b0b0b0"));
    }
}

// A sofa whose seat faces `facing`: a base, a back on the far side, an arm at each end, and two cushions against the back.
function sofa(f, items) {
    const { id, x, y, width: w, depth: d, facing } = f;
    const color = PALETTE.sofa[id] ?? "#2f6b72";
    const seat = { top: shade(color, 0.25), left: color, right: shade(color, -0.15) };
    const dark = { top: shade(color, 0.12), left: shade(color, -0.15), right: shade(color, -0.3) };
    const t = 0.25, c = 0.42;
    items.push(box(`${id}:base`, x, y, 0, w, d, c, seat));
    const back = {
        n: [x, y + d - t, c, w, t, 0.45],
        s: [x, y, c, w, t, 0.45],
        w: [x + w - t, y, c, t, d, 0.45],
        e: [x, y, c, t, d, 0.45],
    }[facing];
    items.push(box(`${id}:back`, ...back, dark));
    const along = facing === "n" || facing === "s";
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

// The name tag of each employee, above the chair of their desk.
function buildTags(layout, seated) {
    return layout.desks.filter(desk => seated.has(desk.id)).map(desk => {
        const employee = seated.get(desk.id);
        const [sx, sy] = project(desk.seatX, desk.seatY, 1.45);
        return { key: `tag:${desk.id}`, x: sx, y: sy, text: employee.name, sessionId: employee.sessionId };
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

// The leaves of a plant: a bush of leaves in three greens, from the back to the front, and a lighter one on top.
export function foliageCircles(item) {
    const { cx, cy, size } = item.foliage;
    const r = size * TILE_W / 2 * 0.42;
    const spots = [[-0.14, -0.1, 0.85, 0, 0.62], [0.12, -0.12, 0.9, 1, 0.6], [-0.16, 0.1, 0.78, 1, 0.58], [0.14, 0.08, 0.8, 2, 0.6], [0, 0, 1.05, 2, 0.72], [0.02, -0.02, 1.25, 3, 0.42]];
    return spots.map(([dx, dy, z, color, k], i) => {
        const [sx, sy] = project(cx + dx * size, cy + dy * size, z);
        return { key: `${item.key}:${i}`, cx: sx, cy: sy, r: r * k, fill: color === 3 ? PALETTE.leafLight : PALETTE.leaf[color] };
    });
}
