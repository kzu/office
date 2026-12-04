// The places of the office that people use, found from the furniture of the layout (plugin.cs) as it stands: where to stand to
// make a coffee or to look out of a window, the seats of the sofas, where the cat sleeps. Each has a `key`, which the one who uses
// it reserves (activities.js), and `spot` { x, y, dir }: where to stand and which way to look. Positions are meters of the world.
import { TILE_H, TILE_W, backWindows, boardArea } from "./iso.js";

const VECTORS = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
export const FACING = { n: "up", s: "down", w: "left", e: "right" };
const SEATED_HIP = 0.3;   // see sim.js
const SOFA_SEAT = 0.42;   // the top of the seat of a sofa (iso.js)
const ARM = 0.25;         // the arms and the back of a sofa

// The angles on the screen of the axes of the world, for someone lying along one (people.js).
export const AXIS_ANGLE = { x: Math.atan2(TILE_H / 2, TILE_W / 2), y: Math.atan2(TILE_H / 2, -TILE_W / 2) };

// The world direction of a step: the larger of its two axes, else the one it had.
export const dirOf = (dx, dy, prev) =>
    Math.abs(dx) > Math.abs(dy) * 1.1 ? (dx > 0 ? "right" : "left") : Math.abs(dy) > Math.abs(dx) * 1.1 ? (dy > 0 ? "down" : "up") : prev;

export function findPlaces(layout, walk) {
    const roomOf = (x, y) => layout.rooms.find(r => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.depth) ?? null;
    // In front of a piece: on its facing side when it has one that counts, else on the side toward the middle of its room.
    const front = (f, gap, useFacing) => {
        const cx = f.x + f.width / 2, cy = f.y + f.depth / 2;
        let [vx, vy] = useFacing ? VECTORS[f.facing] ?? [0, 1] : [0, 1];
        if (!useFacing) {
            const room = roomOf(cx, cy);
            const rx = room ? room.x + room.width / 2 - cx : 0, ry = room ? room.y + room.depth / 2 - cy : 1;
            [vx, vy] = Math.abs(rx) > Math.abs(ry) ? [Math.sign(rx), 0] : [0, Math.sign(ry) || 1];
        }
        const p = walk.freePoint({ x: cx + vx * (f.width / 2 + gap), y: cy + vy * (f.depth / 2 + gap) });
        return { x: p.x, y: p.y, dir: dirOf(-vx, -vy, "down") };
    };
    const place = (f, spot, top) => ({ key: f.id, piece: f, spot, at: [f.x + f.width / 2, f.y + f.depth / 2, top], room: roomOf(spot.x, spot.y)?.id ?? null });

    const places = { coffee: [], water: [], fridges: [], shelves: [], boards: [], printers: [], plants: [], lamps: [], clocks: [], sofas: [], windows: [], stands: [], bed: null, dock: null };
    for (const f of layout.furniture) {
        switch (f.kind) {
            case "coffee-machine": {
                // The steam comes out of its spout, on its front.
                const p = place(f, front(f, 0.55, true), 1.15);
                if (f.facing === "e") p.at = [f.x + f.width, f.y + f.depth / 2, 1.15];
                places.coffee.push(p);
                break;
            }
            case "water-cooler": places.water.push(place(f, front(f, 0.4, false), 1.4)); break;
            case "fridge": places.fridges.push(place(f, front(f, 0.45, true), 1.9)); break;
            case "bookshelf": places.shelves.push(place(f, front(f, 0.45, false), 1.6)); break;
            case "printer": places.printers.push(place(f, front(f, 0.4, true), 1.0)); break;
            case "whiteboard": places.boards.push({ ...place(f, front(f, 0.7, false), 1.5), ...boardArea(f) }); break;
            case "plant": places.plants.push(place(f, front(f, 0.35, false), Math.min(f.width, f.depth) / 0.6 * 0.9)); break;
            case "floor-lamp": places.lamps.push(place(f, front(f, 0.5, false), 1.95)); break;
            case "wall-clock": places.clocks.push(place(f, front(f, 1.0, true), 2.0)); break;
            case "pet-bed": places.bed = { key: f.id, x: f.x + f.width / 2, y: f.y + f.depth / 2 }; break;
            case "vacuum-dock": {
                const [vx, vy] = VECTORS[f.facing] ?? [0, 1];
                places.dock = { key: f.id, x: f.x + f.width / 2 + vx * (f.width / 2 + 0.25), y: f.y + f.depth / 2 + vy * (f.depth / 2 + 0.25), angle: Math.atan2(vy, vx) };
                break;
            }
            case "sofa": places.sofas.push(sofaPlaces(f)); break;
        }
    }

    // The windows of the back walls: stand in front of the middle of each, looking out.
    for (const w of backWindows(layout)) {
        const p = walk.freePoint(w.axis === "x" ? { x: w.start + 1, y: 0.75 } : { x: 0.75, y: w.start + 1 });
        if (Math.hypot(p.x - (w.axis === "x" ? w.start + 1 : 0.75), p.y - (w.axis === "x" ? 0.75 : w.start + 1)) > 0.5) continue;   // furniture in the way
        places.windows.push({ key: `window:${w.axis}:${w.start}`, spot: { x: p.x, y: p.y, dir: w.axis === "x" ? "up" : "left" }, room: w.room.id });
    }

    // Open floor where two people can stand side by side, along X: to talk, to drink a coffee or eat an apple.
    for (const room of layout.rooms) {
        for (const fx of [0.25, 0.5, 0.75]) {
            for (const fy of [0.25, 0.5, 0.75]) {
                const x = room.x + room.width * fx, y = room.y + room.depth * fy;
                if ([[0, 0], [-0.45, 0], [0.45, 0], [0, -0.3], [0, 0.3]].every(([dx, dy]) => walk.isFree(x + dx, y + dy))) places.stands.push({ x, y, room: room.id });
            }
        }
    }
    return places;
}

// The two seats of a sofa, in the middle of its seat, looking where it faces; and lying along it, the head at one arm.
function sofaPlaces(f) {
    const [vx, vy] = VECTORS[f.facing] ?? [0, 1];
    const along = f.facing === "n" || f.facing === "s";
    const lineX = vx < 0 ? f.x + (f.width - ARM) / 2 : f.x + ARM + (f.width - ARM) / 2;
    const lineY = vy < 0 ? f.y + (f.depth - ARM) / 2 : f.y + ARM + (f.depth - ARM) / 2;
    const seats = [0.3, 0.7].map((k, i) => ({
        key: `${f.id}:${i}`,
        spot: { x: along ? f.x + f.width * k : lineX, y: along ? lineY : f.y + f.depth * k, dir: FACING[f.facing] ?? "down", pose: "sit", lift: SOFA_SEAT - SEATED_HIP + 0.05 },
    }));
    const lie = { x: along ? f.x + f.width / 2 : lineX, y: along ? lineY : f.y + f.depth / 2, dir: "right", pose: "lie", lift: SOFA_SEAT, axis: along ? "x" : "y" };
    return { key: f.id, piece: f, seats, lie, at: [f.x + f.width / 2, f.y + f.depth / 2, 0.9] };
}
