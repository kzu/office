// The life of the office, after the trabajo project: the boss, whom the user walks with W A S D or the arrows, the employees, the
// cat and the robot vacuum. An employee who is hired comes in by the front door and walks to its desk; one who is fired packs
// its things in a box, cries a little and walks out, waving at the door (farewell.js); the others sit at their desks and, between
// two stays there, make a coffee, look out of a window, talk with a colleague… (activities.js). One whose chat works goes back to its desk and types; when its chat ends a turn, it cheers and shows a "!" until
// its chat is opened. The sub-agents an employee calls come in, sit at its table and leave when done (subagents.js). One that
// prepared a presentation takes the boss to the meeting room when its turn ends, and shows it on the wall screen (present.js).
//
// Positions are in meters of the world (see iso.js); a person stands with its feet at (x, y). `lift` raises a seated person to its
// seat. Everything here is plain data the view draws. `now` is given to every call (performance.now() in the page), so that the
// life of the office can also run on a clock of its own.
import { BOSS_LOOK, lookFor } from "./people.js";
import { TILE_H, TILE_W, project } from "./iso.js";
import { FACING, dirOf, findPlaces } from "./places.js";
import { createFx } from "./fx.js";
import { createLife } from "./activities.js";
import { catActor, createCat } from "./cat.js";
import { createVacuum, vacuumActor } from "./vacuum.js";
import { createUse } from "./use.js";
import { CHEERS, pick } from "./phrases.js";
import { createSubAgents } from "./subagents.js";
import { createFarewell } from "./farewell.js";
import { createPresent } from "./present.js";

const WALK_SPEED = 1.5;      // meters per second
const BOSS_SPEED = 110;      // screen pixels per second, the same in every direction of the screen
const STRIDE = 6.5;          // radians of the walk cycle per meter
const CHAIR_TOP = 0.5;       // the seat of an office chair
const SEATED_HIP = 0.3;      // where a seated character's hip is drawn, above its feet: a seat higher than that lifts it
const WALKED = 1500;         // ms after the keys last walked the boss during which he is still taken as walked
const NO_KEYS = new Set();

const rand = (a, b) => a + Math.random() * (b - a);

// The world direction the boss faces when moving along a direction of the screen.
function screenDir(sx, sy, prev) {
    const front = sy > 0 || (sy === 0 && (prev === "down" || prev === "right"));
    const right = sx > 0 || (sx === 0 && (prev === "right" || prev === "up"));
    return front ? (right ? "right" : "down") : right ? "up" : "left";
}

export function createSim(layout, walk, now = performance.now()) {
    const desks = new Map(layout.desks.map(d => [d.id, d]));
    const people = new Map();   // session id → employee
    const lead = desks.get("desk-lead");
    const bossSeat = lead ? { x: lead.seatX, y: lead.seatY, dir: FACING[lead.facing] } : { x: walk.street.x, y: walk.street.y - 2, dir: "down" };
    const boss = {
        id: "boss", name: "Vos", look: BOSS_LOOK, boss: true,
        x: bossSeat.x, y: bossSeat.y, dir: bossSeat.dir, walk: 0, path: [], pose: "sitDesk", lift: CHAIR_TOP - SEATED_HIP, moving: false,
        seated: true, idleSince: 0, blinkAt: 0, blinkUntil: 0, act: null, item: null, itemUntil: 0,
    };
    // What gives light and the sim turns on or off: the lamps (null: on at night, `auto`, which office.js keeps), the coffee
    // machine while it brews, the fridge while it is open. render.js draws them at the next frame.
    const lights = { lamps: null, auto: false, coffee: false, fridge: false };

    // What the modules share: the places, the reservations of places, the talks, the notes, the marks people left.
    const world = {
        layout, walk, people, boss, lights, places: findPlaces(layout, walk), fx: createFx(),
        reserved: new Map(), pairs: [], notes: [], timers: [], ink: new Map(), wiggles: new Map(),
        brew: { until: 0, at: null }, glug: { until: 0, at: null }, fridge: { until: 0 },
        goTo, say, note, later, wiggle,
    };
    const life = (world.life = createLife(world));
    const cat = (world.cat = createCat(world, now));
    const vacuum = (world.vacuum = createVacuum(world, now));
    const use = createUse(world);
    const crew = createSubAgents(world);
    const farewell = createFarewell(world);
    // Where the boss sits back after a presentation (present.js), which holds him while it runs.
    world.bossSeat = { ...bossSeat, pose: "sitDesk", lift: CHAIR_TOP - SEATED_HIP };
    const shows = createPresent(world);
    let walkedAt = -Infinity;
    let initialized = false, activityKnown = false;
    let target = null;

    const seatOf = desk => ({ x: desk.seatX, y: desk.seatY, dir: FACING[desk.facing], pose: Math.random() < 0.6 ? "type" : "sitDesk", lift: CHAIR_TOP - SEATED_HIP });

    // Sets a person walking to `to` { x, y, dir?, pose?, lift?, axis? }, which it takes on arrival.
    function goTo(person, to, now) {
        person.path = walk.findPath(person, to);
        person.arrive = to;
        person.pose = "stand";
        person.lift = 0;
        if (!person.path.length) arrive(person, now);
    }

    function arrive(person, now) {
        const at = person.arrive;
        person.arrive = null;
        person.moving = false;
        if (!at) return;
        person.x = at.x;
        person.y = at.y;
        person.dir = at.dir ?? person.dir;
        person.pose = at.pose ?? "stand";
        person.lift = at.lift ?? 0;
        person.lieAxis = at.axis;
        if (at === person.desk && !person.boss) person.waveUntil = now + 1400;   // back at the desk, or just arrived: a wave
    }

    // A speech bubble, long enough to be read.
    function say(person, text, now, ms = 3000) {
        person.bubble = { text, born: now, until: now + Math.max(ms, 1200 + text.length * 55) };
        person.talkingUntil = now + Math.min(1800, ms);
    }

    // A bubble at a point of the world, [x, y, z]: what a thing shows when it is used.
    function note(text, at, now, ms = 2500) {
        world.notes = world.notes.filter(n => n.at !== at);
        world.notes.push({ text, at, born: now, until: now + Math.max(ms, 1200 + text.length * 55) });
    }

    function later(ms, fn, now) {
        world.timers.push({ at: now + ms, fn });
    }

    // A plant that shakes its leaves for a moment, with a sparkle.
    function wiggle(key, now) {
        world.wiggles.set(key, now + 700);
        const plant = world.places.plants.find(p => p.key === key);
        if (plant) {
            const [x, y] = project(...plant.at);
            world.fx.sparkle(x, y, 5, "#95d5b2");
        }
    }

    // The staff as the plugin holds it: who is new comes in by the door (or sits at once, the first time the office is drawn), who
    // is gone says goodbye and walks out (farewell.js).
    function syncStaff(staff, now) {
        const present = new Set(staff.map(e => e.sessionId));
        for (const person of people.values()) {
            if (present.has(person.id) || person.leaving) continue;
            shows.abort(person.id, now);
            farewell.leave(person, now);
        }
        for (const employee of staff) {
            const desk = desks.get(employee.deskId);
            if (!desk) continue;
            const known = people.get(employee.sessionId);
            if (known && !known.leaving) {
                known.name = employee.name;
                known.employee = employee;
                continue;
            }
            const seat = seatOf(desk);
            const start = initialized ? { x: walk.street.x, y: walk.street.y } : seat;
            const person = {
                id: employee.sessionId, name: employee.name, employee, look: lookFor(employee), desk: seat,
                x: start.x, y: start.y, dir: initialized ? "up" : seat.dir, walk: 0, path: [], pose: seat.pose, lift: initialized ? 0 : seat.lift,
                moving: false, nextThink: now + rand(8000, 30000), blinkAt: now + rand(500, 4000), blinkUntil: 0,
                act: null, item: null, busy: { plugin: false, panel: false }, working: false, unread: false, fxAt: 0,
            };
            people.set(person.id, person);
            if (initialized) goTo(person, seat, now);
        }
        initialized = true;
    }

    // Moves a person along its way; true when it has just arrived.
    function step(person, dt, speed) {
        if (!person.path.length) {
            person.moving = false;
            return false;
        }
        const target = person.path[0];
        const dx = target.x - person.x, dy = target.y - person.y, d = Math.hypot(dx, dy);
        const move = speed * dt;
        if (d <= move) {
            person.x = target.x;
            person.y = target.y;
            person.path.shift();
        } else {
            person.x += dx / d * move;
            person.y += dy / d * move;
        }
        if (d > 0.01) person.dir = dirOf(dx, dy, person.dir);
        person.walk += Math.min(d, move) * STRIDE;
        person.moving = person.path.length > 0;
        return !person.moving;
    }

    function blink(person, now) {
        if (now > person.blinkAt) {
            person.blinkUntil = now + 140;
            person.blinkAt = now + rand(2200, 5200);
        }
    }

    // The boss walks with the keys, at the same speed on the screen in every direction, and sits down when he stops by his chair.
    // Walking stops what he was doing (a coffee brewing goes on without him); what he holds he keeps a while.
    function moveBoss(dt, now, keys) {
        const sx = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
        const sy = (keys.has("down") ? 1 : 0) - (keys.has("up") ? 1 : 0);
        blink(boss, now);
        if (boss.item && now > boss.itemUntil) boss.item = null;
        if (!sx && !sy) {
            if (boss.moving) boss.idleSince = now;
            boss.moving = false;
            if (!boss.seated && !boss.act && now - boss.idleSince > 800 && Math.hypot(boss.x - bossSeat.x, boss.y - bossSeat.y) < 0.4) {
                Object.assign(boss, { x: bossSeat.x, y: bossSeat.y, dir: bossSeat.dir, seated: true, pose: "sitDesk", lift: CHAIR_TOP - SEATED_HIP });
            }
            return;
        }
        if (boss.act) life.interrupt(boss, now);
        walkedAt = now;
        boss.seated = false;
        boss.pose = "stand";
        boss.lift = 0;
        // A direction of the screen, as a direction of the world that moves the same number of pixels.
        const length = Math.hypot(sx, sy), px = sx / length * BOSS_SPEED * dt, py = sy / length * BOSS_SPEED * dt;
        const wx = (px / (TILE_W / 2) + py / (TILE_H / 2)) / 2, wy = (py / (TILE_H / 2) - px / (TILE_W / 2)) / 2;
        const stuck = !walk.isFree(boss.x, boss.y);
        const ok = (x, y) => stuck || walk.isFree(x, y);
        const nx = boss.x + wx, ny = boss.y + wy;
        if (ok(nx, ny)) { boss.x = nx; boss.y = ny; } else if (ok(nx, boss.y)) boss.x = nx; else if (ok(boss.x, ny)) boss.y = ny;
        boss.moving = true;
        boss.walk += Math.hypot(wx, wy) * STRIDE;
        boss.dir = screenDir(sx, sy, boss.dir);
        boss.idleSince = now;
    }

    // Whether an employee works on a prompt, as the plugin sees its chat (`plugin`) or the open panel does (`panel`, which knows
    // at once of a message just sent): it works while either says so. One that starts drops what it does and goes back to its desk
    // to type; one that stops sits back and rests a while.
    function setWorking(id, source, working, now) {
        const person = people.get(id);
        if (!person || person.leaving) return;
        person.busy[source] = working;
        const next = person.busy.plugin || person.busy.panel;
        if (person.working === next) return;
        person.working = next;
        if (next) {
            shows.abort(id, now);   // the boss wrote to it: its presentation, or its invitation, ends
            person.desk.pose = "type";
            const atDesk = !person.path.length && Math.hypot(person.x - person.desk.x, person.y - person.desk.y) < 0.05;
            life.interrupt(person, now);
            person.outing = false;
            if (atDesk) Object.assign(person, { pose: "type", lift: person.desk.lift, dir: person.desk.dir });
            else goTo(person, person.desk, now);
        } else {
            person.desk.pose = "sitDesk";
            if (person.pose === "type") person.pose = "sitDesk";
            person.nextThink = now + rand(8000, 20000);
        }
    }

    // What the plugin knows of the chats of the staff: who works (`busy`) and who has an answer not read (`unread`), as lists of
    // session ids. An answer that comes while the office is open is cheered.
    function setActivity(busy, unread, now) {
        const working = new Set(busy ?? []), waiting = new Set(unread ?? []);
        for (const person of people.values()) {
            setWorking(person.id, "plugin", working.has(person.id), now);
            const next = waiting.has(person.id);
            if (next && !person.unread && activityKnown) {
                celebrate(person, now);
                shows.turnEnded(person.id, now);
            }
            person.unread = next;
        }
        activityKnown = true;
    }

    // A turn done: arms up, a cheer and confetti.
    function celebrate(person, now) {
        person.cheerUntil = now + 2200;
        say(person, pick(CHEERS), now, 2600);
        const [x, y] = project(person.x, person.y, person.lift);
        world.fx.confetti(x, y - 60, 18);
    }

    // The boss opened the chat of an employee: its answer is read.
    function seen(id) {
        const person = people.get(id);
        if (person) person.unread = false;
    }

    function update(dt, now, keys) {
        // A presentation holds the boss: the keys do not walk him, and he walks where it sends him.
        moveBoss(dt, now, shows.holdsBoss ? NO_KEYS : keys);
        // Only along a way: without one, `step` would take him as standing still while the keys walk him.
        if (boss.path.length && step(boss, dt, WALK_SPEED)) arrive(boss, now);
        life.run(boss, now, dt);
        shows.update(dt, now, { walking: now - walkedAt < WALKED });
        for (const person of [...people.values()]) {
            blink(person, now);
            if (step(person, dt, person.speed ?? WALK_SPEED)) arrive(person, now);
            life.run(person, now, dt);
            if (person.gone) {
                people.delete(person.id);
                continue;
            }
            life.think(person, now);
        }
        // The sub-agents walk as the employees do, but live no life of the office.
        for (const person of [...crew.subs.values()]) {
            blink(person, now);
            const arrived = step(person, dt, WALK_SPEED);
            if (person.leaving && !person.path.length) crew.subs.delete(person.id);
            else if (arrived) arrive(person, now);
        }
        crew.update(now);
        life.updatePairs(now);
        cat.update(dt, now);
        vacuum?.update(dt, now);
        steam(boss, now);
        for (const person of people.values()) {
            steam(person, now);
            tears(person, now);
        }
        machines(dt, now);
        if (world.timers.length) {
            const due = world.timers.filter(t => now >= t.at);
            world.timers = world.timers.filter(t => now < t.at);
            for (const t of due) t.fn(now);
        }
        world.notes = world.notes.filter(n => now < n.until);
        for (const [key, until] of world.wiggles) if (now > until) world.wiggles.delete(key);
        world.fx.update(dt);
        target = use.nearest();
    }

    // The steam of a cup in a hand.
    function steam(person, now) {
        if (person.item !== "cup" || now < (person.fxAt ?? 0)) return;
        person.fxAt = now + 420;
        const [x, y] = project(person.x, person.y, person.lift);
        const side = person.dir === "down" || person.dir === "left" ? -1 : 1;
        world.fx.add({ kind: "steam", x: x + side * 13, y: y - (person.lift > 0 ? 40 : 48), vy: -14, max: 1.3, size: 2.2 });
    }

    // The tears of one who cries, from its eyes when its face shows: about 40 pixels above its feet at the size render.js draws
    // people, on either side of its nose (people.js, the head bowed).
    function tears(person, now) {
        if (!person.cryUntil || now > person.cryUntil || now < (person.tearAt ?? 0)) return;
        person.tearAt = now + rand(160, 320);
        if (person.dir !== "right" && person.dir !== "down") return;
        const side = person.dir === "right" ? 1 : -1, outer = Math.random() < 0.5;
        const [x, y] = project(person.x, person.y, person.lift);
        world.fx.add({ kind: "drop", x: x + side * (outer ? 8 : -1.7), y: y - 40, vx: side * (outer ? 1 : -1) * rand(8, 24), vy: rand(-28, -12), g: 260, max: 0.6 });
    }

    // The coffee machine brews (its light and steam), the water cooler glugs, the fridge stays open a moment.
    function machines(dt, now) {
        const { brew, glug, fx } = world;
        lights.coffee = now < brew.until;
        lights.fridge = now < world.fridge.until;
        if (lights.coffee && Math.random() < dt * 8) {
            const [x, y] = project(...brew.at);
            fx.add({ kind: "steam", x: x + rand(-3, 3), y, vy: -16, max: 1.2, size: 2.4 });
        }
        if (now < glug.until && Math.random() < dt * 6) {
            const [x, y] = project(...glug.at);
            fx.add({ kind: "bubble", x: x + rand(-5, 5), y: y - 4, vy: -20, max: 1, size: 1.4 });
        }
    }

    // What the view draws: the people with the state drawCharacter takes.
    function figures(now) {
        const t = now / 1000;
        return [boss, ...people.values(), ...crew.subs.values()].map(person => {
            const still = !person.moving;
            const waving = still && person.waveUntil && now < person.waveUntil;
            const cheering = still && person.cheerUntil && now < person.cheerUntil && person.pose !== "lie";
            const seated = person.pose === "type" || person.pose === "sitDesk";
            return {
                person,
                state: {
                    dir: (waving || cheering) && seated ? "down" : person.dir,
                    pose: cheering ? "cheer" : waving ? "wave" : person.pose,
                    moving: person.moving,
                    walk: person.walk,
                    t: t + (person.id.length % 7) * 0.37,
                    talking: !!person.talkingUntil && now < person.talkingUntil,
                    blink: now < person.blinkUntil,
                    happy: (waving || cheering) && !person.sad,
                    item: person.item,
                    sad: !!person.sad,
                    crying: !!person.cryUntil && now < person.cryUntil,
                    clapping: !!person.clapUntil && now < person.clapUntil,
                    fill: person.boxFill ?? 0,
                },
            };
        });
    }

    // What moves besides the people: the cat and the robot vacuum.
    const actors = now => [catActor(cat, now), ...(vacuum ? [vacuumActor(vacuum, now)] : [])];

    // The employee says something: its mouth moves for a moment.
    function talk(id, now, ms = 1800) {
        const person = people.get(id);
        if (person) person.talkingUntil = now + ms;
    }

    // The desks in use, for their screens and their glow at night: desk id → "work" (its employee works on a prompt), "on"
    // (someone sits there) or "away" (its employee is up).
    function deskStates() {
        const states = new Map();
        if (boss.seated && lead) states.set(lead.id, "on");
        for (const person of people.values()) {
            if (person.leaving) continue;
            const seated = !person.path.length && Math.hypot(person.x - person.desk.x, person.y - person.desk.y) < 0.05;
            states.set(person.employee.deskId, person.working ? "work" : seated ? "on" : "away");
        }
        crew.deskStates(states);
        return states;
    }

    return {
        syncStaff, setWorking, setActivity, seen, talk, update, figures, actors, desks: deskStates, lights, boss, people,
        // The sub-agents of the staff as the plugin sends them (see subagents.js), and the people that show them.
        syncSubAgents: crew.sync, subAgents: crew.subs,
        fx: world.fx, marks: { ink: world.ink, wiggles: world.wiggles, get slide() { return shows.wall; } },
        // The presentations of the employees (present.js), and whether the office is in view (they start by themselves only then).
        present: shows,
        setVisible: (visible, now) => shows.setVisible(visible, now),
        get notes() { return world.notes; },
        get target() { return target; },
        // E: the boss uses what is near. A click uses a thing from afar (`clickable` gives them with their boxes, see use.js).
        useNearest: now => target?.use(now),
        clickable: () => use.clickable(),
        world,
    };
}
