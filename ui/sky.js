// The time of day from the real clock, after trabajo: the colors of the sky by the hour, how dark the office is and how warm its
// light, what a window shows (the sky, the sun or the moon and stars, clouds, the city with its lit windows at night) and the light
// it throws on the floor, which fades at dusk and is gone at night. The windows and the light are baked with the scene (render.js
// bakes again when `key` changes); the dark veil and the glows are laid at each frame.
import { mix, rgba, seeded } from "./art.js";

const SKY_KEYS = [
    [0, "#0b1026", "#1c2541"],
    [5, "#141a3a", "#2a2f5a"],
    [6.2, "#5b4b8a", "#f29e6d"],
    [7.4, "#7ec8f0", "#d4eefc"],
    [12, "#5fb4ee", "#c3e7fb"],
    [17, "#76bde8", "#d8edf7"],
    [18.6, "#f08a5d", "#ffd08a"],
    [19.7, "#6a4c93", "#f2a07b"],
    [20.7, "#1c2148", "#3b3f74"],
    [24, "#0b1026", "#1c2541"],
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * The sky at a date: { key, hour, top, bottom, dark (0 day … 1 night), warm (0 … 1 at sunrise and sunset), sun and moon (their way
 * across the sky, 0 … 1, or -1 when down) }. The hour is rounded to two minutes: `key` changes no more often, and the bake with it.
 */
export function computeSky(date) {
    const h = Math.floor((date.getHours() + date.getMinutes() / 60) * 30) / 30;
    let k = 0;
    while (k < SKY_KEYS.length - 2 && h >= SKY_KEYS[k + 1][0]) k++;
    const [h0, t0, b0] = SKY_KEYS[k], [h1, t1, b1] = SKY_KEYS[k + 1];
    const u = clamp((h - h0) / (h1 - h0), 0, 1);
    return {
        key: h.toFixed(3),
        hour: h,
        top: mix(t0, t1, u),
        bottom: mix(b0, b1, u),
        dark: h < 5 ? 1 : h < 7 ? 1 - (h - 5) / 2 : h < 18.5 ? 0 : h < 21 ? (h - 18.5) / 2.5 : 1,
        warm: clamp(Math.max(1 - Math.abs(h - 6.8) / 1.1, 1 - Math.abs(h - 19) / 1.3), 0, 1),
        sun: h >= 6 && h <= 20 ? (h - 6) / 14 : -1,
        moon: h >= 19.5 ? (h - 19.5) / 10.5 : h < 6 ? (h + 4.5) / 10.5 : -1,
    };
}

/**
 * What a window of w × h centimeters shows, from its top left corner. `seed` makes its clouds, stars and city; `at` is where it
 * starts along its wall of `length` meters, to place the sun and the moon, which only the windows of one wall show (`celestial`).
 */
export function paintWindow(c, sky, { w, h, seed, at, length, celestial }) {
    const random = seeded(seed);
    const stars = Array.from({ length: Math.round(w * h / 900) }, () => [random() * w, random() * h * 0.6, 1.2 + random() * 1.8]);
    const clouds = Array.from({ length: 2 }, () => [random() * w, 14 + random() * 40, 0.7 + random() * 0.6]);
    const city = [];
    for (let x = 0; x < w;) {
        const bw = 22 + random() * 34, bh = 18 + random() * 50, lit = [];
        for (let y = h - bh + 6; y < h - 6; y += 11) for (let wx = x + 5; wx < x + bw - 6; wx += 10) if (random() < 0.35) lit.push([wx, y]);
        city.push([x, bw, bh, lit]);
        x += bw + random() * 6;
    }

    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.bottom);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    if (sky.dark > 0.05) {
        c.fillStyle = rgba("#ffffff", 0.8 * sky.dark);
        for (const [x, y, r] of stars) c.fillRect(x, y, r, r);
    }
    const across = u => (0.4 + u * (length - 0.8) - at) * 100;   // a place along the wall, in centimeters from this window
    if (celestial && sky.sun >= 0) {
        const x = across(sky.sun), y = h * 0.8 - Math.sin(sky.sun * Math.PI) * h * 0.62;
        c.fillStyle = rgba("#fff3b0", 0.35);
        ellipse(c, x, y, 22);
        c.fillStyle = mix("#fff3b0", "#ff9f43", sky.warm);
        ellipse(c, x, y, 13);
    }
    if (celestial && sky.moon >= 0) {
        const x = across(sky.moon), y = h * 0.7 - Math.sin(sky.moon * Math.PI) * h * 0.5;
        c.fillStyle = "rgba(241,241,230,0.25)";
        ellipse(c, x, y, 17);
        c.fillStyle = "#f1f1e6";
        ellipse(c, x, y, 11);
        c.fillStyle = sky.top;
        ellipse(c, x + 5, y - 3, 9.5);
    }
    c.fillStyle = mix("#ffffff", "#ffc6a0", sky.warm * 0.8);
    c.globalAlpha = 0.92 - sky.dark * 0.75;
    for (const [x, y, s] of clouds) {
        c.beginPath();
        c.ellipse(x, y, 38 * s, 14 * s, 0, 0, Math.PI * 2);
        c.ellipse(x - 22 * s, y + 2, 22 * s, 12 * s, 0, 0, Math.PI * 2);
        c.ellipse(x + 14 * s, y - 9 * s, 22 * s, 14 * s, 0, 0, Math.PI * 2);
        c.fill();
    }
    c.globalAlpha = 1;
    c.fillStyle = mix(mix("#a9bccf", "#7d6a8f", sky.warm), "#151a35", sky.dark);
    for (const [x, bw, bh] of city) c.fillRect(x, h - bh, bw, bh);
    if (sky.dark > 0.2) {
        c.fillStyle = rgba("#ffd166", sky.dark * 0.9);
        for (const [, , , lit] of city) for (const [x, y] of lit) c.fillRect(x, y, 4, 4);
    }
    // The glass: a streak of light across it.
    c.fillStyle = `rgba(255,255,255,${0.16 - sky.dark * 0.1})`;
    c.beginPath();
    c.moveTo(28, h); c.lineTo(80, 0); c.lineTo(112, 0); c.lineTo(60, h);
    c.fill();
}

const ellipse = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };

/**
 * The light a window of `w` centimeters throws on the floor, from the foot of its wall (v = 0) into the room: a band that fades,
 * slanted by where the sun is, warm at sunrise and sunset, gone at night. `slant` turns the slant for a window of the other wall.
 */
export function paintBeam(c, sky, w, slant = 1) {
    const a = (1 - sky.dark) * 0.3;   // stronger than trabajo's: this floor is lighter
    if (a < 0.01) return;
    const skew = sky.sun >= 0 ? (0.5 - sky.sun) * 260 * slant : 0;
    const length = 300 + Math.abs(skew) * 0.3;
    const color = sky.warm > 0.3 ? "255,186,120" : "255,247,215";
    const g = c.createLinearGradient(0, 0, 0, length);
    g.addColorStop(0, `rgba(${color},${a})`);
    g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(4, 0); c.lineTo(w - 4, 0); c.lineTo(w - 4 + skew, length); c.lineTo(4 + skew, length);
    c.fill();
}

/** How far a beam may reach, in meters from its window, on each side and into the room: the floor its drawing is kept to. */
export const BEAM_REACH = { side: 1.4, depth: 3.5 };
