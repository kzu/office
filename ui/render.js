// The drawing of the office on a canvas.
//
// What does not move (the ground and the boxes of the scene) is baked into an image, made again only when the scene changes or the
// zoom settles. Each frame draws that image, then, for each group of actors (people, and later anything that moves) whose
// rectangles touch, redraws the ground, the boxes and the actors of that rectangle alone, back to front, clipped to it: an actor
// goes behind desks, walls and chairs as if the whole scene were drawn again, for the price of a few dozen shapes. Then, at the
// same size on the screen at every zoom, the names of the rooms and what the actors show above them (name tags).
//
// The slide of a presentation on the wall screen is such an actor too: painted once per slide into a small image, copied each frame.
//
// An actor is { box, rect, bounds?, depth, draw(c), overlay?(c, toScreen, font), replaces? }: `box` is the box it takes in the scene
// (to sort it among the boxes), `rect` its rectangle on the screen at a zoom of 1 (to sort it and to hit it), `bounds` what its
// drawing may cover if larger than `rect` (the clip), `depth` its order among actors behind the same box (x + y), `draw` draws it in
// the coordinates of the scene and `overlay` draws in CSS pixels. An actor that `replaces` the key of an item draws in its place for
// a while (a plant that shakes): the item is left out of the rectangles drawn again, which cover it. Anything else on it (`person`,
// `cat`) comes back with the rectangles drawn.
//
// Shapes have no outline: a thin stroke of their own color closes the seams between opaque shapes, and a stroke of another color is
// a line drawn on purpose (the grout of tiles). A shape or an item may also paint itself (`draw` on its `plane`, see iso.js): that is
// baked as well, with `env` { sky, lamps }; the bake is made again when they change (the sky every two minutes at most).
//
// The time of day lies over all that at each frame, at the price of three fills: a warm tint at sunrise and sunset, a dark blue veil
// at night, and the glows of what gives light (lamps, monitors in use, the coffee machine, the ceilings), drawn once in a small image
// of their own, made again only when one of them changes, and added to the frame.
import { boxPolygons, isBehind, project, screenRect } from "./iso.js";
import { HEIGHT, drawBadge, drawCharacter } from "./people.js";
import { clockHands, coffeeCup, screenCode, slideScreen } from "./art.js";
import { AXIS_ANGLE } from "./places.js";

const BASE_SCALE = 1.2;     // the people of trabajo, at the size of this office
const SEATED_HIP = 0.3;     // see sim.js
const PAD = 40;             // the margin of the baked image around the scene, in screen pixels at a zoom of 1
const BAKE_BUDGET = 16e6;   // device pixels of the baked image at most (64 MB): past it, only the view and a margin are baked
const BAKE_MARGIN = 0.2;    // that margin, in parts of the size of the view on each side
const SETTLE = 150;         // ms without a change of zoom before baking again at the new one
const BLURRY = 0.6;         // an image this much smaller than the zoom is baked again at once (at most every REBAKE ms)
const REBAKE = 250;

const pathOf = points => new Path2D(`M${points.replace(/ /g, " L")}Z`);

// The rectangle of a list of points "x,y x,y …", widened by `pad`.
function boundsOf(points, pad) {
    const r = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    for (const pair of points.split(" ")) {
        const [x, y] = pair.split(",").map(Number);
        if (x < r.minX) r.minX = x;
        if (x > r.maxX) r.maxX = x;
        if (y < r.minY) r.minY = y;
        if (y > r.maxY) r.maxY = y;
    }
    return grow(r, pad);
}

const grow = (r, pad) => ({ minX: r.minX - pad, maxX: r.maxX + pad, minY: r.minY - pad, maxY: r.maxY + pad });
const union = (r, s) => ({ minX: Math.min(r.minX, s.minX), maxX: Math.max(r.maxX, s.maxX), minY: Math.min(r.minY, s.minY), maxY: Math.max(r.maxY, s.maxY) });
const overlap = (r, s) => r.minX < s.maxX && s.minX < r.maxX && r.minY < s.maxY && s.minY < r.maxY;
const contains = (r, s) => s.minX >= r.minX && s.maxX <= r.maxX && s.minY >= r.minY && s.maxY <= r.maxY;
const area = r => Math.max(0, r.maxX - r.minX) * Math.max(0, r.maxY - r.minY);

export function prepare(scene) {
    // `extent` is what a shape may paint, its stroke included: to find what a rectangle of the screen must draw again.
    const shape = (p, width) => ({
        path: pathOf(p.points), fill: p.fill ?? "none", stroke: p.stroke ?? null, width, extent: boundsOf(p.points, 1),
        draw: p.draw ?? null, plane: p.plane ?? null, clip: !!p.clip,
    });
    const items = scene.items.map(item => {
        const shapes = boxPolygons(item).map(p => shape(p, 1.2));
        const rect = screenRect(item);
        let extent = grow(rect, 1);
        for (const s of shapes) extent = union(extent, s.extent);
        return { item, rect, extent, shapes };
    });
    const { bounds } = scene;
    return {
        bounds,
        world: { minX: bounds.minX - PAD, maxX: bounds.maxX + PAD, minY: bounds.minY - PAD, maxY: bounds.maxY + PAD },
        labels: scene.labels,
        ground: [
            ...scene.slab.map(p => shape(p, 0.5)),
            ...scene.floors.map(p => shape(p, 0.6)),
            ...scene.flats.map(p => shape(p, 1.2)),
        ],
        items,
        byKey: new Map(items.map(entry => [entry.item.key, entry])),
        fixtures: scene.fixtures,
        outline: scene.outline,
        env: null, envKey: null,   // what the bake was painted with (see drawFrame)
        glow: null,                // the image of the glows, and what it was made for
        bake: null,
        moved: { k: 0, ox: 0, oy: 0, at: 0 },   // the last view and when it changed: to bake again once it settles
    };
}

// A painting on a plane (see iso.js), in the coordinates of that plane.
function paint(c, s, env) {
    c.save();
    if (s.clip) c.clip(s.path);
    c.transform(...s.plane);
    s.draw(c, env);
    c.restore();
}

function fillShape(c, s, env) {
    if (s.fill !== "none") {
        c.fillStyle = s.fill;
        c.fill(s.path);
    }
    const stroke = s.stroke ?? (s.fill.startsWith("#") ? s.fill : null);
    if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = s.stroke ? s.width : 0.5;
        c.stroke(s.path);
    }
    if (s.draw) paint(c, s, env);
}

// An item: its shapes (those that touch `inside` when given) and what it paints itself.
function drawItem(c, entry, env, inside) {
    for (const s of entry.shapes) if (!inside || overlap(s.extent, inside)) fillShape(c, s, env);
    if (entry.item.draw) paint(c, entry.item, env);
}

// ---- The baked image ---------------------------------------------------------------------------------------------------------

// What to bake for a zoom `k` (device pixels per unit of the scene) and the part of the scene in view: the whole scene if it fits the
// budget, else the view and a margin, at the zoom or less.
function bakePlan(prepared, k, visible) {
    const { world } = prepared;
    if (area(world) * k * k <= BAKE_BUDGET) return { region: world, whole: true, k };
    const mx = (visible.maxX - visible.minX) * BAKE_MARGIN, my = (visible.maxY - visible.minY) * BAKE_MARGIN;
    const v = { minX: visible.minX - mx, maxX: visible.maxX + mx, minY: visible.minY - my, maxY: visible.maxY + my };
    const region = { minX: Math.max(v.minX, world.minX), maxX: Math.min(v.maxX, world.maxX), minY: Math.max(v.minY, world.minY), maxY: Math.min(v.maxY, world.maxY) };
    return { region, whole: false, k: Math.min(k, Math.sqrt(BAKE_BUDGET / Math.max(1, area(region)))) };
}

// The image of the ground and the boxes, made again when it does not cover the view, when it is much too blurry, or once the zoom
// settled on another value; while the zoom changes, the image there is is drawn scaled.
function bakeFor(prepared, k, visible, ox, oy, now) {
    const plan = bakePlan(prepared, k, visible);
    if (area(plan.region) === 0) return prepared.bake;   // the view is off the scene
    const bake = prepared.bake;
    if (bake && (bake.whole || contains(bake.region, clipTo(visible, prepared.world)))) {
        // Sharp: at the zoom, and on whole pixels unless the budget made it smaller than the zoom anyway.
        if (bake.k === plan.k && (plan.k !== k || onPixels(bake, k, ox, oy))) return bake;
        const moved = prepared.moved;
        if (moved.k !== k || moved.ox !== ox || moved.oy !== oy) prepared.moved = { k, ox, oy, at: now };
        const blurry = bake.k < plan.k * BLURRY && now - bake.at > REBAKE;
        if (!blurry && now - prepared.moved.at < SETTLE) return bake;
    }
    return (prepared.bake = makeBake(prepared, plan, ox, oy, now, bake?.canvas));
}

const onPixels = (bake, k, ox, oy) => isWhole(ox + bake.region.minX * k - bake.phaseX) && isWhole(oy + bake.region.minY * k - bake.phaseY);
const isWhole = v => Math.abs(v - Math.round(v)) < 0.01;
const clipTo = (r, s) => ({ minX: Math.max(r.minX, s.minX), maxX: Math.min(r.maxX, s.maxX), minY: Math.max(r.minY, s.minY), maxY: Math.min(r.maxY, s.maxY) });

// The image is laid on the pixels of the screen as the view is now (`phase`, the fraction of a pixel of its corner), so that drawn
// at the same zoom after a pan of whole pixels it is copied pixel for pixel, and the rectangles drawn again over it match it.
function makeBake(prepared, plan, ox, oy, now, canvas = document.createElement("canvas")) {
    const { region, k } = plan;
    const cx = ox + region.minX * k, cy = oy + region.minY * k;
    const phaseX = cx - Math.floor(cx), phaseY = cy - Math.floor(cy);
    canvas.width = Math.max(1, Math.ceil((region.maxX - region.minX) * k + phaseX));
    canvas.height = Math.max(1, Math.ceil((region.maxY - region.minY) * k + phaseY));
    const c = canvas.getContext("2d");
    c.setTransform(k, 0, 0, k, phaseX - region.minX * k, phaseY - region.minY * k);
    c.lineJoin = "round";
    const inside = grow(region, 2 / k), env = prepared.env;
    for (const s of prepared.ground) if (overlap(s.extent, inside)) fillShape(c, s, env);
    for (const entry of prepared.items) if (overlap(entry.extent, inside)) drawItem(c, entry, env);
    return { canvas, k, region, whole: plan.whole, phaseX, phaseY, at: now };
}

function drawBake(c, bake, k, ox, oy) {
    const s = k / bake.k;
    let x = ox + bake.region.minX * k - bake.phaseX * s, y = oy + bake.region.minY * k - bake.phaseY * s;
    if (s === 1 && isWhole(x) && isWhole(y)) c.drawImage(bake.canvas, Math.round(x), Math.round(y));   // a copy, pixel for pixel
    else c.drawImage(bake.canvas, x, y, bake.canvas.width * s, bake.canvas.height * s);
}

// ---- The actors --------------------------------------------------------------------------------------------------------------

// The box a person takes in the scene, to sort it among the furniture: thin, from its seat (or the floor) up; lying, long along its
// axis and low.
function figureBox(person, state) {
    if (state.pose === "lie" && !state.moving) {
        const [hx, hy] = person.lieAxis === "y" ? [0.15, 0.8] : [0.8, 0.15];
        return { x0: person.x - hx, x1: person.x + hx, y0: person.y - hy, y1: person.y + hy, z0: person.lift, z1: person.lift + 0.4 };
    }
    const z0 = person.lift > 0 ? person.lift + SEATED_HIP - 0.05 : 0;
    return { x0: person.x - 0.15, x1: person.x + 0.15, y0: person.y - 0.15, y1: person.y + 0.15, z0, z1: z0 + 1.5 };
}

/** The actor of a person of sim.js (`{ person, state }`, from `sim.figures`); `person.scale` draws it smaller (the sub-agents). */
export function personActor({ person, state }) {
    const [x, y] = project(person.x, person.y, person.lift);
    const lying = state.pose === "lie" && !state.moving;
    const scale = BASE_SCALE * (person.scale ?? 1);
    const rect = lying
        ? { minX: x - 34 * scale, maxX: x + 34 * scale, minY: y - 30 * scale, maxY: y + 14 * scale }
        : { minX: x - 14 * scale, maxX: x + 14 * scale, minY: y - (HEIGHT + 6) * scale, maxY: y + 6 * scale };
    return {
        person,
        box: figureBox(person, state),
        rect,
        // Arms up, a hop of a cheer and a dance reach past the rectangle that sorts and hits; lying, the figure is long.
        bounds: lying
            ? { minX: x - 48 * scale, maxX: x + 48 * scale, minY: y - 40 * scale, maxY: y + 26 * scale }
            : { minX: x - 28 * scale, maxX: x + 28 * scale, minY: y - (HEIGHT + 26) * scale, maxY: y + 10 * scale },
        depth: person.x + person.y,
        draw: c => {
            c.translate(x, y);
            c.scale(scale, scale);
            drawCharacter(c, 0, 0, person.look, lying ? { ...state, lie: AXIS_ANGLE[person.lieAxis ?? "x"] } : state);
        },
        overlay: person.boss || !person.name ? null : (c, toScreen, font) => {
            const [sx, sy] = toScreen(x, rect.minY);
            if (person.sub) subTag(c, person, sx, sy - 4, font);
            else nameTag(c, person, sx, sy - 6, font);
        },
    };
}

// What moves on the furniture (scene.fixtures of iso.js), as actors painted on their plane just before what they are on: the hands
// of the clocks, the code on the screen of each desk at work, the cup and the blinking light of a coffee machine that brews, the
// inside and the door of an open fridge, what was written on a whiteboard, a plant that shakes its leaves, and the slide of a
// presentation on the wall screen. `light` is that of drawFrame; `marks` is what the people left (sim.js): { ink: Map of board key →
// { strokes: [{ color, points }] }, wiggles: Map of plant key → until when it shakes, slide: what the wall screen shows (present.js
// `wall`) or null }.
export function fixtureActors(prepared, light, now, marks, font = "system-ui, sans-serif") {
    const { clocks, screens, coffee, boards, fridges, tvs } = prepared.fixtures, t = now / 1000, date = new Date();
    const actor = (fixture, draw) => ({
        box: fixture.box, rect: screenRect(fixture.box), depth: fixture.box.x0 + fixture.box.y0,
        draw: c => { c.transform(...fixture.plane); draw(c); },
    });
    const actors = clocks.map(clock => actor(clock, c => clockHands(c, clock.r, date)));
    for (const s of screens) {
        if (light.desks.get(s.deskId) !== "work") continue;
        actors.push(actor(s, c => {
            c.beginPath();
            c.rect(0, 0, s.w, s.h);
            c.clip();
            screenCode(c, s.w, s.h, s.seed, s.color, t);
        }));
    }
    if (light.coffee) for (const machine of coffee) actors.push(actor(machine, c => coffeeCup(c, machine.w, machine.h, t)));
    if (light.fridge) {
        for (const fridge of fridges) {
            actors.push(actor(fridge.inside, c => fridgeInside(c, fridge.inside.w, fridge.inside.h)));
            if (fridge.door) actors.push(actor(fridge.door, c => fridgeDoor(c, fridge.door.w, fridge.door.h)));
        }
    }
    for (const board of boards) {
        const strokes = marks?.ink.get(board.key)?.strokes;
        if (strokes?.length) actors.push(actor(board, c => ink(c, strokes)));
    }
    const wall = marks?.slide;
    if (wall) {
        for (const tv of tvs) {
            const image = slideImage(wall, tv.w, tv.h, font);
            actors.push(actor(tv, c => c.drawImage(image, 0, 0, tv.w, tv.h)));
        }
    }
    for (const [key, until] of marks?.wiggles ?? []) {
        const entry = prepared.byKey.get(key), left = (until - now) / 700;
        if (!entry || left <= 0) continue;
        const item = entry.item;
        actors.push({
            box: item, rect: screenRect(item), bounds: grow(entry.extent, 4), depth: item.x0 + item.y0, replaces: key,
            draw: c => {
                c.transform(...item.plane);
                c.transform(1, 0, Math.sin(t * 28) * 0.14 * left, 1, 0, 0);   // the leaves sway from the pot
                item.draw(c, prepared.env);
            },
        });
    }
    return actors;
}

// The slide of the wall screen, painted once for each slide in an image of its own that each frame only copies onto the screen's
// plane: SLIDE_PIXELS pixels to the centimeter keep it sharp at the zoom of a presentation.
const SLIDE_PIXELS = 5;
const slideCache = { key: null, canvas: null };

function slideImage(wall, w, h, font) {
    const key = `${wall.key}|${w}|${h}`;
    if (slideCache.key === key) return slideCache.canvas;
    const canvas = slideCache.canvas ?? document.createElement("canvas");
    canvas.width = Math.ceil(w * SLIDE_PIXELS);
    canvas.height = Math.ceil(h * SLIDE_PIXELS);
    const c = canvas.getContext("2d");
    c.setTransform(SLIDE_PIXELS, 0, 0, SLIDE_PIXELS, 0, 0);
    c.clearRect(0, 0, w, h);
    slideScreen(c, w, h, wall, font);
    Object.assign(slideCache, { key, canvas });
    return canvas;
}

// What people wrote on a whiteboard: strokes of a marker, in centimeters of the board.
function ink(c, strokes) {
    c.lineWidth = 2.6;
    c.lineCap = "round";
    c.lineJoin = "round";
    for (const { color, points } of strokes) {
        if (points.length < 4) continue;
        c.strokeStyle = color;
        c.beginPath();
        c.moveTo(points[0], points[1]);
        for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
        c.stroke();
    }
}

// The lit inside of an open fridge, w × h centimeters from its top left corner: shelves, a few bottles, apples and a cheese.
function fridgeInside(c, w, h) {
    c.fillStyle = "#dfe9f1";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#f4f9fc";
    c.fillRect(5, 5, w - 10, h - 10);
    c.fillStyle = "#b9c6d2";
    for (const v of [0.3, 0.55, 0.8]) c.fillRect(5, h * v, w - 10, 3);
    c.fillStyle = "#e63946";
    for (const u of [0.25, 0.4]) { c.beginPath(); c.arc(w * u, h * 0.3 - 6, 6, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = "#f4d35e";
    c.fillRect(w * 0.6, h * 0.55 - 12, 22, 12);
    c.fillStyle = "#2a9d8f";
    c.fillRect(w * 0.2, h * 0.8 - 26, 9, 26);
    c.fillStyle = "#ffffff";
    c.fillRect(w * 0.45, h * 0.8 - 22, 12, 22);
}

// The door of an open fridge, seen from inside: its shelves of bottles.
function fridgeDoor(c, w, h) {
    c.fillStyle = "#e7edf3";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#f7fafc";
    c.fillRect(6, 6, w - 12, h - 12);
    c.fillStyle = "#c3ced8";
    for (const v of [0.35, 0.65]) c.fillRect(6, h * v, w - 12, 4);
    const bottles = ["#e9c46a", "#8ecae6", "#ef476f"];
    bottles.forEach((color, i) => { c.fillStyle = color; c.fillRect(12 + i * 16, h * 0.65 - 20, 10, 20); });
}

// Each actor goes after the last box that is behind it and that it covers on the screen; actors behind the same box, by depth.
function place(prepared, actors) {
    const placed = actors.map(actor => {
        let index = 0;
        const { items } = prepared;
        for (let i = 0; i < items.length; i++) if (overlap(items[i].rect, actor.rect) && isBehind(items[i].item, actor.box)) index = i + 1;
        return { actor, index };
    });
    return placed.sort((a, b) => a.index - b.index || a.actor.depth - b.actor.depth);
}

// The rectangles of the canvas, in device pixels, to draw again: one per group of actors whose drawings touch, so that each pixel
// is drawn again once, with every actor on it in order.
function groups(placed, k, ox, oy) {
    const list = [];
    placed.forEach((entry, order) => {
        const b = entry.actor.bounds ?? entry.actor.rect;
        let group = {
            rect: { minX: Math.floor(ox + b.minX * k) - 2, maxX: Math.ceil(ox + b.maxX * k) + 2, minY: Math.floor(oy + b.minY * k) - 2, maxY: Math.ceil(oy + b.maxY * k) + 2 },
            members: [order],
        };
        for (let merged = true; merged;) {
            merged = false;
            for (let i = list.length - 1; i >= 0; i--) {
                if (!overlap(list[i].rect, group.rect)) continue;
                group = { rect: union(list[i].rect, group.rect), members: group.members.concat(list[i].members) };
                list.splice(i, 1);
                merged = true;
            }
        }
        list.push(group);
    });
    for (const group of list) group.members.sort((a, b) => a - b);
    return list;
}

function drawGroup(c, prepared, placed, group, k, ox, oy, hidden) {
    const r = group.rect, w = r.maxX - r.minX, h = r.maxY - r.minY;
    c.save();
    c.beginPath();
    c.rect(r.minX, r.minY, w, h);
    c.clip();
    c.clearRect(r.minX, r.minY, w, h);
    c.setTransform(k, 0, 0, k, ox, oy);
    c.lineJoin = "round";
    // The rectangle in the coordinates of the scene, with a pixel more for the antialiasing of what is just outside.
    const inside = grow({ minX: (r.minX - ox) / k, maxX: (r.maxX - ox) / k, minY: (r.minY - oy) / k, maxY: (r.maxY - oy) / k }, 1.5 / k);
    const env = prepared.env;
    for (const s of prepared.ground) if (overlap(s.extent, inside)) fillShape(c, s, env);
    const members = group.members.map(i => placed[i]);
    let next = 0;
    const drawActors = upTo => {
        for (; next < members.length && members[next].index <= upTo; next++) {
            c.save();
            members[next].actor.draw(c);
            c.restore();
        }
    };
    const { items } = prepared;
    for (let i = 0; i < items.length; i++) {
        if (!overlap(items[i].extent, inside)) continue;
        drawActors(i);
        if (!hidden.has(items[i].item.key)) drawItem(c, items[i], env, inside);
    }
    drawActors(Infinity);
    c.restore();
}

// ---- The frame ---------------------------------------------------------------------------------------------------------------

const contexts = new WeakMap();
const contextOf = canvas => {
    let c = contexts.get(canvas);
    if (!c) contexts.set(canvas, (c = canvas.getContext("2d")));
    return c;
};

/**
 * Draws a frame. `view` is { scale, tx, ty } in CSS pixels; `actors` are what moves (see the top of the file, `personActor`,
 * `fixtureActors`); `overlay` is { labels, theme, light, fx?, after? }, where `light` is { sky (sky.js), lamps (on or not), coffee
 * (brewing), fridge (open), desks: Map of desk id → "work" | "on" (someone sits there) | "away" }, `fx(c, font)` draws over the scene
 * in its coordinates (the particles) and `after(c, drawn, toScreen, font)` over everything in CSS pixels (bubbles, prompts). Returns
 * the actors drawn with their `rect` on the screen in CSS pixels, the front one last: [{ actor, person, minX, minY, maxX, maxY }].
 */
export function drawFrame(canvas, prepared, view, actors, overlay, now = performance.now()) {
    const ratio = window.devicePixelRatio || 1;
    const c = contextOf(canvas);
    const { scale, tx, ty } = view;
    const k = scale * ratio, ox = tx * ratio, oy = ty * ratio;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);

    // What the bake paints with: another sky or the lamps turned on or off make it again.
    const { light } = overlay;
    const envKey = `${light.sky.key}:${light.lamps}`;
    if (prepared.envKey !== envKey) {
        prepared.env = { sky: light.sky, lamps: light.lamps };
        prepared.envKey = envKey;
        prepared.bake = null;
    }
    const visible = { minX: -ox / k, maxX: (canvas.width - ox) / k, minY: -oy / k, maxY: (canvas.height - oy) / k };
    const bake = bakeFor(prepared, k, visible, ox, oy, now);
    if (bake) drawBake(c, bake, k, ox, oy);

    // An item an actor replaces is not drawn again, and the actor's rectangle covers it all.
    const hidden = new Set();
    for (const actor of actors) {
        if (!actor.replaces) continue;
        hidden.add(actor.replaces);
        const entry = prepared.byKey.get(actor.replaces);
        if (entry) actor.bounds = union(actor.bounds ?? actor.rect, entry.extent);
    }
    const placed = place(prepared, actors);
    const screen = { minX: 0, maxX: canvas.width, minY: 0, maxY: canvas.height };
    for (const group of groups(placed, k, ox, oy)) if (overlap(group.rect, screen)) drawGroup(c, prepared, placed, group, k, ox, oy, hidden);
    const font = overlay.theme.fontFamily ?? "system-ui, sans-serif";
    if (overlay.fx) {
        c.setTransform(k, 0, 0, k, ox, oy);
        overlay.fx(c, font);
    }
    lightUp(c, prepared, light, k, ox, oy);

    // Texts at the same size on the screen: in CSS pixels.
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const toScreen = (x, y) => [tx + x * scale, ty + y * scale];
    if (overlay.labels) {
        c.font = `600 13px ${font}`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.lineJoin = "round";
        c.lineWidth = 3;
        c.strokeStyle = overlay.theme.dark ? "rgba(0,0,0,0.65)" : "rgba(255,255,255,0.85)";
        c.fillStyle = overlay.theme.dark ? "#ffffff" : "#1f2328";
        for (const label of prepared.labels) {
            const [sx, sy] = toScreen(label.x, label.y);
            c.strokeText(label.text, sx, sy);
            c.fillText(label.text, sx, sy);
        }
    }
    for (const { actor } of placed) actor.overlay?.(c, toScreen, font);

    const drawn = placed.map(({ actor }) => {
        const { rect } = actor;
        return { actor, person: actor.person, minX: tx + rect.minX * scale, minY: ty + rect.minY * scale, maxX: tx + rect.maxX * scale, maxY: ty + rect.maxY * scale };
    });
    overlay.after?.(c, drawn, toScreen, font);
    return drawn;
}

// ---- The light of the hour ---------------------------------------------------------------------------------------------------

const GLOW_SCALE = 0.5;   // pixels of the image of the glows per unit of the scene: glows are soft, a small image is enough

// The glows that are on, as [x, y, z, radius, "r,g,b", alpha], each fading with the day. A monitor glows blue for its person at work,
// pale while someone sits there and faintly while away; a lamp while the lamps are on; a coffee machine red while it brews, a green
// spark otherwise; a fridge while it is open.
function glowsOf(prepared, light) {
    const dark = light.sky.dark, glows = [];
    for (const l of prepared.fixtures.lights) {
        let color = l.color, alpha = l.alpha;
        if (l.kind === "desk") {
            const state = light.desks.get(l.deskId);
            if (!state) continue;
            color = state === "work" ? "110,160,255" : "190,210,255";
            alpha = state === "away" ? 0.1 : 0.24;
        } else if (l.kind === "lamp" && !l.always && !light.lamps) continue;
        else if (l.kind === "fridge" && !light.fridge) continue;
        else if (l.kind === "coffee") [color, alpha] = light.coffee ? ["255,80,110", 0.5] : ["6,214,160", 0.3];
        glows.push([...l.at, l.kind === "coffee" && !light.coffee ? l.radius * 0.4 : l.radius, color, alpha * dark]);
    }
    return glows;
}

// The image of the glows over the scene, kept to its outline; made again when what it shows changes.
function glowImage(prepared, light) {
    const key = `${light.sky.dark}|${light.lamps}|${light.coffee}|${light.fridge}|${[...light.desks].join(";")}`;
    if (prepared.glow?.key === key) return prepared.glow;
    const glows = glowsOf(prepared, light);
    const { world } = prepared;
    const canvas = prepared.glow?.canvas ?? document.createElement("canvas");
    canvas.width = Math.ceil((world.maxX - world.minX) * GLOW_SCALE);
    canvas.height = Math.ceil((world.maxY - world.minY) * GLOW_SCALE);
    const c = canvas.getContext("2d");
    c.setTransform(GLOW_SCALE, 0, 0, GLOW_SCALE, -world.minX * GLOW_SCALE, -world.minY * GLOW_SCALE);
    c.globalCompositeOperation = "lighter";
    for (const [x, y, z, r, color, alpha] of glows) {
        const [sx, sy] = project(x, y, z);
        const g = c.createRadialGradient(sx, sy, 0, sx, sy, r);
        g.addColorStop(0, `rgba(${color},${alpha})`);
        g.addColorStop(1, `rgba(${color},0)`);
        c.fillStyle = g;
        c.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    c.globalCompositeOperation = "destination-in";
    c.fillStyle = "#000";
    c.beginPath();
    prepared.outline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.fill();
    return (prepared.glow = { canvas, key });
}

// The tint of sunrise and sunset and the veil of the night, laid only where the scene is drawn ("source-atop"), then the glows added.
function lightUp(c, prepared, light, k, ox, oy) {
    const { dark, warm } = light.sky;
    if (warm < 0.05 && dark < 0.02) return;
    const { width, height } = c.canvas;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = "source-atop";
    if (warm >= 0.05) {
        c.fillStyle = `rgba(255,150,80,${0.07 * warm})`;
        c.fillRect(0, 0, width, height);
    }
    if (dark >= 0.02) {
        c.fillStyle = `rgba(12,16,45,${0.42 * dark})`;
        c.fillRect(0, 0, width, height);
        const glow = glowImage(prepared, light), s = k / GLOW_SCALE;
        c.globalCompositeOperation = "lighter";
        c.drawImage(glow.canvas, ox + prepared.world.minX * k, oy + prepared.world.minY * k, glow.canvas.width * s, glow.canvas.height * s);
    }
    c.globalCompositeOperation = "source-over";
}

// A name tag above a head: a white pill with the badge of the provider and the name.
function nameTag(c, person, x, y, font) {
    c.font = `700 11px ${font}`;
    const width = c.measureText(person.name).width + 30, height = 18;
    const left = x - width / 2, top = y - height;
    c.fillStyle = "#ffffff";
    c.strokeStyle = "rgba(43,45,66,0.25)";
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(left, top, width, height, height / 2);
    c.fill();
    c.stroke();
    drawBadge(c, person.look.badge ?? { letter: "?", color: "#8d99ae" }, left + 10, top + height / 2, 6);
    c.fillStyle = "#2b2d42";
    c.textBaseline = "middle";
    c.font = `700 11px ${font}`;
    c.textAlign = "left";
    c.fillText(person.name, left + 20, top + height / 2 + 0.5);
}

// The tag of a sub-agent, smaller than an employee's: the mark of the maker of its model and the title of its session, in a pill
// edged with the maker's color.
function subTag(c, person, x, y, font) {
    c.font = `600 9.5px ${font}`;
    const width = c.measureText(person.name).width + 22, height = 14;
    const left = x - width / 2, top = y - height, badge = person.look.badge;
    c.fillStyle = "rgba(255,255,255,0.92)";
    c.strokeStyle = badge.color;
    c.lineWidth = 1.2;
    c.beginPath();
    c.roundRect(left, top, width, height, height / 2);
    c.fill();
    c.stroke();
    drawBadge(c, badge, left + 8, top + height / 2, 4.6);
    c.fillStyle = "#3d405b";
    c.font = `600 9.5px ${font}`;
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(person.name, left + 15, top + height / 2 + 0.5);
}
