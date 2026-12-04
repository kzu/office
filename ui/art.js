// The painting of the office that boxes cannot give, after the art of the trabajo project: planks, plants, lamps, a clock, screens
// with content, posters, books, a rug. Each function paints in the local coordinates of a plane the caller set (see `plane` in
// iso.js): centimeters on a wall (v down), on the floor or a top, or the pixels of the scene from the foot of an upright sprite.
// Nothing here depends on the scene: iso.js builds it and imports this.

const TAU = Math.PI * 2;

// A stable number for a string, and a stable sequence of numbers in [0, 1) from a seed, so that the look of the office does not
// change from one drawing to the next.
export function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
}

export function seeded(seed) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const channels = hex => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const toHex = rgb => `#${rgb.map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

// A color made lighter (amount > 0) or darker (amount < 0).
export function shade(hex, amount) {
    return toHex(channels(hex).map(c => (amount >= 0 ? c + (255 - c) * amount : c * (1 + amount))));
}

// The color between two others, `u` of the way.
export function mix(a, b, u) {
    const ca = channels(a), cb = channels(b);
    return toHex(ca.map((v, i) => v + (cb[i] - v) * u));
}

export const rgba = (hex, alpha) => `rgba(${channels(hex).join(",")},${alpha})`;

const ellipse = (c, x, y, rx, ry, rotation = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, rotation, 0, TAU); };
const circle = (c, x, y, r) => ellipse(c, x, y, r, r);
const roundRect = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const line = (c, x0, y0, x1, y1) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };

// What a painting would cast on the wall under it: the same shape, darker, down and to the right.
function dropShadow(c, x, y, w, h) {
    c.fillStyle = "rgba(60,40,20,0.18)";
    c.fillRect(x + 2, y + 3, w, h);
}

// ---- Floors: what lies on one tile of a room, in centimeters from its corner ---------------------------------------------------

// Planks along X a quarter of a meter wide, of random lengths, the joints staggered from row to row, with a grain. A row is the
// same on every tile it crosses (`seed` is the room's, `roomX` where its rows start), so the planks do not show the tiles.
export function woodTile(c, base, seed, roomX, x, y) {
    for (let i = 0; i < 4; i++) {
        const top = i * 25, random = seeded(seed + (y * 4 + i) * 7919);
        for (let p = roomX - random() * 1.5; p < x + 1;) {
            const length = 0.9 + random() * 0.9, tone = random(), at = random(), long = random(), across = random();
            const a = Math.max(p, x), b = Math.min(p + length, x + 1);
            if (b > a) {
                c.fillStyle = shade(base, (tone - 0.5) * 0.12);
                c.fillRect((a - x) * 100, top, (b - a) * 100, 25);
                const g0 = Math.max(a, p + 0.1 + at * 0.4), g1 = Math.min(b, p + 0.3 + at * 0.4 + long * 0.4);
                if (g1 > g0) {
                    c.fillStyle = "rgba(90,60,30,0.08)";
                    c.fillRect((g0 - x) * 100, top + 7 + across * 11, (g1 - g0) * 100, 1.5);
                }
                if (p >= x) {
                    c.fillStyle = "rgba(90,60,30,0.25)";
                    c.fillRect((p - x) * 100, top, 2, 25);
                }
            }
            p += length;
        }
        c.fillStyle = "rgba(90,60,30,0.2)";
        c.fillRect(0, top + 23.5, 100, 1.5);
    }
}

// The fleck of a carpet.
export function carpetTile(c, seed) {
    const random = seeded(seed);
    for (let i = 0; i < 36; i++) {
        c.fillStyle = random() < 0.5 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.06)";
        c.fillRect(random() * 97, random() * 97, 3, 3);
    }
}

// Square tiles of `size` centimeters in two colors, checkered across the room, and their grout.
export function ceramicTile(c, colors, grout, x, y, size) {
    const n = Math.round(100 / size);
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
            c.fillStyle = colors[(x * n + i + y * n + j) % 2];
            c.fillRect(i * size, j * size, size, size);
        }
    }
    c.fillStyle = grout;
    for (let i = 0; i < n; i++) {
        c.fillRect(i * size, 0, 1.5, 100);
        c.fillRect(0, i * size, 100, 1.5);
    }
}

// The shade along a back wall, `length` centimeters long, darker near the wall (v = 0).
export function wallShade(c, length) {
    const g = c.createLinearGradient(0, 0, 0, 90);
    g.addColorStop(0, "rgba(60,40,20,0.22)");
    g.addColorStop(1, "rgba(60,40,20,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, length, 90);
}

// A rug of w × h centimeters: rounded, a border line and a row of diamonds along it.
export function rug(c, w, h, color, border) {
    c.fillStyle = color;
    roundRect(c, 0, 0, w, h, 14);
    c.fill();
    c.strokeStyle = border;
    c.lineWidth = 4;
    roundRect(c, 10, 10, w - 20, h - 20, 9);
    c.stroke();
    c.fillStyle = rgba(border, 0.55);
    const along = w >= h, length = along ? w : h, mid = (along ? h : w) / 2;
    for (let p = 34; p < length - 30; p += 28) {
        c.beginPath();
        const diamond = along ? [[p, mid], [p + 9, mid - 11], [p + 18, mid], [p + 9, mid + 11]] : [[mid, p], [mid - 11, p + 9], [mid, p + 18], [mid + 11, p + 9]];
        diamond.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.fill();
    }
}

// ---- Upright sprites: pixels of the scene from the point of the floor or the top they stand on ---------------------------------

// A potted plant `s` times the size of trabajo's, of three kinds: a bush, a snake plant, a round one in flower.
export function plant(c, kind, s, pot) {
    c.fillStyle = "rgba(40,30,20,0.2)";
    ellipse(c, 2, 1, 13 * s, 4 * s);
    c.fill();
    c.scale(s, s);
    c.fillStyle = pot;
    c.beginPath();
    c.moveTo(-10, -16); c.lineTo(10, -16); c.lineTo(7.5, 0); c.lineTo(-7.5, 0);
    c.fill();
    c.fillStyle = "rgba(0,0,0,0.12)";
    c.beginPath();
    c.moveTo(2, -16); c.lineTo(10, -16); c.lineTo(7.5, 0); c.lineTo(1.5, 0);
    c.fill();
    c.fillStyle = shade(pot, -0.15);
    c.fillRect(-11, -18, 22, 4);
    c.fillStyle = "#5b3a29";
    ellipse(c, 0, -18, 9.5, 2);
    c.fill();
    c.translate(0, -18);
    if (kind === 0) {
        const colors = ["#2d6a4f", "#40916c", "#52b788"];
        for (let i = 0; i < 7; i++) {
            const a = -Math.PI / 2 + (i - 3) * 0.42;
            c.fillStyle = colors[i % 3];
            ellipse(c, Math.cos(a) * 10, Math.sin(a) * 10 - 3, 8, 4.5, a);
            c.fill();
        }
        c.fillStyle = "#74c69d";
        ellipse(c, 0, -14, 5, 7);
        c.fill();
    } else if (kind === 1) {
        for (const [tx, ty, a] of [[-6, -24, -0.25], [-2, -32, -0.05], [3, -28, 0.12], [7, -22, 0.3], [0, -20, 0]]) {
            c.fillStyle = "#2d6a4f";
            c.beginPath();
            c.moveTo(-3 + a * 4, 0);
            c.quadraticCurveTo(tx - 4, ty * 0.5, tx, ty);
            c.quadraticCurveTo(tx + 4, ty * 0.5, 3 + a * 4, 0);
            c.fill();
            c.strokeStyle = "#b5c99a";
            c.lineWidth = 0.8;
            c.beginPath();
            c.moveTo(-3 + a * 4, 0);
            c.quadraticCurveTo(tx - 4, ty * 0.5, tx, ty);
            c.stroke();
        }
    } else {
        const colors = ["#386641", "#6a994e", "#a7c957"];
        for (let i = 0; i < 9; i++) {
            const a = (i / 9) * TAU;
            c.fillStyle = colors[i % 3];
            circle(c, Math.cos(a) * 8, -10 + Math.sin(a) * 6, 6);
            c.fill();
        }
        c.fillStyle = "#a7c957";
        circle(c, 0, -12, 5);
        c.fill();
        c.fillStyle = "#ffafcc";
        circle(c, 4, -14, 2);
        c.fill();
        circle(c, -5, -9, 1.8);
        c.fill();
    }
}

// A floor lamp: a foot, a pole and a shade, lit (`on`) or not; the light it throws is the glow of render.js.
export function floorLamp(c, on) {
    c.scale(0.8, 0.8);
    c.fillStyle = "rgba(40,30,20,0.2)";
    ellipse(c, 2, 1, 10, 4.5);
    c.fill();
    c.fillStyle = "#3d405b";
    ellipse(c, 0, -1, 7, 3.4);
    c.fill();
    c.strokeStyle = "#3d405b";
    c.lineWidth = 2;
    line(c, 0, -1, 0, -64);
    c.fillStyle = on ? "#ffe8a3" : "#e9dcc4";
    c.beginPath();
    c.moveTo(-8, -82); c.lineTo(8, -82); c.lineTo(12, -62); c.lineTo(-12, -62);
    c.fill();
    c.fillStyle = "rgba(0,0,0,0.08)";
    c.beginPath();
    c.moveTo(2, -82); c.lineTo(8, -82); c.lineTo(12, -62); c.lineTo(3, -62);
    c.fill();
    if (on) {
        c.fillStyle = "rgba(255,220,130,0.45)";
        ellipse(c, 0, -61, 13, 3.5);
        c.fill();
    }
}

// The banker's lamp of the lead's desk.
export function deskLamp(c) {
    c.fillStyle = "#d4af37";
    c.fillRect(-1.5, -16, 3, 16);
    ellipse(c, 0, 0, 6, 2.2);
    c.fill();
    c.fillStyle = "#2d6a4f";
    roundRect(c, -11, -22, 22, 7, 3);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.18)";
    c.fillRect(-8, -21, 10, 1.5);
}

// What sits on a desk, one per desk: a small plant, a rubber duck, a photo, a pennant; or nothing.
export function deskItem(c, kind) {
    if (kind === 0) {
        c.fillStyle = "#e07a5f";
        c.fillRect(-5, -8, 10, 8);
        c.fillStyle = "#52b788";
        for (const a of [-0.6, 0, 0.6]) {
            ellipse(c, Math.sin(a) * 4, -12, 2.4, 5, a);
            c.fill();
        }
    } else if (kind === 1) {
        c.fillStyle = "#f4d35e";
        ellipse(c, 0, -4, 6, 4.5);
        c.fill();
        circle(c, 3, -10, 3.5);
        c.fill();
        c.fillStyle = "#f77f00";
        c.fillRect(6, -10, 3, 1.6);
        c.fillStyle = "#2b2220";
        c.fillRect(3.5, -11.5, 1.2, 1.2);
    } else if (kind === 2) {
        c.fillStyle = "#3d405b";
        c.fillRect(-7, -14, 14, 12);
        c.fillStyle = "#8ecae6";
        c.fillRect(-5, -12, 10, 8);
        c.fillStyle = "#52b788";
        c.fillRect(-5, -7, 10, 3);
        c.fillStyle = "#ffb703";
        circle(c, 1, -9, 2);
        c.fill();
    } else if (kind === 3) {
        c.fillStyle = "#264653";
        c.fillRect(-4, -2, 8, 3);
        c.strokeStyle = "#264653";
        c.lineWidth = 1.6;
        line(c, 0, -2, -2, -16);
        c.fillStyle = "#e9c46a";
        c.beginPath();
        c.moveTo(-8, -13); c.lineTo(2, -20); c.lineTo(4, -15);
        c.fill();
    }
}

// A trophy, on top of a bookshelf.
export function trophy(c) {
    c.fillStyle = "#f4c430";
    c.beginPath();
    c.moveTo(-6, -16); c.lineTo(6, -16); c.lineTo(3, -7); c.lineTo(-3, -7);
    c.fill();
    c.fillRect(-1.5, -7, 3, 4);
    c.fillStyle = "#b08d57";
    c.fillRect(-5, -3, 10, 3);
}

// The bottle of a water cooler, `w` × `h` pixels.
export function waterBottle(c, w, h) {
    c.fillStyle = "rgba(120,190,240,0.75)";
    roundRect(c, -w / 2, -h, w, h, w * 0.35);
    c.fill();
    c.fillStyle = "rgba(95,165,220,0.5)";
    c.fillRect(-w * 0.18, -h - 3, w * 0.36, 4);
    c.fillStyle = "rgba(255,255,255,0.5)";
    c.fillRect(-w * 0.3, -h * 0.85, w * 0.14, h * 0.65);
}

// A bowl of fruit, a vase of flowers, a laptop seen from the back: what sits on the tables of the kitchen and the meeting room.
export function fruitBowl(c) {
    c.fillStyle = "#e9c46a";
    ellipse(c, 0, -2, 10, 4.5);
    c.fill();
    for (const [dx, color] of [[-4, "#e63946"], [1, "#f4a261"], [5, "#80b918"]]) {
        c.fillStyle = color;
        circle(c, dx, -6, 3.4);
        c.fill();
    }
}

export function flowerVase(c) {
    c.fillStyle = "#8ecae6";
    c.fillRect(-3, -9, 6, 9);
    c.fillStyle = "rgba(255,255,255,0.35)";
    c.fillRect(-2, -8, 1.5, 6);
    c.fillStyle = "#52b788";
    c.fillRect(-0.5, -13, 1, 4);
    for (const [dx, dy, r, color] of [[-2, -12, 2.6, "#ef476f"], [3, -13, 2.4, "#ffd166"], [0, -15, 2.2, "#f4a261"]]) {
        c.fillStyle = color;
        circle(c, dx, dy, r);
        c.fill();
    }
}

export function faucet(c) {
    c.strokeStyle = "#8d99ae";
    c.lineWidth = 2.4;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(0, 0); c.lineTo(0, -10); c.lineTo(5, -8);
    c.stroke();
}

// ---- On a wall or a top: centimeters ------------------------------------------------------------------------------------------

// The face of a round wall clock of radius r centimeters, from the corner of its square; its hands are drawn at each frame.
export function clockFace(c, r) {
    c.translate(r, r);
    c.scale(r / 20, r / 20);
    c.fillStyle = "rgba(0,0,0,0.15)";
    circle(c, 2, 3, 20);
    c.fill();
    c.fillStyle = "#3d405b";
    circle(c, 0, 0, 20);
    c.fill();
    c.fillStyle = "#fffdf7";
    circle(c, 0, 0, 16.5);
    c.fill();
    c.strokeStyle = "#3d405b";
    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        c.lineWidth = i % 3 ? 1 : 2;
        line(c, Math.cos(a) * 13, Math.sin(a) * 13, Math.cos(a) * 15.5, Math.sin(a) * 15.5);
    }
}

// The hands of the clock at a date.
export function clockHands(c, r, date) {
    c.translate(r, r);
    c.scale(r / 20, r / 20);
    const s = date.getSeconds() + date.getMilliseconds() / 1000, m = date.getMinutes() + s / 60, h = (date.getHours() % 12) + m / 60;
    c.lineCap = "round";
    const hand = (v, length, width, color) => {
        const a = v * TAU - Math.PI / 2;
        c.strokeStyle = color;
        c.lineWidth = width;
        line(c, 0, 0, Math.cos(a) * length, Math.sin(a) * length);
    };
    hand(h / 12, 8, 2.6, "#2b2d42");
    hand(m / 60, 12, 1.8, "#2b2d42");
    hand(s / 60, 13.5, 0.9, "#e63946");
    c.fillStyle = "#e63946";
    circle(c, 0, 0, 1.8);
    c.fill();
}

// A screen of w × h centimeters. Off: dark, with a reflection.
export function screenOff(c, w, h) {
    c.fillStyle = "#151826";
    c.fillRect(0, 0, w, h);
    glare(c, w, h, 0.05);
}

const glare = (c, w, h, alpha) => {
    c.fillStyle = `rgba(255,255,255,${alpha})`;
    c.beginPath();
    c.moveTo(0, h); c.lineTo(w * 0.3, 0); c.lineTo(w * 0.46, 0); c.lineTo(w * 0.16, h);
    c.fill();
};

// On, at rest: one of a chart, a chat, a video or a page, by `seed`; `color` is that of the desk.
export function screenOn(c, w, h, seed, color) {
    c.save();
    c.scale(w / 50, h / 26);
    const v = seed % 4;
    if (v === 0) {
        c.fillStyle = "#f8f9fa";
        c.fillRect(0, 0, 50, 26);
        const random = seeded(seed);
        for (let i = 0; i < 6; i++) {
            const bh = 5 + random() * 15;
            c.fillStyle = i % 2 ? color : shade(color, 0.35);
            c.fillRect(4 + i * 7, 24 - bh, 5, bh);
        }
    } else if (v === 1) {
        c.fillStyle = "#eef2f7";
        c.fillRect(0, 0, 50, 26);
        for (let i = 0; i < 3; i++) {
            const left = i % 2 === 0;
            c.fillStyle = left ? "#d7dde5" : color;
            roundRect(c, left ? 3 : 25, 3 + i * 7.5, 22, 5, 2.5);
            c.fill();
        }
    } else if (v === 2) {
        c.fillStyle = "#ffe8d6";
        c.fillRect(0, 0, 50, 26);
        c.fillStyle = "#f4a259";
        circle(c, 25, 12, 6);
        c.fill();
        c.beginPath();
        c.moveTo(19, 9); c.lineTo(21, 3); c.lineTo(24, 7);
        c.moveTo(31, 9); c.lineTo(29, 3); c.lineTo(26, 7);
        c.fill();
        c.fillStyle = "#2b2220";
        c.fillRect(22, 11, 1.5, 1.5);
        c.fillRect(27, 11, 1.5, 1.5);
        c.fillStyle = "#ccc";
        c.fillRect(3, 22, 44, 2);
        c.fillStyle = "#e63946";
        c.fillRect(3, 22, 44 * (0.2 + (seed % 7) / 10), 2);
    } else {
        c.fillStyle = "#dfe4ea";
        c.fillRect(0, 0, 50, 26);
        c.fillStyle = "#ffffff";
        c.fillRect(10, 2, 30, 24);
        c.fillStyle = color;
        c.fillRect(13, 5, 14, 2);
        c.fillStyle = "#adb5bd";
        for (let i = 0; i < 5; i++) c.fillRect(13, 10 + i * 3, 24 - (i % 3) * 5, 1.2);
    }
    c.restore();
    glare(c, w, h, 0.08);
}

// At work: code that scrolls two lines a second at the time `t` (seconds), and a cursor that blinks.
export function screenCode(c, w, h, seed, color, t) {
    c.scale(w / 50, h / 26);
    c.fillStyle = "#1e2235";
    c.fillRect(0, 0, 50, 26);
    c.fillStyle = color;
    c.fillRect(0, 0, 50, 3);
    const scroll = Math.floor(t * 2.2), colors = ["#82aaff", "#c3e88d", "#f78c6c", "#c792ea", "#ffcb6b"];
    for (let l = 0; l < 5; l++) {
        const random = seeded((scroll + l + seed) * 7919);
        let x = 3 + Math.floor(random() * 3) * 3;
        const segments = 1 + Math.floor(random() * 3);
        for (let s = 0; s < segments && x < 46; s++) {
            const sw = Math.min(4 + random() * 10, 47 - x);
            c.fillStyle = colors[Math.floor(random() * colors.length)];
            c.fillRect(x, 6 + l * 4, sw, 2);
            x += sw + 2;
        }
        if (l === 4 && Math.sin(t * 8) > 0) {
            c.fillStyle = "#ffffff";
            c.fillRect(x, 5 + l * 4, 1.5, 3);
        }
    }
}

// The keys of a keyboard of w × h centimeters, along its longer side.
export function keys(c, w, h) {
    c.fillStyle = "#ced4da";
    const along = w >= h, length = along ? w : h, across = along ? h : w;
    for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 3; j++) {
            const a = 3 + i * (length - 6) / 12, b = 3 + j * (across - 5) / 3;
            const kw = (length - 6) / 12 - 1.2, kh = (across - 5) / 3 - 1.2;
            if (along) c.fillRect(a, b, kw, kh); else c.fillRect(b, a, kh, kw);
        }
    }
}

// A mouse, a few sheets and the grain of the wood: what lies flat on a desk of w × h centimeters. `mouse` and `papers` are where they
// lie, or null.
export function deskTop(c, w, h, mouse, papers) {
    c.fillStyle = "rgba(120,80,40,0.07)";
    for (const f of [0.2, 0.45, 0.75]) c.fillRect(6, h * f, w - 12, 1.2);
    if (papers) {
        for (let i = 0; i < 3; i++) {
            c.save();
            c.translate(papers[0] + i * 1.5, papers[1] + i * 1.5);
            c.rotate(-0.12 + i * 0.1);
            c.fillStyle = i % 2 ? "#f8f9fa" : "#e9ecef";
            c.fillRect(-15, -10, 30, 21);
            c.restore();
        }
        c.fillStyle = "#adb5bd";
        for (let i = 0; i < 4; i++) c.fillRect(papers[0] - 10, papers[1] - 5 + i * 4, 16 - (i % 2) * 5, 1.2);
    }
    if (mouse) {
        c.fillStyle = "#2b2d42";
        roundRect(c, mouse[0] - 5, mouse[1] - 7, 10, 14, 4);
        c.fill();
        c.fillStyle = "#f1f3f5";
        ellipse(c, mouse[0], mouse[1] - 2, 2, 3);
        c.fill();
    }
}

// The rows of a bookshelf front of w × h centimeters: dark backs, books of many widths and colors with a light band, now and then
// one that leans.
export function bookRows(c, w, rows, seed, colors) {
    const random = seeded(seed);
    for (const [top, height] of rows) {
        c.fillStyle = "#4a2e1c";
        c.fillRect(6, top, w - 12, height);
        const base = top + height;
        for (let x = 8; ;) {
            const bw = 4 + Math.floor(random() * 4) * 1.5, bh = height * (0.6 + random() * 0.32), color = colors[Math.floor(random() * colors.length)], lean = random() < 0.1;
            if (x + bw > w - 8) break;
            c.fillStyle = color;
            if (lean && x + bw + 6 < w - 8) {
                c.save();
                c.translate(x, base);
                c.rotate(0.22);
                c.fillRect(0, -bh, bw, bh);
                c.restore();
                x += bw + 6;
            } else {
                c.fillRect(x, base - bh, bw, bh);
                c.fillStyle = "rgba(255,255,255,0.25)";
                c.fillRect(x, base - bh + 3, bw, 1.5);
                x += bw + 0.6;
            }
        }
    }
}

// What the meeting has left on the whiteboard of w × h centimeters: a title, points, a chart and an arrow.
export function boardInk(c, w, h, seed) {
    const random = seeded(seed);
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = 2.2;
    c.strokeStyle = "#1d4ed8";
    const wave = (x, y, length) => {
        c.beginPath();
        c.moveTo(x, y);
        for (let u = 0; u <= length; u += 6) c.lineTo(x + u, y + Math.sin(u * 0.5 + random() * 0.8) * 1.6);
        c.stroke();
    };
    wave(18, 18, w * 0.35);
    c.strokeStyle = "#2b2d42";
    for (let i = 0; i < 4; i++) {
        c.fillStyle = "#2b2d42";
        circle(c, 22, 36 + i * 15, 1.8);
        c.fill();
        wave(30, 36 + i * 15, w * (0.18 + random() * 0.15));
    }
    // A chart: axes and a line that rises, and its target circled.
    const x0 = w * 0.6, y0 = h - 20, cw = w * 0.3, ch = h * 0.55;
    c.strokeStyle = "#2b2d42";
    c.beginPath();
    c.moveTo(x0, y0 - ch); c.lineTo(x0, y0); c.lineTo(x0 + cw, y0);
    c.stroke();
    c.strokeStyle = "#e63946";
    c.beginPath();
    c.moveTo(x0 + 4, y0 - 10);
    for (let i = 1; i <= 5; i++) c.lineTo(x0 + 4 + i * (cw - 10) / 5, y0 - 10 - (i + random() * 1.5) * (ch - 20) / 6.5);
    c.stroke();
    c.strokeStyle = "#2a9d8f";
    ellipse(c, x0 + cw - 6, y0 - ch + 8, 9, 7);
    c.stroke();
    c.beginPath();
    c.moveTo(w * 0.45, h * 0.3); c.lineTo(x0 - 8, h * 0.3);
    c.moveTo(x0 - 15, h * 0.3 - 5); c.lineTo(x0 - 8, h * 0.3); c.lineTo(x0 - 15, h * 0.3 + 5);
    c.stroke();
}

// The screen of the meeting room, w × h centimeters: its frame and the goals of the quarter as a chart.
export function meetingScreen(c, w, h, font) {
    dropShadow(c, 0, 0, w, h);
    c.fillStyle = "#1f2133";
    roundRect(c, 0, 0, w, h, 3);
    c.fill();
    c.fillStyle = "#26304d";
    c.fillRect(4, 4, w - 8, h - 8);
    c.fillStyle = "#f4d35e";
    c.font = `800 9px ${font}`;
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText("Objetivos Q4", 10, 14);
    [16, 24, 20, 32, 38].forEach((b, i) => {
        c.fillStyle = ["#06d6a0", "#118ab2", "#ef476f", "#ffd166", "#8338ec"][i];
        const bw = (w - 30) / 5 - 6;
        c.fillRect(14 + i * (bw + 6), h - 8 - b * (h - 30) / 40, bw, b * (h - 30) / 40);
    });
    glare(c, w, h, 0.06);
}

// The screen of the meeting room during a presentation (present.js), w × h centimeters: the title while the people come in, then
// the slide (`wall.slide`: its heading, its figure, its bullets, its quote or its code, as much as fits) and its number. Text this
// small on a wall reads poorly: the panel of the office (slides.js) shows the same slide flat.
export function slideScreen(c, w, h, wall, font) {
    dropShadow(c, 0, 0, w, h);
    c.fillStyle = "#1f2133";
    roundRect(c, 0, 0, w, h, 3);
    c.fill();
    c.fillStyle = "#26304d";
    c.fillRect(4, 4, w - 8, h - 8);
    c.textBaseline = "alphabetic";
    c.textAlign = "left";
    const plain = text => String(text ?? "").replace(/\*\*|`/g, "");
    const slide = wall.slide, left = 10, width = w - 20;
    if (!slide) {
        c.fillStyle = "#f4d35e";
        c.textAlign = "center";
        c.font = `800 11px ${font}`;
        const lines = wrapText(c, plain(wall.title), width).slice(0, 3);
        lines.forEach((l, i) => c.fillText(l, w / 2, h / 2 - (lines.length - 1) * 7 + i * 14));
        c.fillStyle = "#06d6a0";
        c.fillRect(w / 2 - 18, h / 2 + lines.length * 7 + 2, 36, 2);
    } else {
        c.fillStyle = "#f4d35e";
        c.font = `800 9px ${font}`;
        c.fillText(clipText(c, plain(slide.heading), width), left, 16);
        c.fillStyle = "#06d6a0";
        c.fillRect(left, 20, 24, 1.6);
        let y = 30;
        if (slide.big) {
            c.fillStyle = "#ffffff";
            c.font = `900 18px ${font}`;
            c.fillText(clipText(c, plain(slide.big), width * 0.5), left, y + 13);
            c.fillStyle = "#c9d4ea";
            c.font = `600 5.5px ${font}`;
            const caption = wrapText(c, plain(slide.caption), width * 0.45).slice(0, 3);
            caption.forEach((l, i) => c.fillText(l, left + width * 0.52, y + 4 + i * 6.5));
            y += 21;
        }
        c.font = `500 5.6px ${font}`;
        for (const bullet of slide.bullets ?? []) {
            if (y > h - 14) break;
            c.fillStyle = "#06d6a0";
            c.fillRect(left, y - 3, 2.2, 2.2);
            c.fillStyle = "#e9eef8";
            c.fillText(clipText(c, plain(bullet), width - 6), left + 5, y);
            y += 7.5;
        }
        if (slide.quote && y <= h - 14) {
            c.fillStyle = "#f4d35e";
            c.fillRect(left, y - 5, 1.4, 7);
            c.fillStyle = "#c9d4ea";
            c.font = `italic 500 5.6px ${font}`;
            c.fillText(clipText(c, plain(slide.quote), width - 6), left + 5, y);
            y += 8;
        }
        if (slide.code && y <= h - 18) {
            const lines = slide.code.split("\n").slice(0, Math.max(1, Math.floor((h - 12 - y) / 6)));
            c.fillStyle = "#151827";
            c.fillRect(left, y - 5, width, lines.length * 6 + 3);
            c.fillStyle = "#8ef0c6";
            c.font = `500 4.6px ui-monospace, Consolas, monospace`;
            lines.forEach((l, i) => c.fillText(clipText(c, l, width - 4), left + 2, y + i * 6));
        }
        c.fillStyle = "rgba(233,238,248,0.6)";
        c.font = `700 5px ${font}`;
        c.textAlign = "right";
        c.fillText(`${wall.index + 1} / ${wall.count}`, w - 9, h - 8);
    }
    glare(c, w, h, 0.05);
}

// A text cut to `max` wide, with an ellipsis.
function clipText(c, text, max) {
    if (c.measureText(text).width <= max) return text;
    let cut = text;
    while (cut.length > 1 && c.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}…`;
}

// The words of a text in lines `max` wide.
function wrapText(c, text, max) {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && c.measureText(next).width > max) {
            lines.push(line);
            line = word;
        } else line = next;
    }
    if (line) lines.push(line);
    return lines;
}

// A poster of w × h centimeters: a mountain and a cheer.
export function poster(c, w, h, font) {
    dropShadow(c, 0, 0, w, h);
    c.fillStyle = "#e07a5f";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#fff4e6";
    c.fillRect(4, 4, w - 8, h - 8);
    c.fillStyle = "#e07a5f";
    c.beginPath();
    c.moveTo(w * 0.18, h * 0.66); c.lineTo(w * 0.5, h * 0.22); c.lineTo(w * 0.82, h * 0.66);
    c.fill();
    c.fillStyle = "#fff4e6";
    c.beginPath();
    c.moveTo(w * 0.42, h * 0.33); c.lineTo(w * 0.5, h * 0.22); c.lineTo(w * 0.58, h * 0.33);
    c.fill();
    c.fillStyle = "#3d405b";
    c.font = `800 ${Math.round(h * 0.15)}px ${font}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("¡TÚ PUEDES!", w / 2, h * 0.82);
}

// A framed picture of w × h centimeters, by `seed`: a diploma, the employee of the month, or a print of a sun over the hills.
export function framed(c, w, h, seed, font) {
    dropShadow(c, 0, 0, w, h);
    const v = seed % 3;
    c.fillStyle = v === 0 ? "#b08d57" : v === 1 ? "#8a6a3a" : "#3d405b";
    c.fillRect(0, 0, w, h);
    if (v === 0) {
        c.fillStyle = "#fffdf5";
        c.fillRect(4, 4, w - 8, h - 8);
        c.fillStyle = "#c9b48a";
        for (let i = 0; i < 4; i++) c.fillRect(10, 10 + i * (h - 24) / 4, (w - 20) * (i % 2 ? 0.7 : 1), 2);
        c.fillStyle = "#e63946";
        circle(c, w - 12, h - 11, 4);
        c.fill();
    } else if (v === 1) {
        c.fillStyle = "#e9f1f7";
        c.fillRect(4, 4, w - 8, h - 8);
        c.fillStyle = "#8d99ae";
        roundRect(c, w / 2 - 10, 9, 20, 16, 3);
        c.fill();
        c.fillStyle = "#06d6a0";
        circle(c, w / 2 - 4, 17, 2);
        c.fill();
        circle(c, w / 2 + 4, 17, 2);
        c.fill();
        c.fillStyle = "#3d405b";
        c.font = `700 ${Math.max(4, Math.round(h * 0.1))}px ${font}`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText("EMPLEADO DEL MES", w / 2, h - 10);
    } else {
        c.fillStyle = "#ffe8d6";
        c.fillRect(4, 4, w - 8, h - 8);
        c.fillStyle = "#d97757";
        circle(c, w / 2, h * 0.45, Math.min(w, h) * 0.17);
        c.fill();
        c.fillStyle = "#52b788";
        c.fillRect(4, h * 0.62, w - 8, h * 0.38 - 4);
    }
}

// The front of a coffee machine of w × h centimeters: the panel, the spout over its tray and the light that says it is on (green) or
// brewing (`brewing`, red).
export function coffeeFront(c, w, h, brewing) {
    c.fillStyle = "#1e2028";
    c.fillRect(w * 0.18, h * 0.22, w * 0.64, h * 0.62);
    c.fillStyle = "#9aa0a6";
    c.fillRect(w * 0.42, h * 0.22, w * 0.16, h * 0.1);
    c.fillStyle = "#4a4e5a";
    c.fillRect(w * 0.22, h * 0.78, w * 0.56, h * 0.06);
    c.fillStyle = "#118ab2";
    c.fillRect(w * 0.12, h * 0.06, w * 0.3, h * 0.1);
    c.fillStyle = brewing ? "#ef476f" : "#06d6a0";
    c.fillRect(w * 0.8, h * 0.07, w * 0.08, h * 0.08);
}

// The cup under the spout while the machine brews, and the coffee that drips at the time `t`.
export function coffeeCup(c, w, h, t) {
    c.fillStyle = "#fdfdfd";
    c.fillRect(w * 0.38, h * 0.56, w * 0.24, h * 0.22);
    c.fillStyle = "#6f4e37";
    c.fillRect(w * 0.48, h * 0.34 + ((t * 40) % 6) / 26 * h, w * 0.04, h * 0.08);
    c.fillStyle = Math.sin(t * 10) > 0 ? "#ef476f" : "#7a1f33";
    c.fillRect(w * 0.8, h * 0.07, w * 0.08, h * 0.08);
}

// The front of a microwave of w × h centimeters: its dark window and its clock.
export function microwaveFront(c, w, h, font) {
    c.fillStyle = "#2b2d42";
    c.fillRect(w * 0.08, h * 0.15, w * 0.6, h * 0.7);
    c.fillStyle = "rgba(255,255,255,0.08)";
    c.fillRect(w * 0.12, h * 0.2, w * 0.15, h * 0.6);
    c.fillStyle = "#1e2028";
    c.fillRect(w * 0.74, h * 0.15, w * 0.2, h * 0.2);
    c.fillStyle = "#06d6a0";
    c.font = `700 ${Math.round(h * 0.16)}px ${font}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("12:00", w * 0.84, h * 0.26);
    c.fillStyle = "#adb5bd";
    for (let i = 0; i < 3; i++) c.fillRect(w * 0.76, h * (0.45 + i * 0.13), w * 0.16, h * 0.07);
}

// Two magazines left on a low table of w × h centimeters.
export function magazines(c, w, h) {
    for (const [x, y, angle, cover, band] of [[0.3, 0.45, -0.2, "#8ecae6", "#ffb703"], [0.62, 0.5, 0.15, "#f4a261", "#264653"]]) {
        c.save();
        c.translate(w * x, h * y);
        c.rotate(angle);
        c.fillStyle = cover;
        c.fillRect(-14, -10, 28, 20);
        c.fillStyle = band;
        c.fillRect(-11, -7, 22, 5);
        c.restore();
    }
}

// A sink set in a top, w × h centimeters.
export function sink(c, w, h) {
    c.fillStyle = "#b7c0c7";
    roundRect(c, 0, 0, w, h, 6);
    c.fill();
    c.fillStyle = "#d4dbe0";
    roundRect(c, 4, 4, w - 8, h - 8, 5);
    c.fill();
    c.fillStyle = "#8d99ae";
    circle(c, w / 2, h / 2, 2.5);
    c.fill();
}
