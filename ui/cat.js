// Michi, the cat of the office, after the one of the trabajo project: it wanders, sits, sleeps in its bed, jumps on the desk of an
// employee (on the keyboard of one at work, preferably), rides the robot vacuum when it passes by, and lets itself be petted by
// the employees (activities.js) and the boss (use.js). Positions are meters of the world; `lift` raises it onto a desk or the
// vacuum.
import { project } from "./iso.js";
import { CAT, pick } from "./phrases.js";

const SPEED = 0.95;       // meters per second
const SCALE = 1.3;        // the drawing of trabajo, at the size of this office
const DESK_TOP = 0.74;    // see iso.js
const RIDE = 0.09;        // the top of the robot vacuum

const rand = (a, b) => a + Math.random() * (b - a);
const chance = p => Math.random() < p;

export function createCat(world, now) {
    const { walk, places, fx } = world;
    const start = places.bed ?? places.stands[0] ?? { x: walk.street.x, y: walk.street.y - 2 };
    const cat = {
        x: start.x, y: start.y, lift: places.bed ? 0.15 : 0, path: [], state: places.bed ? "sleep" : "sit", until: now + rand(5000, 15000), face: 1, walk: 0,
        happyUntil: 0, jumpAt: -1e9, waitFor: null, target: null, rideCooldown: 0, bubble: null, zAt: 0,
    };

    // The desk of an employee where the cat jumps: a corner of the top, by the keyboard, away from the mug.
    const onDesk = desk => ({
        n: [desk.x + desk.width - 0.35, desk.y + desk.depth - 0.45], s: [desk.x + 0.35, desk.y + 0.45],
        w: [desk.x + desk.width - 0.45, desk.y + desk.depth - 0.35], e: [desk.x + 0.45, desk.y + 0.35],
    }[desk.facing] ?? [desk.x + desk.width / 2, desk.y + desk.depth / 2]);

    function goTo(point, target, now) {
        cat.state = "walk";
        cat.target = target;
        cat.path = walk.findPath(cat, point);
        cat.lift = 0;
        if (!cat.path.length) arrived(now);
    }

    function arrived(now) {
        const target = cat.target;
        cat.target = null;
        if (target === "bed" && places.bed) {
            // On the cushion: the top of the bed's box (iso.js), so that the bed is drawn under it.
            Object.assign(cat, { state: "sleep", x: places.bed.x, y: places.bed.y, lift: 0.15, until: now + rand(15000, 30000) });
            return;
        }
        const owner = target?.deskOf && world.people.get(target.deskOf);
        if (owner && !owner.leaving) {
            const desk = world.layout.desks.find(d => d.id === owner.employee.deskId);
            const [x, y] = onDesk(desk);
            Object.assign(cat, { state: "desk", desk, x, y, lift: DESK_TOP, jumpAt: now, until: now + rand(7000, 12000) });
            if (owner.working) world.say(owner, "¡Michi, no! 😅", now, 2500);
            return;
        }
        cat.state = "sit";
        cat.until = now + rand(3000, 7000);
    }

    function update(dt, now) {
        const vacuum = world.vacuum;
        if (cat.state === "ride") {
            cat.x = vacuum.x;
            cat.y = vacuum.y;
            cat.lift = RIDE;
            if (now > cat.until || vacuum.state !== "clean") hopOff(now, 0.4);
            return;
        }
        if (cat.path.length) {
            const target = cat.path[0];
            const dx = target.x - cat.x, dy = target.y - cat.y, d = Math.hypot(dx, dy), move = SPEED * dt;
            if (d <= move) {
                cat.x = target.x;
                cat.y = target.y;
                cat.path.shift();
            } else {
                cat.x += dx / d * move;
                cat.y += dy / d * move;
            }
            if (Math.abs(dx - dy) > 0.01) cat.face = dx - dy > 0 ? 1 : -1;   // to the right or the left of the screen
            cat.walk += dt * 9;
            if (!cat.path.length) arrived(now);
            return;
        }
        if (cat.state === "sleep" && now > cat.zAt) {
            cat.zAt = now + 2500;
            const [x, y] = project(cat.x, cat.y, cat.lift);
            fx.add({ kind: "z", x: x + 8, y: y - 16, vx: 4, vy: -12, max: 1.8, size: 7 });
        }
        // A ride on the robot vacuum when it passes by, now and then.
        if (vacuum?.state === "clean" && cat.state !== "wait" && cat.state !== "desk" && now > cat.rideCooldown && Math.hypot(vacuum.x - cat.x, vacuum.y - cat.y) < 0.8) {
            cat.rideCooldown = now + 30000;
            if (chance(0.5)) {
                Object.assign(cat, { state: "ride", jumpAt: now, until: now + rand(6000, 10000) });
                return;
            }
        }
        if (cat.state === "wait" && cat.waitFor) {
            if (now > cat.until) cat.waitFor = null;
            else return;
        }
        if (now < cat.until) return;
        if (cat.state === "desk") hopOff(now, 0.55);
        const r = Math.random();
        const staff = [...world.people.values()].filter(p => !p.leaving);
        if (r < 0.35 && places.stands.length) {
            const s = pick(places.stands);
            goTo({ x: s.x + rand(-0.4, 0.4), y: s.y + rand(-0.4, 0.4) }, null, now);
        } else if (r < 0.55 && places.bed) goTo(places.bed, "bed", now);
        else if (r < 0.72 && staff.length) {
            const owner = staff.find(p => p.working && chance(0.6)) ?? pick(staff);
            const beside = walk.freePoint({ x: owner.desk.x + 0.45, y: owner.desk.y });
            goTo(beside, { deskOf: owner.id }, now);
        } else {
            cat.state = "sit";
            cat.until = now + rand(3000, 8000);
        }
    }

    // Down from a desk or the vacuum, to the floor beside it.
    function hopOff(now, gap) {
        const p = walk.freePoint({ x: cat.x + gap, y: cat.y });
        Object.assign(cat, { state: "sit", x: p.x, y: p.y, lift: 0, jumpAt: now, until: now + rand(2000, 4000), desk: null });
    }

    // ---- What the others do with the cat ----

    // An employee who comes to pet it: the cat waits for it, unless it is busy elsewhere.
    cat.hold = (p, now) => {
        if (cat.state === "ride" || cat.state === "desk" || cat.waitFor || cat.target === "bed") return false;
        Object.assign(cat, { waitFor: p.id, path: [], state: "wait", until: now + 20000 });
        return true;
    };
    cat.pet = (now, p) => {
        cat.happyUntil = now + 3500;
        cat.face = project(p.x, p.y)[0] > project(cat.x, cat.y)[0] ? 1 : -1;
    };
    cat.let = (p, now) => {
        if (cat.waitFor !== p.id) return;
        Object.assign(cat, { waitFor: null, state: "sit", until: now + rand(1500, 4000) });
    };
    // The boss pets it: it jumps, purrs, and hearts rise.
    cat.petByBoss = now => {
        cat.happyUntil = now + 2500;
        cat.jumpAt = now;
        if (cat.state === "sleep") Object.assign(cat, { state: "sit", until: now + rand(3000, 6000) });
        cat.bubble = { text: pick(CAT), born: now, until: now + 2000 };
        const [x, y] = cat.head();
        fx.hearts(x, y, 4);
    };
    // The point of the scene above its head.
    cat.head = () => {
        const [x, y] = project(cat.x, cat.y, cat.lift);
        return [x, y - 22 * SCALE];
    };
    cat.update = update;
    return cat;
}

/** The actor of the cat (render.js): drawn among the furniture, and clicked to pet it. */
export function catActor(cat, now) {
    const [x, y] = project(cat.x, cat.y, cat.lift);
    const jumpT = (now - cat.jumpAt) / 400;
    return {
        cat,
        box: { x0: cat.x - 0.22, x1: cat.x + 0.22, y0: cat.y - 0.22, y1: cat.y + 0.22, z0: cat.lift, z1: cat.lift + 0.4 },
        rect: { minX: x - 16 * SCALE, maxX: x + 16 * SCALE, minY: y - 27 * SCALE, maxY: y + 4 * SCALE },
        bounds: { minX: x - 22 * SCALE, maxX: x + 22 * SCALE, minY: y - 40 * SCALE, maxY: y + 6 * SCALE },
        depth: cat.x + cat.y,
        draw: c => {
            c.translate(x, y);
            c.scale(SCALE, SCALE);
            drawCat(c, cat.face, now / 1000, {
                moving: cat.path.length > 0, walk: cat.walk, sleeping: cat.state === "sleep", sitting: cat.state !== "walk" && cat.state !== "sleep",
                happy: now < cat.happyUntil, jump: jumpT < 1 ? Math.sin(jumpT * Math.PI) * 10 : 0,
            });
        },
    };
}

// The cat of trabajo, sitting, walking or asleep, at (0, 0); `face` 1 looks to the right of the screen, -1 to the left.
function drawCat(c, face, t, st) {
    const fur = "#f4a259", dark = "#d4823a";
    const circle = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };
    const ell = (x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };
    const ears = (hx, hy) => {
        c.fillStyle = fur;
        c.beginPath();
        c.moveTo(hx - 4, hy - 3); c.lineTo(hx - 3, hy - 9); c.lineTo(hx, hy - 5);
        c.moveTo(hx + 1, hy - 5); c.lineTo(hx + 4, hy - 9); c.lineTo(hx + 5, hy - 2.5);
        c.fill();
        c.fillStyle = "#f7c4a5";
        c.beginPath();
        c.moveTo(hx + 2, hy - 5); c.lineTo(hx + 3.8, hy - 7.6); c.lineTo(hx + 4.2, hy - 4);
        c.fill();
    };
    c.fillStyle = "rgba(40,30,20,.2)";
    ell(0, 0.5, 11, 3);
    c.fill();
    c.translate(0, -st.jump);
    c.scale(face, 1);
    c.lineCap = "round";
    if (st.sleeping) {
        c.fillStyle = fur;
        ell(0, -5, 11, 6.5);
        c.fill();
        c.strokeStyle = dark;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, -5, 8, Math.PI * 1.1, Math.PI * 1.5);
        c.stroke();
        // The tail wrapped around.
        c.strokeStyle = fur;
        c.lineWidth = 3.4;
        c.beginPath();
        c.arc(0, -4, 10, 0.1 * Math.PI, 0.8 * Math.PI);
        c.stroke();
        c.fillStyle = fur;
        circle(7, -6, 5.2);
        c.fill();
        ears(7, -6);
        c.strokeStyle = "#3b2a20";
        c.lineWidth = 1;
        c.beginPath();
        c.arc(8.5, -5.5, 1.3, 0.1 * Math.PI, 0.9 * Math.PI);
        c.stroke();
        return;
    }
    const sw = st.moving ? Math.sin(st.walk) * 2.5 : 0;
    c.strokeStyle = fur;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-8, st.sitting ? -3 : -8);
    c.quadraticCurveTo(-16, -10 + Math.sin(t * 2.5) * 3, -13 + Math.sin(t * 2) * 3, -19);
    c.stroke();
    c.fillStyle = fur;
    if (st.sitting) {
        ell(-1, -6, 8, 6.5);
        c.fill();
        c.fillStyle = dark;
        c.fillRect(-5, -11, 2, 4);
        c.fillRect(-1, -12, 2, 4);
        c.fillStyle = fur;
        c.fillRect(2, -3, 3, 3);
        c.fillRect(5, -3, 3, 3);
    } else {
        c.fillStyle = dark;
        c.fillRect(-7 + sw, -4, 2.6, 4);
        c.fillRect(4 - sw, -4, 2.6, 4);
        c.fillStyle = fur;
        c.fillRect(-5 - sw, -4, 2.6, 4);
        c.fillRect(6 + sw, -4, 2.6, 4);
        ell(0, -7, 10, 4.8);
        c.fill();
        c.fillStyle = dark;
        c.fillRect(-4, -11.5, 2, 4);
        c.fillRect(0, -11.8, 2, 4);
    }
    c.fillStyle = fur;
    const hx = st.sitting ? 5 : 9, hy = st.sitting ? -15 : -12;
    circle(hx, hy, 5.6);
    c.fill();
    ears(hx, hy);
    c.fillStyle = "#2b2220";
    if (st.happy) {
        c.strokeStyle = "#2b2220";
        c.lineWidth = 1;
        c.beginPath();
        c.arc(hx + 2.5, hy, 1.2, Math.PI, 0);
        c.stroke();
    } else {
        ell(hx + 2.6, hy - 0.4, 1, 1.4);
        c.fill();
    }
    c.fillStyle = "#e5989b";
    circle(hx + 5, hy + 1.6, 1);
    c.fill();
}
