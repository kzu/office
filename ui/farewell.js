// An employee who is fired does not just walk out: it goes to its desk and puts its things in a cardboard box (a mug, its plant,
// a picture), cries a little with the box in its arms, walks slowly to the front door with its head down, turns at the door to
// wave goodbye to the office (and a colleague or two wave back), then goes out to the street. It is an activity of activities.js,
// run one step after the other by sim.js like the others; at its end `gone` tells sim.js to take the person away.
//
// While it lasts the person is `leaving` (nobody asks it for anything: the boss, the cat, the talks), `sad` (its head down and a
// sad face, people.js) and walks at `speed`; `cryUntil` makes it cry (the face, and the tears sim.js drops) and `boxFill` is how
// many things are in the box.
import { FACING, dirOf } from "./places.js";
import { FIRED_BYE, FIRED_CRY, FIRED_PACK, FIRED_REPLY, pick } from "./phrases.js";

const SPEED = 1;            // meters per second: a slow walk (1.5 is the usual one, sim.js)
const PACK_ITEM = 1100;     // ms to put one thing in the box
const BOX_ITEMS = 3;        // what the box can hold (people.js draws them)
const LOOK = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
// Where to stand to pack, in the frame of the chair (see subagents.js): [along the desk, back from it], in meters.
const STANDS = [[0.75, 0.15], [-0.75, 0.15], [0, 0.6], [0.9, 0.55], [-0.9, 0.55]];

const rand = (a, b) => a + Math.random() * (b - a);

export function createFarewell(world) {
    const { layout, walk, life } = world;
    const desks = new Map(layout.desks.map(d => [d.id, d]));
    const seats = layout.desks.map(d => ({ x: d.seatX, y: d.seatY }));
    const middle = { x: layout.width / 2, y: layout.depth / 2 };

    /** Starts the farewell of an employee just fired. */
    function leave(p, now) {
        life.interrupt(p, now);
        Object.assign(p, { leaving: true, working: false, unread: false, sad: true, speed: SPEED, boxFill: 0, outing: false });
        const desk = desks.get(p.employee?.deskId);
        const pack = desk ? packSpot(desk) : null;
        const door = doorSpot();
        // At the door it turns to the office: toward the viewer when it can, so that its face shows.
        const back = { ...door, dir: middle.x > door.x + 0.5 ? "right" : "up" };
        let packStart = 0;
        life.start(p, life.act("farewell", [
            ...(pack ? [
                life.go(pack),
                life.wait(PACK_ITEM * (BOX_ITEMS + 0.6), {
                    pose: "pack",
                    start: (p, now) => {
                        packStart = now;
                        p.item = "box";
                        world.say(p, pick(FIRED_PACK), now, 2800);
                    },
                    tick: (p, now) => { p.boxFill = Math.min(BOX_ITEMS, Math.floor((now - packStart) / PACK_ITEM) + 1); },
                }),
            ] : [life.doo(p => { p.item = "box"; p.boxFill = BOX_ITEMS; })]),
            // A cry with the box in its arms, turned toward the viewer.
            life.wait(3600, {
                pose: "stand",
                lift: 0,
                start: (p, now) => {
                    p.boxFill = BOX_ITEMS;
                    p.dir = p.dir === "up" ? "down" : p.dir === "left" ? "right" : p.dir;
                    p.cryUntil = now + 3600;
                    world.say(p, pick(FIRED_CRY), now, 3000);
                },
            }),
            life.go(back),
            life.wait(2600, {
                pose: "wave",
                start: (p, now) => {
                    world.say(p, pick(FIRED_BYE), now, 2600);
                    replies(p, now);
                },
            }),
            life.go({ x: walk.street.x + rand(-0.3, 0.3), y: walk.street.y, dir: "down" }),
            life.doo(p => { p.gone = true; }),
        ], { interruptible: false }), now);
    }

    // A place beside the chair of a desk, off the other chairs, turned to the desk.
    function packSpot(desk) {
        const dir = FACING[desk.facing];
        const [lx, ly] = LOOK[dir];
        const cx = desk.x + desk.width / 2, cy = desk.y + desk.depth / 2;
        const clear = (x, y) => walk.isFree(x, y) && seats.every(s => Math.hypot(s.x - x, s.y - y) > 0.45);
        for (const [along, back] of STANDS) {
            const x = desk.seatX - ly * along - lx * back, y = desk.seatY + lx * along - ly * back;
            if (clear(x, y)) return { x, y, dir: dirOf(cx - x, cy - y, dir) };
        }
        const p = walk.freePoint({ x: desk.seatX - lx * 0.6, y: desk.seatY - ly * 0.6 });
        return { x: p.x, y: p.y, dir };
    }

    // Just inside the front door, where one turns to say goodbye.
    function doorSpot() {
        const p = walk.freePoint({ x: walk.street.x, y: layout.depth - 0.5 });
        return { x: p.x, y: p.y };
    }

    // One or two colleagues who are not busy wave back, and one says something.
    function replies(p, now) {
        const others = [...world.people.values()].filter(o => o !== p && !o.leaving && !o.working && !o.presenting && o.pose !== "lie");
        others.sort(() => Math.random() - 0.5);
        others.slice(0, 2).forEach((o, i) => {
            world.later(400 + i * 500, now => {
                if (o.leaving || o.working || o.presenting) return;
                o.waveUntil = now + 2200;
                if (i === 0) world.say(o, pick(FIRED_REPLY), now, 2400);
            }, now);
        });
    }

    return { leave };
}
