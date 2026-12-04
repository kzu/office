// The robot vacuum, after the one of the trabajo project: it waits on its dock, goes out to clean in straight lines that turn away
// from what is in the way, and finds its way back to the dock. A click makes it spin. Positions are meters of the world.
import { plane, project } from "./iso.js";

const SPEED = 0.75;    // meters per second, cleaning
const BACK = 0.8;      // on its way back to the dock
const R = 17;          // its radius, in centimeters

const rand = (a, b) => a + Math.random() * (b - a);

export function createVacuum(world, now) {
    const { walk, places, layout } = world;
    const dock = places.dock;
    if (!dock) return null;
    const v = { x: dock.x, y: dock.y, angle: dock.angle, state: "dock", until: now + rand(20000, 40000), path: [], spinUntil: 0 };
    // Its floor: the rooms, not the street.
    const free = (x, y) => y < layout.depth - 0.25 && walk.isFree(x, y);

    v.update = (dt, now) => {
        if (now < v.spinUntil) {
            v.angle += dt * 14;
            return;
        }
        if (v.state === "dock") {
            if (now > v.until) Object.assign(v, { state: "clean", until: now + rand(25000, 40000), angle: dock.angle + rand(-0.6, 0.6) });
            return;
        }
        if (v.state === "clean") {
            const ax = v.x + Math.cos(v.angle) * 0.3, ay = v.y + Math.sin(v.angle) * 0.3;
            if (!free(ax, ay)) v.angle += rand(1.6, 3.6);
            else {
                v.x += Math.cos(v.angle) * SPEED * dt;
                v.y += Math.sin(v.angle) * SPEED * dt;
            }
            if (now > v.until) Object.assign(v, { state: "return", path: walk.findPath(v, dock) });
            return;
        }
        if (!v.path.length) {
            Object.assign(v, { state: "dock", x: dock.x, y: dock.y, angle: dock.angle, until: now + rand(40000, 70000) });
            return;
        }
        const target = v.path[0];
        const dx = target.x - v.x, dy = target.y - v.y, d = Math.hypot(dx, dy), move = BACK * dt;
        if (d <= move) {
            v.x = target.x;
            v.y = target.y;
            v.path.shift();
        } else {
            v.x += dx / d * move;
            v.y += dy / d * move;
            v.angle = Math.atan2(dy, dx);
        }
    };

    // A click: a spin and a beep. On its dock, it goes out once it stops.
    v.spin = now => {
        v.spinUntil = now + 1400;
        if (v.state === "dock") v.until = now + 1400;
        world.note("bip bup 🤖", [v.x, v.y, 0.3], now, 1800);
    };
    return v;
}

/** The actor of the robot vacuum (render.js): a disc on the floor, painted on the floor's plane. */
export function vacuumActor(v, now) {
    const t = now / 1000, active = v.state !== "dock";
    const [x, y] = project(v.x, v.y);
    return {
        vacuum: v,
        box: { x0: v.x - 0.18, x1: v.x + 0.18, y0: v.y - 0.18, y1: v.y + 0.18, z0: 0, z1: 0.09 },
        rect: { minX: x - 14, maxX: x + 14, minY: y - 11, maxY: y + 8 },
        depth: v.x + v.y,
        draw: c => {
            const disc = (z, r, color) => {
                c.save();
                c.transform(...plane("top", v.x, v.y, z));
                c.fillStyle = color;
                c.beginPath();
                c.arc(0, 0, r, 0, Math.PI * 2);
                c.fill();
                c.restore();
            };
            disc(0, R + 2, "rgba(0,0,0,.2)");
            for (const z of [0.01, 0.03, 0.05]) disc(z, R, "#3d405b");
            c.save();
            c.transform(...plane("top", v.x, v.y, 0.07));
            c.fillStyle = "#565b7a";
            c.beginPath(); c.arc(0, 0, R - 0.5, 0, Math.PI * 2); c.fill();
            c.fillStyle = "#8d99ae";
            c.beginPath(); c.arc(0, 0, 6, 0, Math.PI * 2); c.fill();
            const on = active ? Math.sin(t * 6) > 0 : Math.sin(t * 1.5) > 0.6;
            c.fillStyle = on ? (active ? "#06d6a0" : "#ffd166") : "#2b2d42";
            c.beginPath(); c.arc(Math.cos(v.angle) * 11, Math.sin(v.angle) * 11, 2.4, 0, Math.PI * 2); c.fill();
            c.restore();
            if (active) {
                // The side brushes, turning.
                c.save();
                c.transform(...plane("top", v.x, v.y, 0.005));
                c.strokeStyle = "rgba(255,255,255,.55)";
                c.lineWidth = 1.5;
                const a = t * 14;
                for (const s of [-1, 1]) {
                    const bx = Math.cos(v.angle + s * 0.7) * R, by = Math.sin(v.angle + s * 0.7) * R;
                    c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + Math.cos(a * s) * 5, by + Math.sin(a * s) * 5); c.stroke();
                }
                c.restore();
            }
        },
    };
}
