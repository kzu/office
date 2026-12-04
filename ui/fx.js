// Particles, after those of the trabajo project: the steam of a coffee, the z's of a nap, hearts, notes, sparks, drops of water,
// leaves, bubbles of the water cooler and the confetti of a cheer. They live in the coordinates of the scene (pixels at a zoom of
// 1, see iso.js) and are drawn over everything in one pass at each frame (render.js, `overlay.fx`): no actor, no redraw of the
// scene under them. Their number is capped, the oldest going first.
import { project } from "./iso.js";

const MAX = 160;
const CONFETTI = ["#ef476f", "#ffd166", "#06d6a0", "#118ab2", "#8338ec", "#ff8fab", "#f77f00"];
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

export function createFx() {
    const list = [];

    /** A particle at (x, y) of the scene: { kind, x, y, vx, vy (pixels per second), g (gravity), max (seconds), size, color, text }. */
    function add(p) {
        if (list.length >= MAX) list.shift();
        list.push({ vx: 0, vy: 0, life: 0, max: 1, size: 3, color: "#fff", rot: Math.random() * 6, vr: 0, g: 0, ...p });
    }

    // The point of the scene of a point of the world, in meters.
    const at = (x, y, z = 0) => project(x, y, z);

    function hearts(x, y, n = 4) {
        for (let i = 0; i < n; i++) add({ kind: "heart", x: x + rand(-8, 8), y, vx: rand(-12, 12), vy: rand(-40, -25), max: rand(1, 1.6), size: rand(9, 13), color: i % 2 ? "#ff4d6d" : "#ff8fa3" });
    }

    function sparkle(x, y, n = 6, color = "#ffd166") {
        for (let i = 0; i < n; i++) {
            const a = rand(0, TAU);
            add({ kind: "spark", x, y, vx: Math.cos(a) * rand(20, 60), vy: Math.sin(a) * rand(20, 60) - 10, max: rand(0.6, 1.1), size: rand(7, 11), color });
        }
    }

    function confetti(x, y, n = 18) {
        for (let i = 0; i < n; i++) {
            const a = rand(-Math.PI, 0), v = rand(60, 160);
            add({ kind: "confetti", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, max: rand(1.2, 2), size: rand(2, 3.4), color: CONFETTI[i % CONFETTI.length], vr: rand(-12, 12), g: 240 });
        }
    }

    function update(dt) {
        let w = 0;
        for (let i = 0; i < list.length; i++) {
            const p = list[i];
            p.life += dt;
            if (p.life >= p.max) continue;
            p.vy += p.g * dt;
            if (p.kind === "confetti") {
                p.vx *= 1 - 1.5 * dt;
                p.vy = Math.min(p.vy, 70);
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.rot += p.vr * dt;
            list[w++] = p;
        }
        list.length = w;
    }

    // Drawn in the coordinates of the scene; `font` is the family of the texts (z, hearts, notes, sparks).
    function draw(c, font) {
        if (!list.length) return;
        c.textAlign = "center";
        c.textBaseline = "middle";
        for (const p of list) {
            const u = p.life / p.max, fade = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
            c.globalAlpha = fade;
            c.fillStyle = p.color;
            switch (p.kind) {
                case "confetti":
                    c.beginPath();
                    c.ellipse(p.x, p.y, p.size, p.size * Math.abs(Math.cos(p.rot)) * 0.6 + 0.4, p.rot * 0.5, 0, TAU);
                    c.fill();
                    break;
                case "steam":
                    c.globalAlpha = fade * 0.5 * (1 - u * 0.5);
                    c.fillStyle = "#ffffff";
                    c.beginPath();
                    c.arc(p.x + Math.sin(p.life * 6 + p.rot) * 2, p.y, p.size * (0.6 + u), 0, TAU);
                    c.fill();
                    break;
                case "z":
                    c.fillStyle = "#5c6bc0";
                    c.font = `800 ${Math.round(p.size + u * 6)}px ${font}`;
                    c.fillText("z", p.x + Math.sin(p.life * 3) * 4, p.y);
                    break;
                case "heart":
                    c.font = `${Math.round(p.size)}px ${font}`;
                    c.fillText("♥", p.x + Math.sin(p.life * 5) * 3, p.y);
                    break;
                case "note":
                    c.font = `700 ${Math.round(p.size)}px ${font}`;
                    c.fillText(p.text ?? "♪", p.x + Math.sin(p.life * 4 + p.rot) * 5, p.y);
                    break;
                case "spark":
                    c.font = `${Math.round(p.size * (1 - u * 0.5))}px ${font}`;
                    c.fillText("✦", p.x, p.y);
                    break;
                case "drop":
                    c.fillStyle = "#4cc9f0";
                    c.beginPath();
                    c.ellipse(p.x, p.y, 1.3, 2.2, 0, 0, TAU);
                    c.fill();
                    break;
                case "leaf":
                    c.beginPath();
                    c.ellipse(p.x, p.y, 3, 1.6, p.rot, 0, TAU);
                    c.fill();
                    break;
                case "bubble":
                    c.strokeStyle = "rgba(120,190,240,.9)";
                    c.lineWidth = 1;
                    c.beginPath();
                    c.arc(p.x, p.y, p.size, 0, TAU);
                    c.stroke();
                    break;
                case "crumb":
                    c.fillRect(p.x, p.y, 1.6, 1.6);
                    break;
            }
        }
        c.globalAlpha = 1;
    }

    return { list, add, at, hearts, sparkle, confetti, update, draw };
}
