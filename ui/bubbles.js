// What is written over the office, at the same size on the screen at every zoom, after the overlays of the trabajo project: the
// speech bubbles of the people and the cat, the notes a thing shows when it is used (the hour of the clock, what is in the
// fridge), the typing dots of an employee at work, the "!" of an employee whose chat has an answer not read yet, the count of its
// sub-agents at work the office does not show, and the prompt of what the boss can use with E. Drawn after the name tags, in CSS pixels (render.js, `overlay.after`).
import { project } from "./iso.js";

const TAG = 24;          // the name tag above a head (render.js): its height and the gap under it
const SUB_TAG = 18;      // the same for the smaller tag of a sub-agent
const WRAP = 165;        // the widest line of a bubble
const LINE = 15;

/**
 * `drawn` is what drawFrame returns (the actors with their rectangles on the screen); `sim` gives the people, the notes and the
 * target of the boss; `size` is the canvas in CSS pixels.
 */
export function drawOverlays(c, drawn, toScreen, font, sim, now, size) {
    const t = now / 1000;
    const bounds = { x0: 6, y0: 6, x1: size.width - 6, y1: size.height - 6 };
    const fit = b => {
        b.x = Math.min(Math.max(b.x, bounds.x0), Math.max(bounds.x0, bounds.x1 - b.w));
        b.y = Math.min(Math.max(b.y, bounds.y0), Math.max(bounds.y0, bounds.y1 - b.h));
    };
    const requests = [];
    for (const entry of drawn) {
        const x = (entry.minX + entry.maxX) / 2;
        const person = entry.person, cat = entry.actor.cat;
        if (person) {
            // The boss has no name tag: his bubble sits on his head. A sub-agent's tag is smaller.
            const top = person.boss ? entry.minY - 2 : entry.minY - (person.sub ? SUB_TAG : TAG) - 2;
            const talking = person.bubble && now < person.bubble.until;
            if (talking) requests.push({ ax: x, ay: top, b: person.bubble });
            else if (person.working) dots(c, x, top - 2, t, person.look.badge?.color ?? "#8d99ae");
            c.font = `700 11px ${font}`;
            const tagEnd = x + (c.measureText(person.name ?? "").width + 30) / 2;
            if (person.unread) unread(c, tagEnd + 8, entry.minY - 15, t, font);
            if (person.extraSubs > 0) more(c, tagEnd + (person.unread ? 26 : 4), entry.minY - 15, person.extraSubs, font);
        } else if (cat?.bubble && now < cat.bubble.until) requests.push({ ax: x, ay: entry.minY, b: cat.bubble });
    }
    for (const note of sim.notes) {
        const [sx, sy] = toScreen(...project(...note.at));
        requests.push({ ax: sx, ay: sy, b: note });
    }
    const target = sim.target;
    if (target) {
        const [sx, sy] = toScreen(...project(...(target.promptAt ?? target.at)));
        prompt(c, sx, sy - 6, target.label, font, fit);
    }

    // The lowest speaker keeps its place, the others go above it.
    c.font = `500 12.5px ${font}`;
    const placed = [];
    const laid = requests.sort((a, b) => b.ay - a.ay).map(r => {
        if (!r.b.lines) {
            r.b.lines = wrap(c, r.b.text);
            r.b.w = Math.max(...r.b.lines.map(l => c.measureText(l).width));
        }
        const w = Math.max(28, r.b.w + 18), h = r.b.lines.length * LINE + 9;
        const box = { x: r.ax - w / 2, y: r.ay - 8 - h, w, h };
        fit(box);
        for (let i = 0; i < 8; i++) {
            const hit = placed.find(o => overlaps(box, o, 4));
            if (!hit) break;
            const up = hit.y - h - 4;
            if (up >= bounds.y0) box.y = up;
            else {
                const right = hit.x + hit.w + 4;
                box.x = right + w <= bounds.x1 ? right : hit.x - w - 4;
                fit(box);
            }
        }
        placed.push(box);
        return { r, box };
    });
    for (const { r, box } of laid) bubble(c, r.ax, r.ay, box, r.b, now, font);
}

const overlaps = (a, b, pad) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

// The words of a text in lines of WRAP pixels at most, five lines at most.
function wrap(c, text) {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && c.measureText(next).width > WRAP) {
            lines.push(line);
            line = word;
        } else line = next;
    }
    if (line) lines.push(line);
    return lines.slice(0, 5);
}

// A bubble laid at `box`, its tail toward (ax, ay); it pops in and fades out.
function bubble(c, ax, ay, box, b, now, font) {
    const { x, y, w, h } = box;
    const age = now - b.born, left = b.until - now;
    const pop = age < 200 ? backOut(age / 200) : 1;
    const tx = Math.min(Math.max(ax, x + 10), x + w - 10);
    c.save();
    c.globalAlpha = left < 250 ? Math.max(0, left / 250) : 1;
    c.translate(tx, y + h);
    c.scale(pop, pop);
    c.translate(-tx, -(y + h));
    c.fillStyle = "rgba(0,0,0,.18)";
    c.beginPath();
    c.roundRect(x + 1, y + 2, w, h, 9);
    c.fill();
    c.fillStyle = "#fff";
    c.beginPath();
    c.moveTo(tx - 5, y + h - 1);
    c.lineTo(ax, Math.max(ay, y + h + 4));
    c.lineTo(tx + 5, y + h - 1);
    c.fill();
    c.beginPath();
    c.roundRect(x, y, w, h, 9);
    c.fill();
    c.strokeStyle = "rgba(61,64,91,.22)";
    c.lineWidth = 1;
    c.stroke();
    c.fillStyle = "#2b2d42";
    c.font = `500 12.5px ${font}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    b.lines.forEach((l, i) => c.fillText(l, x + w / 2, y + 4.5 + LINE * (i + 0.5)));
    c.restore();
}

const backOut = u => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2;

// The "!" of an answer not read yet: a red dot that bounces, with a ring that spreads.
function unread(c, x, y, t, font) {
    const by = y - Math.abs(Math.sin(t * 4)) * 4, ring = (t * 1.5) % 1;
    c.strokeStyle = `rgba(230,57,70,${0.5 - ring * 0.5})`;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, by, 8 + ring * 6, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "#e63946";
    c.beginPath();
    c.arc(x, by, 8, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#fff";
    c.font = `900 11px ${font}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("!", x, by + 0.5);
}

// "+2": the sub-agents of an employee at work past those the office shows (subagents.js), in a dark pill after its name tag.
function more(c, x, y, count, font) {
    c.font = `700 10px ${font}`;
    const text = `+${count}`, w = c.measureText(text).width + 10, h = 15;
    c.fillStyle = "rgba(43,45,66,.85)";
    c.beginPath();
    c.roundRect(x, y - h / 2, w, h, h / 2);
    c.fill();
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, x + w / 2, y + 0.5);
}

// The dots of an employee at work, in the color of its badge, in a small pill above its name.
function dots(c, x, bottom, t, color) {
    const w = 32, y = bottom - 22;
    c.fillStyle = "rgba(0,0,0,.15)";
    c.beginPath();
    c.roundRect(x - w / 2 + 1, y + 2, w, 17, 8.5);
    c.fill();
    c.fillStyle = "#fff";
    c.beginPath();
    c.roundRect(x - w / 2, y, w, 17, 8.5);
    c.fill();
    c.beginPath();
    c.moveTo(x - 4, y + 16);
    c.lineTo(x, y + 22);
    c.lineTo(x + 4, y + 16);
    c.fill();
    c.fillStyle = color;
    for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc(x - 6 + i * 6, y + 8.5 - Math.abs(Math.sin(t * 6 - i * 0.7)) * 2.5, 2.1, 0, Math.PI * 2);
        c.fill();
    }
}

// "E · Prepararse un café": what the boss can use now, above it.
function prompt(c, x, y, label, font, fit) {
    c.font = `700 11px ${font}`;
    const w = c.measureText(label).width + 30, h = 18;
    const box = { x: x - w / 2, y: y - h, w, h };
    fit(box);
    c.fillStyle = "rgba(20,24,38,.88)";
    c.beginPath();
    c.roundRect(box.x, box.y, w, h, h / 2);
    c.fill();
    c.fillStyle = "#ffd166";
    c.beginPath();
    c.roundRect(box.x + 3, box.y + 2.5, 15, h - 5, 3);
    c.fill();
    c.fillStyle = "#22223b";
    c.font = `900 10px ${font}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("E", box.x + 10.5, box.y + h / 2 + 0.5);
    c.fillStyle = "#fff";
    c.font = `700 11px ${font}`;
    c.textAlign = "left";
    c.fillText(label, box.x + 22, box.y + h / 2 + 0.5);
}
