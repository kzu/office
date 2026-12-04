// What the boss can use, after the hotspots of the trabajo project. With E, the nearest thing within reach (its prompt shows above
// it, see bubbles.js): make himself a coffee, drink water, open the fridge, pet the cat, switch the lamps, greet an employee… With a
// click from anywhere, a thing reacts on its own: the coffee machine brews and a free employee comes for the cup, a plant shakes,
// the cat purrs. Greeting an employee only shows bubbles: nothing is sent to its chat.
import * as Ph from "./phrases.js";
import { dirOf } from "./places.js";
import { project } from "./iso.js";

const REACH = 0.9;          // meters from the boss to where a thing is used
const PERSON_REACH = 1.3;   // to an employee or the cat

const rand = (a, b) => a + Math.random() * (b - a);
const pick = Ph.pick;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createUse(world) {
    const { places, fx, lights } = world;
    const boss = world.boss;
    const life = world.life;
    const face = (x, y) => dirOf(x - boss.x, y - boss.y, boss.dir);
    const sceneAt = ([x, y, z]) => project(x, y, z);

    // Something the boss does where he stands, as an activity of his own: moving with the keys stops it (sim.js).
    const bossAct = (name, steps, now, spots = []) => life.start(boss, life.act(name, steps, { spots }), now);

    // ---- The things of the furniture: { key, label (E), click? (label of a click), at, spot, box, use(now), clickUse?(now) } ----

    const box = (f, z0, z1) => ({ x0: f.x, x1: f.x + f.width, y0: f.y, y1: f.y + f.depth, z0, z1 });
    const things = [];
    for (const m of places.coffee) {
        things.push({
            ...m, label: "Prepararse un café", click: "Preparar café", box: box(m.piece, 0.91, 1.33),
            use: now => {
                if (!life.reserve(boss, m.key)) return world.note("La máquina está ocupada ☕", m.at, now);
                bossAct("coffee", [
                    life.wait(2400, { pose: "use", dir: face(m.piece.x + m.piece.width / 2, m.piece.y + m.piece.depth / 2), start: (p, now) => life.brew(m, now, 2400) }),
                    life.doo((p, now) => {
                        p.item = "cup";
                        p.itemUntil = now + 30000;
                        if (Math.random() < 0.5) world.say(p, pick(Ph.COFFEE), now);
                    }),
                ], now, [m.key]);
            },
            // From afar, as in trabajo: the machine brews and the nearest free employee comes for the cup.
            clickUse: now => {
                if (life.isFree(m.key) && life.send("coffee", m.spot, now)) return;
                life.brew(m, now, 3000);
                world.note("☕ Café recién hecho", m.at, now);
            },
        });
    }
    for (const w of places.water) {
        things.push({
            ...w, label: "Tomar agua", click: "Agua fresca", box: box(w.piece, 0, 1.5),
            use: now => bossAct("water", [
                life.wait(2600, { pose: "drink", dir: face(w.at[0], w.at[1]), start: (p, now) => {
                    world.glug = { until: now + 1500, at: w.at };
                    p.item = "cup";
                    p.itemUntil = now + 2600;
                } }),
                life.doo(p => { p.item = null; }),
            ], now),
            clickUse: now => {
                world.glug = { until: now + 2000, at: w.at };
                world.note("glu glu 💧", w.at, now, 1800);
            },
        });
    }
    for (const f of places.fridges) {
        const open = now => {
            world.fridge = { until: now + 1800 };
            world.note(pick(Ph.FRIDGE_NOTES), f.at, now);
        };
        things.push({
            ...f, label: "Abrir el refrigerador", box: box(f.piece, 0, 1.85),
            use: now => bossAct("fridge", [
                life.wait(1400, { pose: "use", dir: face(f.at[0], f.at[1]), start: (p, now) => open(now) }),
                life.doo((p, now) => {
                    p.item = "apple";
                    p.itemUntil = now + 9000;
                }),
                life.wait(5000, { tick: (p, now) => life.eat(p, now) }),
                life.doo(p => { p.item = null; p.pose = "stand"; }),
            ], now),
            clickUse: open,
        });
    }
    for (const lamp of places.lamps) {
        const toggle = now => {
            lights.lamps = !(lights.lamps ?? lights.auto);
            const [x, y] = sceneAt(lamp.at);
            fx.sparkle(x, y + 8, 4, "#ffe8a3");
        };
        things.push({ ...lamp, get label() { return (lights.lamps ?? lights.auto) ? "Apagar las lámparas" : "Prender las lámparas"; }, box: box(lamp.piece, 0, 1.95), use: toggle, clickUse: toggle });
    }
    for (const plant of places.plants) {
        const shake = now => {
            world.wiggle(plant.key, now);
            const [x, y] = sceneAt(plant.at);
            for (let k = 0; k < 3; k++) fx.add({ kind: "leaf", x: x + rand(-8, 8), y, vx: rand(-20, 20), vy: -20, g: 60, max: 1.4, color: "#52b788", vr: rand(-4, 4) });
        };
        things.push({ ...plant, label: "Planta", box: box(plant.piece, 0, plant.at[2] * 1.6), use: shake, clickUse: shake });
    }
    for (const board of places.boards) {
        const clean = now => {
            if (!world.ink.get(board.key)?.strokes.length) return world.note("La pizarra ya está limpia ✨", [board.at[0], board.piece.y + 0.2, 2.1], now);
            life.wipe(board, now);
        };
        things.push({ ...board, label: "Borrar la pizarra", box: box(board.piece, 0.9, 2.1), use: clean, clickUse: clean });
    }
    for (const clock of places.clocks) {
        const time = now => {
            const d = new Date();
            world.note(`🕒 Son las ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`, clock.at, now);
        };
        const f = clock.piece;
        things.push({ ...clock, label: "Ver la hora", box: box(f, 1.75, 1.75 + Math.max(f.width, f.depth)), use: time, clickUse: time });
    }
    for (const shelf of places.shelves) {
        const read = now => { if (!life.send("read", shelf.spot, now)) world.note("Nadie libre para leer 📚", shelf.at, now); };
        things.push({ ...shelf, label: "Mandar a leer", box: box(shelf.piece, 0, 1.9), use: read, clickUse: read });
    }
    for (const sofa of places.sofas) {
        const nap = now => { if (!life.send("nap", sofa.lie, now)) world.note("Nadie libre para una siesta 😴", sofa.at, now); };
        const center = { x: sofa.lie.x, y: sofa.lie.y };
        things.push({ ...sofa, label: "Siesta", spot: center, reach: 1.4, box: box(sofa.piece, 0, 0.87), use: nap, clickUse: nap });
    }

    // ---- What moves: the employees, the cat and the vacuum ----

    function greet(e, now) {
        world.say(boss, pick(Ph.BOSS), now, 3000);
        boss.waveUntil = now + 1500;
        world.later(900, now => {
            if (e.leaving) return;
            world.say(e, pick(e.working ? Ph.BUSY_GREET : Ph.GREET), now, 2800);
            e.waveUntil = now + 1400;
            if (!e.lift && !e.path.length) e.dir = dirOf(boss.x - e.x, boss.y - e.y, e.dir);
        }, now);
    }

    function petCat(now) {
        const cat = world.cat;
        if (Math.hypot(cat.x - boss.x, cat.y - boss.y) < PERSON_REACH && !cat.lift) bossAct("pet", [life.wait(1400, { pose: "crouch", dir: face(cat.x, cat.y) })], now);
        cat.petByBoss(now);
    }

    const catThing = () => {
        const cat = world.cat;
        return { key: "cat", label: "Acariciar a Michi", at: [cat.x, cat.y, cat.lift + 0.75], spot: cat, reach: PERSON_REACH,
            box: { x0: cat.x - 0.22, x1: cat.x + 0.22, y0: cat.y - 0.22, y1: cat.y + 0.22, z0: cat.lift, z1: cat.lift + 0.45 }, use: petCat, clickUse: petCat };
    };
    const vacuumThing = () => {
        const v = world.vacuum;
        return v && { key: "vacuum", label: "Aspiradora", at: [v.x, v.y, 0.5], spot: v, box: { x0: v.x - 0.18, x1: v.x + 0.18, y0: v.y - 0.18, y1: v.y + 0.18, z0: 0, z1: 0.1 }, use: v.spin, clickUse: v.spin };
    };

    // Their prompt shows above them and above the boss's head.
    for (const thing of things) thing.promptAt = [thing.at[0], thing.at[1], Math.max(thing.at[2] + 0.5, 2.1)];

    /** What E would use now: the nearest thing within reach of the boss, or null. */
    function nearest() {
        if (boss.seated) return null;
        let best = null, bestDistance = Infinity;
        const consider = (thing, d, reach) => { if (d < reach && d < bestDistance) { bestDistance = d; best = thing; } };
        for (const e of world.people.values()) {
            if (e.leaving) continue;
            // Its prompt above the name tag.
            consider({ key: e.id, label: `Saludar a ${e.name}`, at: [e.x, e.y, e.lift + 2.9], use: now => greet(e, now) }, dist(boss, e) - 0.2, PERSON_REACH);
        }
        if (world.cat) consider(catThing(), dist(boss, world.cat), PERSON_REACH);
        const v = vacuumThing();
        if (v) consider(v, dist(boss, v.spot), REACH);
        for (const thing of things) consider(thing, dist(boss, thing.spot), thing.reach ?? REACH);
        return best;
    }

    /** What a click can use: the things with their box in the world, the cat and the vacuum first (they stand on the others). */
    function clickable() {
        return [world.cat && catThing(), vacuumThing(), ...things].filter(Boolean);
    }

    return { nearest, clickable };
}
