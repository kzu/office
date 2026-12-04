// The sub-agents of the employees, as people: the sessions the chat of an employee created, or theirs (plugin.cs sends those seen at
// work). While one works it comes in by the front door, goes to the table of its employee and sits at a free desk there (one no
// employee holds and no other sub-agent took), or stands beside its employee's desk when the table is full; when its turn is over
// it gets up and walks out, and it comes back if it works again. A sub-agent is not an employee: it takes no outings, the cat and
// the boss leave it alone, and it never holds a desk: an employee hired to the desk it uses sends it to another place.
//
// The people here are moved by sim.js like the employees (`goTo`, the steps of the walk); this module decides who shows and where.
import { lookForSubAgent } from "./people.js";
import { FACING, dirOf } from "./places.js";
import { SUB_DONE, SUB_HELLO, pick } from "./phrases.js";

export const MAX_PER_EMPLOYEE = 4;   // sub-agents shown at once for one employee: past that, its name tag counts the others
const TITLE_CHARS = 20;               // a name tag shows the title of the session, cut to this
const CHAIR_TOP = 0.5, SEATED_HIP = 0.3;   // see sim.js
const LOOK = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
// Where to stand beside a desk, in the frame of its chair: [along the desk, back from it], in meters; the nearest first.
const STANDS = [[0.8, 0.1], [-0.8, 0.1], [0.5, 0.65], [-0.5, 0.65], [1.2, 0.5], [-1.2, 0.5], [0, 1.05], [0.9, 1.1], [-0.9, 1.1]];

const rand = (a, b) => a + Math.random() * (b - a);
const shortTitle = sub => {
    const title = (sub.title ?? "").trim() || "Sub-agente";
    return title.length > TITLE_CHARS ? `${title.slice(0, TITLE_CHARS - 1).trimEnd()}…` : title;
};

export function createSubAgents(world) {
    const { layout, walk } = world;
    const desks = new Map(layout.desks.map(d => [d.id, d]));
    const seats = layout.desks.map(d => ({ x: d.seatX, y: d.seatY }));
    const subs = new Map();   // session id → person
    let staff = [], initialized = false;

    /**
     * The sub-agents the plugin sent (`list`: [{ sessionId, employeeId, title, provider, model, brand, running }]) and the staff:
     * those at work come in (or sit at once, the first time the office is drawn), those done leave, and everyone is placed again.
     */
    function sync(list, nextStaff, now) {
        staff = nextStaff ?? [];
        const employees = new Set(staff.map(e => e.sessionId));
        const running = (list ?? []).filter(s => s.running && employees.has(s.employeeId));
        // Those already in the office keep their place under the cap; the others come in the order the plugin saw them.
        const inside = s => subs.get(s.sessionId) && !subs.get(s.sessionId).leaving;
        const shown = new Map(), extra = new Map();
        for (const s of [...running.filter(inside), ...running.filter(s => !inside(s))]) {
            const count = [...shown.values()].filter(o => o.employeeId === s.employeeId).length;
            if (count < MAX_PER_EMPLOYEE) shown.set(s.sessionId, s);
            else extra.set(s.employeeId, (extra.get(s.employeeId) ?? 0) + 1);
        }
        for (const person of subs.values()) if (!shown.has(person.id) && !person.leaving) leave(person, now);
        for (const s of shown.values()) {
            const person = subs.get(s.sessionId);
            if (!person) enter(s, now);
            else {
                if (person.sub.brand !== s.brand || person.sub.provider !== s.provider) person.look = lookForSubAgent(s);
                person.sub = s;
                person.name = shortTitle(s);
                if (person.leaving) {
                    // Called again on its way out: it turns back.
                    person.leaving = false;
                    person.spot = null;
                }
            }
        }
        place(now);
        for (const person of world.people.values()) person.extraSubs = extra.get(person.id) ?? 0;
        initialized = true;
    }

    function enter(s, now) {
        const fresh = !initialized;
        const person = {
            id: s.sessionId, sub: s, name: shortTitle(s), look: lookForSubAgent(s), scale: 0.88,
            x: walk.street.x + rand(-0.4, 0.4), y: walk.street.y, dir: "up", walk: 0, path: [], pose: "stand", lift: 0, moving: false,
            blinkAt: now + rand(500, 4000), blinkUntil: 0, item: null, leaving: false, spot: null, fresh, greeted: fresh, phase: rand(0, 3),
        };
        subs.set(person.id, person);
    }

    // Done: up from the chair and out by the door, with a word if it was at work in the office.
    function leave(person, now) {
        const settled = person.spot && !person.path.length && !person.arrive;
        person.leaving = true;
        person.spot = null;
        if (settled && Math.random() < 0.6) world.say(person, pick(SUB_DONE), now, 2600);
        world.goTo(person, { x: walk.street.x + rand(-0.4, 0.4), y: walk.street.y, dir: "down" }, now);
    }

    // The place of each sub-agent in the office: a seat it has stays its own while it is free; the others take a free desk of their
    // employee's table, the nearest to the employee, else a place to stand beside the employee's desk.
    function place(now) {
        const held = new Set(staff.map(e => e.deskId));
        const deskOf = new Map(staff.map(e => [e.sessionId, desks.get(e.deskId)]));
        const active = [...subs.values()].filter(p => !p.leaving && deskOf.get(p.sub.employeeId));
        const taken = new Set();
        for (const p of active) {
            const id = p.spot?.deskId;
            if (!id) continue;
            if (held.has(id) || taken.has(id)) p.spot = null;   // an employee was hired to it
            else taken.add(id);
        }
        const standing = [];
        for (const p of active) if (p.spot?.stand) standing.push(p.spot);
        for (const p of active) {
            if (p.spot?.deskId) continue;
            const own = deskOf.get(p.sub.employeeId);
            const free = layout.desks
                .filter(d => d.table === own.table && d.id !== own.id && d.id !== "desk-lead" && !held.has(d.id) && !taken.has(d.id))
                .sort((a, b) => Math.hypot(a.seatX - own.seatX, a.seatY - own.seatY) - Math.hypot(b.seatX - own.seatX, b.seatY - own.seatY))[0];
            if (free) {
                taken.add(free.id);
                if (p.spot?.stand) standing.splice(standing.indexOf(p.spot), 1);
                setSpot(p, { x: free.seatX, y: free.seatY, dir: FACING[free.facing], pose: "type", lift: CHAIR_TOP - SEATED_HIP, deskId: free.id }, now);
            } else if (!p.spot) {
                const spot = standBeside(own, standing);
                standing.push(spot);
                setSpot(p, spot, now);
            }
        }
    }

    // A point beside a desk where nobody stands yet, off the chairs, turned to the desk.
    function standBeside(desk, standing) {
        const [lx, ly] = LOOK[FACING[desk.facing]];
        const cx = desk.x + desk.width / 2, cy = desk.y + desk.depth / 2;
        const clear = (x, y) => walk.isFree(x, y)
            && standing.every(s => Math.hypot(s.x - x, s.y - y) > 0.5)
            && seats.every(s => Math.hypot(s.x - x, s.y - y) > 0.45);
        for (const [along, back] of STANDS) {
            const x = desk.seatX - ly * along - lx * back, y = desk.seatY + lx * along - ly * back;
            if (clear(x, y)) return { x, y, dir: dirOf(cx - x, cy - y, FACING[desk.facing]), pose: "stand", lift: 0, stand: true };
        }
        const p = walk.freePoint({ x: desk.seatX - lx * 0.9, y: desk.seatY - ly * 0.9 });
        return { x: p.x, y: p.y, dir: FACING[desk.facing], pose: "stand", lift: 0, stand: true };
    }

    function setSpot(person, spot, now) {
        person.spot = spot;
        if (person.fresh) {
            // The office drawn for the first time: it is there already.
            person.fresh = false;
            Object.assign(person, { x: spot.x, y: spot.y, dir: spot.dir, pose: spot.pose, lift: spot.lift, path: [], arrive: null });
            return;
        }
        world.goTo(person, spot, now);
    }

    // At each frame, after the steps: one who stands points at its employee's screen now and then; one just arrived may say hello.
    function update(now) {
        for (const p of subs.values()) {
            if (p.leaving || !p.spot || p.path.length || p.arrive) continue;
            if (!p.greeted) {
                p.greeted = true;
                if (Math.random() < 0.5) world.say(p, pick(SUB_HELLO), now, 2600);
            }
            if (p.spot.stand) p.pose = Math.floor(now / 2600 + p.phase) % 3 === 0 ? "use" : "stand";
        }
    }

    // The desks sub-agents sit at, for their screens: desk id → "work" while it is seated there.
    function deskStates(states) {
        for (const p of subs.values()) {
            if (p.leaving || !p.spot?.deskId || p.path.length || p.arrive) continue;
            states.set(p.spot.deskId, "work");
        }
    }

    return { subs, sync, update, deskStates };
}
