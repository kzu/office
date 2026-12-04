// What the employees do while their chat does not work, after the activities of the trabajo project: an activity is a list of
// steps (walk somewhere, wait in a pose, do something), run one after the other at each frame. Making a coffee is the model: walk
// to the machine, wait while it brews, take the cup, drink it there, at the desk or on a sofa. The places an activity uses
// (places.js) are reserved by their key until it ends, so that two people do not take the same seat or machine; an activity that
// ends early (its chat starts working, the employee is fired) gives them back as well.
//
// Between two outings an employee sits at its desk a while. Two free employees sometimes meet and talk in turns (`pairs`).
import * as Ph from "./phrases.js";
import { AXIS_ANGLE, dirOf } from "./places.js";
import { project } from "./iso.js";

const rand = (a, b) => a + Math.random() * (b - a);
const chance = p => Math.random() < p;
const pick = Ph.pick;
const INK = ["#1d3557", "#e63946", "#2a9d8f", "#3a86ff"];
const DESK_REST = [25000, 70000];   // ms at the desk between two outings
const PAIR_TIMEOUT = 25000;         // a talk whose two people have not met by then is called off
const INTERRUPTIBLE = ["desk", "window", "wander", "stretch", "sofa"];   // what a colleague leaves to come and talk

export function createLife(world) {
    const { places, walk, fx, reserved } = world;

    // ---- The plumbing of the steps ----

    const act = (name, steps, o = {}) => ({ name, steps, i: 0, t0: 0, started: false, spots: o.spots ?? [], onEnd: o.onEnd, interruptible: o.interruptible ?? true });
    const go = to => ({ k: "go", to });
    // A wait of `ms` in a pose: `o` is { pose, dir, lift, start(p, now), tick(p, now, dt) }.
    const wait = (ms, o = {}) => ({ k: "wait", ms, ...o });
    const doo = fn => ({ k: "do", fn });

    function reserve(p, ...keys) {
        if (keys.some(k => (reserved.get(k) ?? p.id) !== p.id)) return false;
        for (const k of keys) reserved.set(k, p.id);
        return true;
    }
    function release(p, keys) {
        for (const k of keys) if (reserved.get(k) === p.id) reserved.delete(k);
    }
    const isFree = key => !reserved.has(key);

    function start(p, a, now) {
        if (p.act) stop(p, now, a.spots);
        p.act = a;
        p.path = [];
        p.arrive = null;
    }

    // Ends the activity where it is: its places are given back (but `keep`, which the next one goes on with) and what the person
    // holds is put away.
    function stop(p, now, keep = []) {
        const a = p.act;
        if (!a) return;
        if (p.pair && !p.pair.done) p.pair.cancelled = true;
        p.pair = null;
        release(p, a.spots.filter(k => !keep.includes(k)));
        p.act = null;
        a.onEnd?.(p, now);
    }

    // Stops at once, where it stands: its chat works, it is fired, the boss walks.
    function interrupt(p, now) {
        stop(p, now);
        if (!p.boss) p.item = null;
        p.path = [];
        p.arrive = null;
    }

    function begin(p, st, now) {
        switch (st.k) {
            case "go":
                world.goTo(p, st.to, now);
                break;
            case "wait":
                if (st.pose) p.pose = st.pose;
                if (st.dir) p.dir = st.dir;
                if (st.lift !== undefined) p.lift = st.lift;
                st.start?.(p, now);
                break;
            case "do":
                st.fn(p, now);
                break;
            case "pair":
                p.pair = st.pair;
                p.pose = "stand";
                break;
        }
    }

    function done(p, st, a, now) {
        switch (st.k) {
            case "go": return !p.path.length && !p.arrive;
            case "wait": return now - a.t0 >= st.ms;
            case "do": return true;
            case "pair": return st.pair.done || st.pair.cancelled;
        }
        return true;
    }

    // Runs the steps of the activity of `p` that can run now; at the end, the person thinks again soon.
    function run(p, now, dt) {
        const a = p.act;
        if (!a) return;
        for (let guard = 0; guard < 12 && a.i < a.steps.length && p.act === a; guard++) {
            const st = a.steps[a.i];
            if (!a.started) {
                a.started = true;
                a.t0 = now;
                begin(p, st, now);
                if (p.act !== a) return;
            }
            if (!done(p, st, a, now)) {
                if (st.k === "wait") st.tick?.(p, now, dt);
                return;
            }
            a.i++;
            a.started = false;
        }
        if (p.act === a && a.i >= a.steps.length) {
            stop(p, now);
            p.nextThink = now + rand(600, 2500);
        }
    }

    const say = (p, lines, now, ms = 3000) => world.say(p, typeof lines === "string" ? lines : pick(lines), now, ms);
    const sayMaybe = (p, chanceOf, lines, now, ms) => { if (chance(chanceOf)) say(p, lines, now, ms); };
    const atDesk = p => !p.path.length && Math.hypot(p.x - p.desk.x, p.y - p.desk.y) < 0.05;
    // Not one that presents or waits to (present.js): it lives no other life meanwhile.
    const free = p => !p.boss && !p.working && !p.leaving && !p.presenting;
    const near = (list, p) => list.filter(x => isFree(x.key)).sort((a, b) => dist(a.spot, p) - dist(b.spot, p));
    // The stands of the rooms open to all: not the meeting room while a presentation holds it.
    const stands = () => places.stands.filter(s => !world.closedRooms?.has(s.room));
    const scene = (x, y, z) => project(x, y, z);

    // ---- Thinking: what to do next ----

    // An employee back from an outing sits at its desk a while; one who sat long enough goes out for something, at random.
    function think(p, now) {
        if (!free(p) || p.act || p.path.length || now < p.nextThink) return;
        if (p.outing || !atDesk(p)) {
            actDesk(p, now);
            return;
        }
        const options = [
            [1.6, actCoffee], [0.8, actWater], [1, actWindow], [0.8, actPlant], [1.6, actChat], [0.5, actNap], [0.6, actStretch],
            [0.9, actWhiteboard], [0.9, actPet], [0.6, actRead], [0.5, actFridge], [0.6, actWander], [0.6, actSofa], [0.3, actPrinter],
        ];
        const total = options.reduce((sum, o) => sum + o[0], 0);
        for (let tries = 0; tries < 6; tries++) {
            let r = Math.random() * total;
            const option = options.find(o => (r -= o[0]) <= 0) ?? options[0];
            p.outing = true;   // an activity that ends at the desk sets it back
            if (option[1](p, now)) return;
        }
        actDesk(p, now);
    }

    function actDesk(p, now) {
        p.outing = false;
        start(p, act("desk", [
            go(p.desk),
            wait(rand(...DESK_REST), { tick: (p, now, dt) => sayMaybe(p, dt * 0.012, Ph.idleLine(p.employee?.provider), now) }),
        ]), now);
        return true;
    }

    // ---- The activities ----

    // The machine brews, the cup is taken; drunk there standing, at the desk or on a sofa.
    function actCoffee(p, now) {
        const machine = near(places.coffee, p)[0];
        if (!machine || !reserve(p, machine.key)) return false;
        const seat = chance(0.3) ? freeSeat(p) : null;
        const toDesk = !seat && chance(0.45);
        const stand = standNear(machine.room);
        start(p, act("coffee", [
            go(machine.spot),
            wait(2400, { pose: "use", start: (p, now) => brew(machine, now, 2400) }),
            doo((p, now) => {
                p.item = "cup";
                release(p, [machine.key]);
                sayMaybe(p, 0.35, Ph.COFFEE, now);
            }),
            ...(seat
                ? [go(seat.spot), wait(rand(8000, 14000), { pose: "sit" })]
                : toDesk
                    ? [go(p.desk), wait(rand(8000, 14000))]
                    : [go(stand), wait(rand(6000, 10000), { tick: (p, now) => { p.pose = Math.floor(now / 1800) % 3 === 0 ? "drink" : "stand"; } })]),
            doo(p => { p.item = null; }),
        ], { spots: [machine.key, ...(seat ? [seat.key] : [])], onEnd: p => { p.item = null; } }), now);
        if (toDesk) p.outing = false;   // the coffee ends at the desk: that is the rest
        return true;
    }

    function actWater(p, now) {
        const cooler = near(places.water, p)[0];
        if (!cooler || !reserve(p, cooler.key)) return false;
        start(p, act("water", [
            go(cooler.spot),
            wait(2600, { pose: "drink", start: (p, now) => {
                world.glug = { until: now + 1500, at: cooler.at };
                p.item = "cup";
                sayMaybe(p, 0.4, Ph.WATER, now);
            } }),
            doo(p => { p.item = null; }),
        ], { spots: [cooler.key], onEnd: p => { p.item = null; } }), now);
        return true;
    }

    function actWindow(p, now) {
        const list = places.windows.filter(w => isFree(w.key));
        if (!list.length) return false;
        const w = pick(list);
        reserve(p, w.key);
        start(p, act("window", [
            go(w.spot),
            wait(rand(4500, 8000), { start: (p, now) => sayMaybe(p, 0.55, Ph.windowLine(new Date().getHours() + new Date().getMinutes() / 60), now) }),
        ], { spots: [w.key] }), now);
        return true;
    }

    // Waters a plant: the can, drops on the plant, and the plant shakes its leaves.
    function actPlant(p, now) {
        const list = places.plants.filter(x => isFree(x.key));
        if (!list.length) return false;
        const plant = pick(list);
        reserve(p, plant.key);
        let dropAt = 0;
        const [px, py, pz] = plant.at;
        start(p, act("plant", [
            doo(p => { p.item = "can"; }),
            go(plant.spot),
            wait(3200, { pose: "water", tick: (p, now) => {
                if (now < dropAt) return;
                dropAt = now + 110;
                const [x, y] = scene(px, py, pz);
                fx.add({ kind: "drop", x: x + rand(-7, 7), y: y - 4, vy: 30, g: 200, max: 0.35 });
            } }),
            doo((p, now) => {
                p.item = null;
                world.wiggle(plant.key, now);
                sayMaybe(p, 0.5, Ph.PLANT, now);
            }),
        ], { spots: [plant.key], onEnd: p => { p.item = null; } }), now);
        return true;
    }

    // Two free employees meet halfway, face each other and talk in turns.
    function partnerFor(p) {
        const others = [...world.people.values()].filter(o => o !== p && free(o) && !o.pair && (!o.act || (o.act.interruptible && INTERRUPTIBLE.includes(o.act.name))));
        return others.length ? pick(others) : null;
    }

    function actChat(p, now) {
        const o = partnerFor(p);
        if (!o) return false;
        let a = null, b = null;
        const middle = walk.freePoint({ x: (p.x + o.x) / 2, y: (p.y + o.y) / 2 });
        for (const m of [middle, ...shuffle(stands())]) {
            a = { x: m.x - 0.35, y: m.y };
            b = { x: m.x + 0.35, y: m.y };
            if (walk.isFree(a.x, a.y) && walk.isFree(b.x, b.y)) break;
            a = b = null;
        }
        if (!a) return false;
        const pair = { a: p, b: o, lines: pick(Ph.CHATS), index: 0, created: now, started: 0, nextAt: 0, done: false, cancelled: false };
        world.pairs.push(pair);
        start(p, act("chat", [go({ ...a, dir: "right" }), { k: "pair", pair }]), now);
        start(o, act("chat", [go({ ...b, dir: "left" }), { k: "pair", pair }]), now);
        o.outing = true;
        return true;
    }

    function updatePairs(now) {
        for (const pair of world.pairs) {
            if (pair.done || pair.cancelled) continue;
            if (!pair.started) {
                const ready = s => s.pair === pair && !s.path.length && !s.arrive;
                if (ready(pair.a) && ready(pair.b)) {
                    pair.started = now;
                    pair.a.dir = pair.b.x >= pair.a.x ? "right" : "left";
                    pair.b.dir = pair.a.x > pair.b.x ? "right" : "left";
                    pair.nextAt = now + 300;
                } else if (now - pair.created > PAIR_TIMEOUT) pair.cancelled = true;
                continue;
            }
            if (now < pair.nextAt) continue;
            if (pair.index < pair.lines.length) {
                world.say(pair.index % 2 ? pair.b : pair.a, pair.lines[pair.index], now, 2600);
                pair.index++;
                pair.nextAt = now + 2800;
            } else pair.done = true;
        }
        world.pairs = world.pairs.filter(pair => !pair.done && !pair.cancelled);
    }

    // A nap lying on a whole sofa, with z's.
    function actNap(p, now) {
        const sofa = shuffle(places.sofas).find(s => s.seats.every(seat => isFree(seat.key)));
        if (!sofa || !reserve(p, ...sofa.seats.map(seat => seat.key))) return false;
        let zAt = 0;
        start(p, act("nap", [
            go({ ...sofa.lie }),
            wait(rand(12000, 20000), { tick: (p, now) => {
                if (now < zAt) return;
                zAt = now + 900;
                const a = AXIS_ANGLE[sofa.lie.axis], [x, y] = scene(p.x, p.y, p.lift);
                fx.add({ kind: "z", x: x - Math.cos(a) * 26, y: y - Math.sin(a) * 26 - 16, vx: -6, vy: -18, max: 2, size: 9 });
            } }),
            doo((p, now) => sayMaybe(p, 0.6, Ph.NAP_END, now)),
        ], { spots: sofa.seats.map(seat => seat.key) }), now);
        return true;
    }

    // A free seat of a sofa, reserved for `p`.
    function freeSeat(p) {
        for (const sofa of shuffle(places.sofas)) {
            for (const seat of shuffle(sofa.seats)) if (reserve(p, seat.key)) return seat;
        }
        return null;
    }

    function actSofa(p, now) {
        const seat = freeSeat(p);
        if (!seat) return false;
        start(p, act("sofa", [
            go(seat.spot),
            wait(rand(8000, 14000), { tick: (p, now, dt) => sayMaybe(p, dt * 0.05, Ph.idleLine(p.employee?.provider), now) }),
        ], { spots: [seat.key] }), now);
        return true;
    }

    // Up from the chair, a step back from the desk, arms up.
    function actStretch(p, now) {
        const back = { up: [0, 0.5], down: [0, -0.5], left: [0.5, 0], right: [-0.5, 0] }[p.desk.dir] ?? [0, 0.5];
        const spot = walk.freePoint({ x: p.desk.x + back[0], y: p.desk.y + back[1] });
        start(p, act("stretch", [go({ x: spot.x, y: spot.y, dir: "down" }), wait(2600, { pose: "stretch", start: (p, now) => sayMaybe(p, 0.5, Ph.STRETCH, now) })]), now);
        return true;
    }

    // Explains something on the whiteboard: ink in front of the person, a stroke after another.
    function actWhiteboard(p, now) {
        const board = places.boards.find(b => isFree(b.key));
        if (!board || !reserve(p, board.key)) return false;
        start(p, act("whiteboard", [
            go(board.spot),
            wait(rand(6000, 9000), {
                pose: "use",
                start: (p, now) => {
                    if ((world.ink.get(board.key)?.strokes.length ?? 0) > 14) wipe(board, now);
                    sayMaybe(p, 0.6, Ph.WHITEBOARD, now);
                },
                tick: (p, now) => scribble(board, (p.x - board.x0) * 100, now),
            }),
        ], { spots: [board.key], onEnd: () => { const ink = world.ink.get(board.key); if (ink) ink.cur = null; } }), now);
        return true;
    }

    function scribble(board, around, now) {
        let ink = world.ink.get(board.key);
        if (!ink) world.ink.set(board.key, (ink = { strokes: [], cur: null }));
        let cur = ink.cur;
        if (!cur || cur.left <= 0) {
            if (ink.strokes.length > 22) ink.strokes.shift();
            const stroke = { color: pick(INK), points: [] };
            const x = clamp(around + rand(-60, 30), 8, board.w - 50), y = rand(10, board.h - 10);
            cur = ink.cur = { stroke, left: Math.floor(rand(6, 14)), nextAt: now, x, y, dx: chance(0.75) ? 4 : 0 };
            stroke.points.push(x, y);
            ink.strokes.push(stroke);
        }
        if (now < cur.nextAt) return;
        cur.nextAt = now + 70;
        cur.left--;
        if (cur.dx) {
            // Handwriting: a zigzag along a line.
            cur.x = Math.min(cur.x + cur.dx, board.w - 6);
            cur.stroke.points.push(cur.x, cur.y + (cur.left % 2 ? -2.5 : 2.5));
        } else {
            // Boxes and arrows.
            cur.x = clamp(cur.x + rand(-16, 16), 5, board.w - 5);
            cur.y = clamp(cur.y + rand(-11, 11), 5, board.h - 5);
            cur.stroke.points.push(cur.x, cur.y);
        }
    }

    function wipe(board, now) {
        world.ink.delete(board.key);
        const [x, y] = scene(board.x0 + board.w / 200, board.piece.y + board.piece.depth, 1.5);
        fx.sparkle(x, y, 8, "#ffffff");
    }

    // Crouches by the cat and pets it, hearts rising.
    function actPet(p, now) {
        const cat = world.cat;
        if (!cat.hold(p, now)) return false;
        const side = p.x < cat.x ? -0.45 : 0.45;
        const spot = walk.freePoint({ x: cat.x + side, y: cat.y });
        let heartAt = 0;
        start(p, act("pet", [
            go({ x: spot.x, y: spot.y, dir: side < 0 ? "right" : "left" }),
            wait(3200, {
                pose: "crouch",
                start: (p, now) => {
                    p.dir = dirOf(cat.x - p.x, cat.y - p.y, p.dir);
                    cat.pet(now, p);
                    sayMaybe(p, 0.7, Ph.PET, now);
                },
                tick: (p, now) => {
                    if (now < heartAt) return;
                    heartAt = now + 700;
                    const [x, y] = cat.head();
                    fx.hearts(x, y, 1);
                },
            }),
        ], { onEnd: (p, now) => cat.let(p, now) }), now);
        return true;
    }

    // A book from the shelf, read on a sofa or back at the desk.
    function actRead(p, now) {
        const shelf = near(places.shelves, p)[0];
        if (!shelf || !reserve(p, shelf.key)) return false;
        const seat = freeSeat(p);
        const sit = seat
            ? [go(seat.spot), wait(rand(10000, 16000), { pose: "read", start: (p, now) => sayMaybe(p, 0.4, Ph.READ, now) })]
            : [go({ ...p.desk, pose: "read" }), wait(rand(8000, 12000), { pose: "read" })];
        start(p, act("read", [
            go(shelf.spot),
            wait(1400, { pose: "use" }),
            doo(p => {
                p.item = "book";
                release(p, [shelf.key]);
            }),
            ...sit,
            doo(p => { p.item = null; }),
        ], { spots: [shelf.key, ...(seat ? [seat.key] : [])], onEnd: p => { p.item = null; } }), now);
        if (!seat) p.outing = false;
        return true;
    }

    // Opens the fridge, takes an apple and eats it standing.
    function actFridge(p, now) {
        const fridge = near(places.fridges, p)[0];
        if (!fridge || !reserve(p, fridge.key)) return false;
        start(p, act("fridge", [
            go(fridge.spot),
            wait(1800, { pose: "use", start: (p, now) => { world.fridge = { until: now + 1800 }; } }),
            doo((p, now) => {
                p.item = "apple";
                release(p, [fridge.key]);
                sayMaybe(p, 0.5, Ph.FRIDGE, now);
            }),
            go(standNear(fridge.room)),
            wait(rand(4000, 6000), { tick: (p, now) => eat(p, now) }),
            doo(p => { p.item = null; }),
        ], { spots: [fridge.key], onEnd: p => { p.item = null; } }), now);
        return true;
    }

    function actPrinter(p, now) {
        const printer = near(places.printers, p)[0];
        if (!printer || !reserve(p, printer.key)) return false;
        start(p, act("printer", [go(printer.spot), wait(rand(2500, 4000), { pose: "use" })], { spots: [printer.key] }), now);
        return true;
    }

    function actWander(p, now) {
        const stand = pick(stands());
        if (!stand) return false;
        start(p, act("wander", [
            go({ x: stand.x + rand(-0.3, 0.3), y: stand.y + rand(-0.3, 0.3) }),
            wait(rand(1500, 4000), { start: (p, now) => sayMaybe(p, 0.3, Ph.idleLine(p.employee?.provider), now) }),
        ]), now);
        return true;
    }

    // ---- Helpers ----

    function brew(machine, now, ms) {
        world.brew = { until: now + ms, at: machine.at };
    }

    function eat(p, now) {
        p.pose = Math.floor(now / 1500) % 2 ? "drink" : "stand";
        if (chance(0.02)) {
            const [x, y] = scene(p.x, p.y, p.lift);
            fx.add({ kind: "crumb", x: x + rand(-4, 6), y: y - 36, vy: 20, g: 120, max: 0.6, color: "#d9963b" });
        }
    }

    // A free stand in a room (any room when it has none), a little off its middle.
    function standNear(room) {
        const list = stands().filter(s => s.room === room);
        const s = pick(list.length ? list : stands()) ?? { x: walk.street.x, y: walk.street.y - 2 };
        return { x: s.x + rand(-0.25, 0.25), y: s.y + rand(-0.2, 0.2) };
    }

    // The free employee nearest to a point, who leaves what it does: for the clicks and the boss (use.js).
    function nearestFree(point) {
        let best = null;
        for (const p of world.people.values()) {
            // Not one already out for something: those sitting at their desks.
            if (!free(p) || (p.act && p.act.name !== "desk") || p.pair) continue;
            if (!best || dist(p, point) < dist(best, point)) best = p;
        }
        return best;
    }

    // Sends someone to an activity now, as a click or the boss asks: true when someone goes.
    function send(name, point, now) {
        const p = nearestFree(point);
        const activity = { coffee: actCoffee, read: actRead, nap: actNap }[name];
        if (!p || !activity) return null;
        const outing = p.outing;
        p.outing = true;
        if (activity(p, now)) return p;
        p.outing = outing;
        return null;
    }

    return { act, go, wait, doo, start, stop, interrupt, run, think, updatePairs, reserve, release, isFree, send, brew, wipe, eat };
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function shuffle(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
