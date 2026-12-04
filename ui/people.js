// The people of the office: chibi characters drawn with canvas paths, after the characters of the trabajo project — isometric 3/4
// views, a walk cycle, poses, hair styles, glasses, a tie and a badge.
//
// A character is drawn with its feet at (0, 0) of the context, in screen pixels at a zoom of 1. Its direction is a direction of the
// world: "right" is +X (lower right of the screen), "down" is +Y (lower left), "up" is −Y and "left" is −X. Facing right or down, it
// shows its front; facing up or left, its back. The ones that point to the left of the screen are mirrored.

const TAU = Math.PI * 2;

// ---- Colors -------------------------------------------------------------------------------------------------------------------

const SKINS = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffdbac"];
const HAIRS = ["#2c1b10", "#4a2c1a", "#a0522d", "#e6c35c", "#1a1a1a", "#b0b0b0", "#c0392b"];
const PANTS = ["#2f3e46", "#3d405b", "#4a4e69", "#5c4d3c", "#264653", "#33415c"];
const SHOES = ["#3a3a48", "#6b4f3a", "#2b2d42", "#8d99ae"];
const SHIRTS = ["#e07a5f", "#2a9d8f", "#e9c46a", "#3a86ff", "#8338ec", "#ef476f", "#06d6a0", "#f4a261"];
export const HAIR_STYLES = 8;

// The shirt and the badge of an employee, by the provider of its model: the colors of the brands where there is one.
const PROVIDER_COLORS = {
    claude: "#d97757", codex: "#10a37f", openai: "#10a37f", copilot: "#24292f", cursor: "#8b5cf6",
    "grok-build": "#1d1d1f", grok: "#1d1d1f", gemini: "#4285f4", "antigravity-acp": "#4285f4",
};

// The boss: dark suit, red tie, a gold star on the badge.
export const BOSS_LOOK = {
    shirt: "#22223b", skin: "#e0ac69", hair: "#1a1a1a", pants: "#22223b", shoes: "#111111",
    hairStyle: 7, glasses: false, tie: "#e63946", badge: { letter: "★", color: "#d4af37" },
};

export function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
}

// The shirt of the brand of a provider, null for one without: what the hiring form shows before the chat exists.
export const brandShirt = provider => PROVIDER_COLORS[provider] ?? null;

// The look of an employee, the same at every drawing: derived from the id of its chat, its shirt and badge from its provider.
export function lookFor(employee) {
    const h = hash(employee.sessionId);
    const color = PROVIDER_COLORS[employee.provider] ?? SHIRTS[h % SHIRTS.length];
    return {
        shirt: color,
        skin: SKINS[(h >>> 3) % SKINS.length],
        hair: HAIRS[(h >>> 5) % HAIRS.length],
        hairStyle: h % HAIR_STYLES,
        glasses: (h >>> 4) % 4 === 0,
        pants: PANTS[(h >>> 7) % PANTS.length],
        shoes: SHOES[(h >>> 11) % SHOES.length],
        badge: { letter: (employee.provider?.[0] ?? "?").toUpperCase(), color: shade(color, color === "#1d1d1f" ? 0.25 : 0) },
    };
}

// The makers of the models (the brands of ui/model-chip.js), as the sub-agents wear them: a color and a mark, a sign where the
// maker has a well known one (the spark of Claude, the star of Gemini), else its letter.
const BRANDS = {
    anthropic: { color: "#d97757", mark: "spark" },
    openai: { color: "#10a37f", letter: "O" },
    google: { color: "#4285f4", mark: "star" },
    xai: { color: "#1d1d1f", letter: "X" },
    mistral: { color: "#fa520f", letter: "M" },
    deepseek: { color: "#4d6bfe", letter: "D" },
    meta: { color: "#0866ff", letter: "M" },
};
// The maker of the models of a provider of CodeAlta: for a sub-agent whose brand the plugin has not read yet.
const PROVIDER_BRANDS = { claude: "anthropic", anthropic: "anthropic", codex: "openai", openai: "openai", gemini: "google", "antigravity-acp": "google", grok: "xai", "grok-build": "xai", mistral: "mistral" };
const CAP_HAIRS = [0, 2, 3, 4, 7];   // the styles a cap fits on: no bun, no afro, no spikes through it

/** The brand of a sub-agent ({ brand, provider } of plugin.cs) as a badge: { letter, mark?, color }. */
export function brandBadge(sub) {
    const id = sub.brand ?? PROVIDER_BRANDS[sub.provider] ?? sub.provider ?? "?";
    const known = BRANDS[id];
    return known ? { letter: known.letter ?? "", mark: known.mark, color: known.color } : { letter: id[0].toUpperCase(), color: SHIRTS[hash(id) % SHIRTS.length] };
}

// The look of a sub-agent: a T-shirt and a cap in the color of the maker of its model, its mark on both, and the rest from its session.
export function lookForSubAgent(sub) {
    const h = hash(sub.sessionId);
    const badge = brandBadge(sub);
    return {
        shirt: badge.color, tee: true, logo: badge, cap: { color: badge.color, badge },
        skin: SKINS[(h >>> 3) % SKINS.length],
        hair: HAIRS[(h >>> 5) % HAIRS.length],
        hairStyle: CAP_HAIRS[h % CAP_HAIRS.length],
        glasses: (h >>> 4) % 5 === 0,
        pants: PANTS[(h >>> 7) % PANTS.length],
        shoes: SHOES[(h >>> 11) % SHOES.length],
        badge,
    };
}

/**
 * A badge: a disc of its color with its mark or letter in white, centered at (x, y) with the radius `r`. `flip` is true where the
 * drawing is mirrored, so that a letter still reads.
 */
export function drawBadge(c, badge, x, y, r, flip = false) {
    c.fillStyle = badge.color;
    circle(c, x, y, r);
    c.fill();
    c.save();
    c.translate(x, y);
    if (flip) c.scale(-1, 1);
    c.fillStyle = c.strokeStyle = "#fff";
    if (badge.mark === "spark") {
        // Eight rays from the middle.
        c.lineWidth = r * 0.24;
        c.lineCap = "round";
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4 + Math.PI / 8;
            line(c, Math.cos(a) * r * 0.18, Math.sin(a) * r * 0.18, Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66);
        }
    } else if (badge.mark === "star") {
        // Four points with curved sides.
        const o = r * 0.68, i = r * 0.1;
        c.beginPath();
        c.moveTo(0, -o);
        c.quadraticCurveTo(i, -i, o, 0);
        c.quadraticCurveTo(i, i, 0, o);
        c.quadraticCurveTo(-i, i, -o, 0);
        c.quadraticCurveTo(-i, -i, 0, -o);
        c.fill();
    } else {
        c.font = `bold ${(r * 1.6).toFixed(1)}px system-ui, sans-serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(badge.letter, 0, r * 0.07);
    }
    c.restore();
}

// ---- Helpers ------------------------------------------------------------------------------------------------------------------

function rgb(hex) {
    let h = hex.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h.slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// A color mixed toward white (amount > 0) or black (amount < 0).
export function shade(hex, amount) {
    const [r, g, b] = rgb(hex);
    const to = amount < 0 ? 0 : 255, t = Math.abs(amount);
    const m = c => Math.round(c + (to - c) * t);
    return `rgb(${m(r)},${m(g)},${m(b)})`;
}

const circle = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
const ell = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); };
const line = (c, x1, y1, x2, y2) => { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

// ---- Drawing -----------------------------------------------------------------------------------------------------------------

const SEATED = ["sit", "sitDesk", "type", "read"];
const R = 11;   // head radius

// The height of a character above its feet, in screen pixels at a zoom of 1 and its scale 1: for the box it takes in the scene.
export const HEIGHT = 50;

/**
 * Draws a character with its feet at (x, y). `st` is { dir, pose, moving, walk (the phase of the walk cycle), t (seconds),
 * talking, blink, happy, item (what it holds: "cup", "book", "apple", "can", "box" or null), lie (for the pose "lie": the angle on
 * the screen of the axis it lies along, its head toward the back), sad (its head bowed and a sad face), crying (eyes shut, tears and
 * a sob), fill (how many things the box holds, 0 to 3), clapping (both hands up, in any pose) }. The box is carried in both arms, or under one arm while it waves or packs
 * (the pose "pack": the other hand goes from the desk to the box).
 */
export function drawCharacter(c, x, y, look, st) {
    if (st.pose === "lie" && !st.moving) {
        // Lying on its back along an axis of the world, asleep: the standing figure turned, its head up the axis.
        const a = st.lie ?? Math.atan2(1, 2);
        c.fillStyle = "rgba(40,30,20,.18)";
        ell(c, x, y + 3, 26, 7, a);
        c.fill();
        c.save();
        c.translate(x + Math.cos(a) * 20, y + Math.sin(a) * 20 - 6);
        c.rotate(a - Math.PI / 2);
        body(c, look, { ...st, pose: "stand", dir: "right", asleep: true, talking: false, item: null });
        c.restore();
        return;
    }
    const t = st.t;
    const pose = st.moving ? "walk" : st.pose;
    let dx = 0, dy = 0;
    if (pose === "walk") dy = -Math.abs(Math.sin(st.walk)) * 1.8;
    else if (pose === "dance") {
        dy = -Math.abs(Math.sin(t * 7)) * 5;
        dx = Math.sin(t * 3.5) * 3;
    } else if (pose === "cheer") dy = -Math.abs(Math.sin(t * 8)) * 10;
    else if (st.crying && pose !== "walk") dy = -Math.abs(Math.sin(t * 9)) * 1.4;   // a sob
    // The shadow on the ground, smaller when hopping.
    c.fillStyle = "rgba(40,30,20,.24)";
    ell(c, x, y + 0.5, 12 + dy * 0.25, 5.5 + dy * 0.1);
    c.fill();
    c.save();
    c.translate(x + dx, y + dy);
    body(c, look, st);
    c.restore();
}

function body(c, look, st) {
    const t = st.t;
    const pose = st.moving ? "walk" : st.pose;
    const front = st.dir === "down" || st.dir === "right";
    const flip = st.dir === "down" || st.dir === "left";
    if (flip) c.scale(-1, 1);
    const seated = !st.moving && SEATED.includes(st.pose);
    const drop = seated ? 7 : pose === "crouch" ? 9 : 0;
    const hipY = -12 + drop;
    const torsoTop = -27 + drop;
    const torsoBot = -11 + drop;
    const headY = -38 + drop + (pose === "crouch" ? 1 : 0) + (st.sad ? 2.5 : 0);   // a sad head hangs
    const tw = 8.6;
    const T = front ? 2.6 : 0;   // the 3/4 turn: the face looks to the right of the drawing before it is mirrored
    const sleeve = shade(look.shirt, -0.14);
    const walkSwing = pose === "walk" ? Math.sin(st.walk) : 0;
    c.lineCap = "round";
    c.lineJoin = "round";

    // ---- The hands for the pose ----
    let hl = [-(tw + 2), torsoBot - 1 - walkSwing * 2];
    let hr = [tw + 2, torsoBot - 1 + walkSwing * 2];
    let armsUp = false;
    let armsForward = false;   // seen from the back, the hands forward: typing at a desk
    // A box: in both arms in front of the body, or under the left arm while the other hand waves or packs.
    const boxed = st.item === "box";
    const boxUnder = boxed && (pose === "wave" || pose === "pack");
    const box = !boxed ? null : boxUnder
        ? { x: -9, y: torsoBot - 9, w: 13, h: 9 }
        : { x: front ? T * 0.4 : 0, y: torsoBot - 9, w: 20, h: 11 };
    if (boxed && !boxUnder) {
        hl = [box.x - box.w / 2 + 0.5, box.y + 4 + walkSwing * 0.6];
        hr = [box.x + box.w / 2 - 0.5, box.y + 4 - walkSwing * 0.6];
        armsForward = !front;
    } else if (boxUnder) hl = [box.x - 3, box.y + 3];
    if (!boxed || boxUnder) switch (pose) {
        case "stretch":
            hl = [-6, headY - 15];
            hr = [6, headY - 15];
            armsUp = true;
            break;
        case "cheer": {
            const w = Math.sin(t * 16) * 2;
            hl = [-14, headY - 9 + w];
            hr = [14, headY - 9 - w];
            armsUp = true;
            break;
        }
        case "dance": {
            const w = Math.sin(t * 7) * 9;
            hl = [-14, torsoTop - 2 + w];
            hr = [14, torsoTop - 2 - w];
            armsUp = true;
            break;
        }
        case "wave":
            hr = [14, headY - 6 + Math.sin(t * 12) * 3];
            armsUp = true;
            break;
        case "point":
            // At a screen higher than the head, ahead and to the right of the drawing (present.js turns the presenter to it).
            hr = [16, headY - 5 + Math.sin(t * 2.4) * 1.5];
            armsUp = true;
            break;
        case "use":
            if (!front) {
                hr = [7 + Math.sin(t * 5) * 4, headY - 4 + Math.cos(t * 7) * 3];
                armsUp = true;
            } else hr = [tw + 4, torsoTop + 2];
            break;
        case "type":
        case "sitDesk":
            if (!front) {
                const tap = pose === "type" ? 1.6 : 0;
                hl = [-8, torsoTop - 5 - Math.abs(Math.sin(t * 19)) * tap];
                hr = [10, torsoTop - 5 - Math.abs(Math.sin(t * 17 + 1)) * tap];
                armsForward = true;
            } else {
                hl = [-4, torsoBot - 3];
                hr = [6, torsoBot - 3];
            }
            break;
        case "sit":
            hl = [-6, torsoBot - 2];
            hr = [6, torsoBot - 2];
            break;
        case "read":
            hl = [-3, torsoTop + 9];
            hr = [5, torsoTop + 9];
            break;
        case "drink":
            hr = front ? [3 + T, headY + 7] : [tw + 1, torsoTop + 4];
            break;
        case "water":
            if (!front) {
                hr = [tw + 3, torsoTop - 4];
                armsUp = true;
            } else hr = [tw + 5, torsoTop + 7];
            break;
        case "crouch":
            hl = [-6, -4];
            hr = [7, -4];
            break;
        case "pack": {
            // From the desk to the box under the other arm, and back.
            const u = (Math.sin(t * 4) + 1) / 2;
            const reach = front ? [tw + 6, torsoTop + 1] : [7, headY - 2];
            const to = box ? [box.x + 2, box.y - 1] : [-4, torsoBot - 4];
            hr = [reach[0] + (to[0] - reach[0]) * u, reach[1] + (to[1] - reach[1]) * u];
            armsUp = !front;
            break;
        }
    }
    // Applause, in any pose, seated too: both hands up, meeting and parting.
    if (st.clapping && !boxed) {
        const open = Math.abs(Math.sin(t * 13)) * 5;
        hl = [-2 - open, headY - 6];
        hr = [2 + open, headY - 6];
        armsUp = true;
    }
    if (st.talking && !armsUp && !armsForward && !boxed && pose !== "walk") {
        hr = seated ? [tw + 4, torsoTop + 1 + Math.sin(t * 6) * 3] : [tw + 5, torsoTop + 3 + Math.sin(t * 6) * 4];
    }

    const shoulderL = [-(tw - 1), torsoTop + 4];
    const shoulderR = [tw - 1, torsoTop + 4];
    const arm = (s, h) => {
        if (!h) return;
        c.lineWidth = 4.6;
        if (look.tee) {
            // A T-shirt: a short sleeve, then the bare arm.
            const mx = s[0] + (h[0] - s[0]) * 0.42, my = s[1] + (h[1] - s[1]) * 0.42;
            c.strokeStyle = look.skin;
            line(c, mx, my, h[0], h[1]);
            c.strokeStyle = sleeve;
            c.lineWidth = 5.4;
            line(c, s[0], s[1], mx, my);
        } else {
            c.strokeStyle = sleeve;
            line(c, s[0], s[1], h[0], h[1]);
        }
        c.fillStyle = look.skin;
        circle(c, h[0], h[1], 2.6);
        c.fill();
    };

    const legs = () => {
        c.fillStyle = look.pants;
        if (seated) {
            if (!front) return;
            // The knees toward the viewer.
            c.fillRect(-6 + T * 0.4, hipY - 2, 5, 8);
            c.fillRect(2 + T * 0.4, hipY - 2, 5, 8);
            c.fillStyle = look.shoes;
            ell(c, -3.5 + T * 0.4, hipY + 6, 3.2, 2.2);
            c.fill();
            ell(c, 4.5 + T * 0.4, hipY + 6, 3.2, 2.2);
            c.fill();
            return;
        }
        if (pose === "crouch") {
            c.fillRect(-7, hipY, 5, -hipY - 2);
            c.fillRect(2, hipY, 5, -hipY - 2);
            c.fillStyle = look.shoes;
            ell(c, -4.5, -1.6, 3.4, 2.2);
            c.fill();
            ell(c, 4.5, -1.6, 3.4, 2.2);
            c.fill();
            return;
        }
        const ph = pose === "walk" ? st.walk : pose === "dance" ? t * 7 : 0;
        const l1 = ph ? Math.max(0, Math.sin(ph)) * 3 : 0;
        const l2 = ph ? Math.max(0, -Math.sin(ph)) * 3 : 0;
        // The stride also moves the feet sideways a little: walking along a diagonal.
        const s1 = ph ? Math.sin(ph) * 1.5 : 0;
        c.fillRect(-7 + s1, hipY, 5, -hipY - 2 - l1);
        c.fillRect(2 - s1, hipY, 5, -hipY - 2 - l2);
        c.fillStyle = look.shoes;
        ell(c, -4.5 + s1 + (front ? 1 : 0), -1.6 - l1, 3.4, 2.2);
        c.fill();
        ell(c, 4.5 - s1 + (front ? 1 : 0), -1.6 - l2, 3.4, 2.2);
        c.fill();
    };

    const torso = () => {
        c.fillStyle = look.shirt;
        rr(c, -tw, torsoTop, tw * 2, torsoBot - torsoTop + 1, 6);
        c.fill();
        // The far side in shade.
        c.fillStyle = "rgba(0,0,0,.12)";
        rr(c, front ? tw - 4.5 : -tw + 0.5, torsoTop + 2, 4, torsoBot - torsoTop - 3, 2);
        c.fill();
        c.fillStyle = look.pants;
        c.fillRect(-tw + 0.5, torsoBot - 3, tw * 2 - 1, 3.5);
        if (front) {
            const cx = T * 0.45;
            c.fillStyle = shade(look.shirt, 0.25);
            c.beginPath();
            c.moveTo(cx - 4.5, torsoTop + 0.5);
            c.lineTo(cx, torsoTop + 4.5);
            c.lineTo(cx + 4.5, torsoTop + 0.5);
            c.closePath();
            c.fill();
            if (look.tie) {
                c.fillStyle = look.tie;
                c.beginPath();
                c.moveTo(cx - 1.6, torsoTop + 3);
                c.lineTo(cx + 1.6, torsoTop + 3);
                c.lineTo(cx + 2.2, torsoTop + 11);
                c.lineTo(cx, torsoTop + 13);
                c.lineTo(cx - 2.2, torsoTop + 11);
                c.closePath();
                c.fill();
            }
        }
        if (look.logo) {
            // The mark of the maker, large on the chest and on the back, as on a team's shirt.
            const bx = front ? T * 0.45 : 0, by = torsoTop + 7.5;
            c.fillStyle = "#fff";
            circle(c, bx, by, 5.6);
            c.fill();
            drawBadge(c, look.logo, bx, by, 4.5, flip);
        } else if (look.badge) {
            const bx = front ? -4 + T * 0.3 : 0;
            const by = torsoTop + (front ? 8 : 7);
            c.fillStyle = "#fff";
            circle(c, bx, by, 4.4);
            c.fill();
            drawBadge(c, look.badge, bx, by + 0.3, 3.4, flip);
        }
    };

    // A cap on the head: the crown, its button, and the visor toward the side the face looks, with the mark of the maker on its front
    // panel; from behind, the strap over the hair.
    const cap = () => {
        const k = look.cap;
        if (!k) return;
        const cx = front ? T * 0.35 : 0, base = headY - 1.6, r = R + 1.3;
        const dark = shade(k.color, k.color === "#1d1d1f" ? 0.22 : -0.22);
        c.fillStyle = k.color;
        c.beginPath();
        c.moveTo(cx - r, base);
        c.arc(cx, base, r, Math.PI, 0);
        c.quadraticCurveTo(cx, base + 2.2, cx - r, base);
        c.fill();
        c.fillStyle = "rgba(255,255,255,.16)";
        ell(c, cx - 3.5, base - r * 0.62, 3.6, 1.8, -0.4);
        c.fill();
        c.fillStyle = dark;
        circle(c, cx, base - r + 0.2, 1.5);
        c.fill();
        if (front) {
            c.fillStyle = dark;
            ell(c, cx + T * 0.8 + 2.6, base + 1.1, R * 0.92, 2.5, 0.06);
            c.fill();
            c.fillStyle = "#fff";
            circle(c, cx + T * 0.35, base - 5.2, 3.9);
            c.fill();
            drawBadge(c, k.badge, cx + T * 0.35, base - 5.2, 3.1, flip);
        } else {
            c.fillStyle = look.hair;
            ell(c, cx, base + 0.2, 3, 1.7);
            c.fill();
            c.fillStyle = dark;
            c.fillRect(cx - 3.6, base - 1.6, 7.2, 1.4);
        }
    };

    const head = () => {
        c.fillStyle = look.skin;
        // Only the near ear shows in a 3/4 view.
        circle(c, -R - 0.3, headY + 2, 2.6);
        c.fill();
        circle(c, 0, headY, R);
        c.fill();
        c.fillStyle = "rgba(0,0,0,.08)";
        ell(c, 0, headY + R - 1, 5, 1.6);
        c.fill();
    };

    const face = () => {
        if (!front) return;
        const ey = headY + 2;
        c.strokeStyle = "#3b2a20";
        c.fillStyle = "#2b2220";
        c.lineWidth = 1.3;
        for (const [i, x] of [-4 + T, 4 + T].entries()) {
            const inner = i === 0 ? 1 : -1;   // the side of the nose
            if (st.sad) {
                // Brows raised toward the nose.
                line(c, x - inner * 2.2, ey - 3.4, x + inner * 1.8, ey - 5);
            }
            if (st.crying) {
                // Eyes shut tight, > <, and a tear running down the cheek.
                c.beginPath();
                c.moveTo(x - inner * 1.6, ey - 1.6);
                c.lineTo(x + inner * 1.4, ey);
                c.lineTo(x - inner * 1.6, ey + 1.6);
                c.stroke();
                c.save();
                c.strokeStyle = "rgba(76,201,240,.85)";
                c.lineWidth = 1.5;
                line(c, x - inner * 1.2, ey + 1.8, x - inner * 1.6, ey + 6.5);
                c.fillStyle = "#4cc9f0";
                ell(c, x - inner * 1.6, ey + 6.5 + ((t * 3 + i * 0.5) % 1) * 3, 1, 1.5);
                c.fill();
                c.restore();
            } else if (st.asleep) {
                c.beginPath();
                c.arc(x, ey - 0.6, 1.8, 0.15 * Math.PI, 0.85 * Math.PI);
                c.stroke();
            } else if (st.happy) {
                c.beginPath();
                c.arc(x, ey + 1, 1.9, 1.15 * Math.PI, 1.85 * Math.PI);
                c.stroke();
            } else if (st.blink) {
                line(c, x - 1.7, ey, x + 1.7, ey);
            } else if (st.sad) {
                // Looking down.
                ell(c, x, ey + 0.8, 1.5, 1.7);
                c.fill();
            } else {
                ell(c, x, ey, 1.6, 2.2);
                c.fill();
                c.fillStyle = "#fff";
                circle(c, x + 0.6, ey - 0.8, 0.6);
                c.fill();
                c.fillStyle = "#2b2220";
            }
        }
        c.fillStyle = "rgba(255,110,110,.32)";
        for (const x of [-6.6 + T, 6.4 + T * 0.5]) {
            circle(c, x, headY + 5.6, 2.2);
            c.fill();
        }
        const mx = T, my = headY + 6.6;
        if (st.crying) {
            // A wail.
            c.fillStyle = "#7a3b3b";
            ell(c, mx, my + 0.4, 2.3, 1.2 + Math.abs(Math.sin(t * 9)) * 1.1);
            c.fill();
        } else if (st.talking) {
            c.fillStyle = "#7a3b3b";
            ell(c, mx, my, 2, 0.8 + Math.abs(Math.sin(t * 13)) * 1.6);
            c.fill();
        } else if (st.asleep) {
            c.fillStyle = "#7a3b3b";
            circle(c, mx, my + 0.3, 0.9);
            c.fill();
        } else {
            c.strokeStyle = "#7a3b3b";
            c.lineWidth = 1.1;
            c.beginPath();
            if (st.sad) c.arc(mx, my + 1.6, 2.2, 1.2 * Math.PI, 1.8 * Math.PI);   // a frown
            else c.arc(mx, my - 1.4, st.happy ? 2.8 : 2.2, 0.18 * Math.PI, 0.82 * Math.PI);
            c.stroke();
        }
        if (look.glasses) {
            c.strokeStyle = "#2d2d35";
            c.lineWidth = 1;
            circle(c, -4 + T, ey, 3.1);
            c.stroke();
            circle(c, 4 + T, ey, 3);
            c.stroke();
            line(c, -0.9 + T, ey - 0.4, 0.9 + T, ey - 0.4);
            line(c, -7.1 + T, ey - 0.6, -R + 0.5, ey - 1);
        }
    };

    const hairColor = look.hair;
    const hairBack = () => {
        c.fillStyle = hairColor;
        const s = look.hairStyle;
        if (s === 6) {
            circle(c, 0, headY - 2, R * 1.3);
            c.fill();
        }
        if (!front) return;
        if (s === 2) {
            rr(c, -R - 1.8, headY - 3, R * 2 + 3.6, R + 2, 5);
            c.fill();
        } else if (s === 3) {
            rr(c, -R - 2, headY - 3, R * 2 + 4, R * 2, 6);
            c.fill();
        } else if (s === 4) {
            // A ponytail peeking out behind the head.
            ell(c, -R - 1.5, headY + 4, 3.2, 7.5, 0.3);
            c.fill();
        }
        if (s === 5) {
            circle(c, -1, headY - R - 1.5, 5.2);
            c.fill();
        }
    };

    const spikes = () => {
        c.fillStyle = hairColor;
        c.beginPath();
        for (let i = 0; i < 5; i++) {
            const a = Math.PI + 0.35 + i * 0.6;
            const bx = Math.cos(a) * (R + 0.5), by = headY + Math.sin(a) * (R + 0.5);
            const tx = Math.cos(a) * (R + 5), ty = headY + Math.sin(a) * (R + 5);
            c.moveTo(bx - 3 * Math.sin(a), by + 3 * Math.cos(a));
            c.lineTo(tx, ty);
            c.lineTo(bx + 3 * Math.sin(a), by - 3 * Math.cos(a));
        }
        c.fill();
    };

    const hairFront = () => {
        const s = look.hairStyle;
        c.fillStyle = hairColor;
        if (!front) {
            circle(c, 0, headY - 0.5, R + 0.9);
            c.fill();
            if (s === 3) {
                rr(c, -R - 1, headY, R * 2 + 2, R * 1.8, 6);
                c.fill();
            } else if (s === 2) {
                rr(c, -R - 1.2, headY, R * 2 + 2.4, R * 0.85, 5);
                c.fill();
            } else if (s === 4) {
                rr(c, -3, headY + 2, 6, R * 1.4, 3);
                c.fill();
                c.fillStyle = shade(hairColor, 0.3);
                c.fillRect(-3, headY + 2, 6, 2);
            } else if (s === 5) {
                circle(c, 0, headY - R + 1, 5.3);
                c.fill();
            } else if (s === 6) {
                circle(c, 0, headY - 1.5, R * 1.3);
                c.fill();
            }
            if (s === 1) spikes();
            c.fillStyle = "rgba(255,255,255,.12)";
            ell(c, -3, headY - 6, 4, 2.2, -0.4);
            c.fill();
            return;
        }
        c.save();
        c.translate(T * 0.35, 0);
        const low = s === 2 ? 0.12 : s === 3 ? 0.4 : 0.32;
        c.beginPath();
        c.moveTo(-R - 0.9, headY + 1);
        c.arc(0, headY, R + 0.9, Math.PI, 0);
        c.lineTo(R + 0.9, headY + 1);
        if (s === 3) {
            c.quadraticCurveTo(R * 0.4, headY - R * 0.4, T * 0.5, headY - R * 0.75);
            c.quadraticCurveTo(-R * 0.4, headY - R * 0.4, -R - 0.9, headY + 1);
        } else {
            c.quadraticCurveTo(R * 0.55, headY - R * (low + 0.25), T * 0.6, headY - R * low);
            c.quadraticCurveTo(-R * 0.45, headY - R * (low + 0.3), -R - 0.9, headY + 1);
        }
        c.closePath();
        c.fill();
        if (s === 2 || s === 3) {
            const len = s === 3 ? R * 1.6 : R * 0.95;
            rr(c, -R - 1.8, headY - 3, 4.6, len, 2.3);
            c.fill();
            rr(c, R - 2.8, headY - 3, 4.6, len * 0.8, 2.3);
            c.fill();
        }
        if (s === 1) spikes();
        if (s === 6) {
            for (let a = -0.85; a <= 0.86; a += 0.34) {
                circle(c, a * R, headY - R * 0.72 + Math.abs(a) * R * 0.38, R * 0.42);
                c.fill();
            }
        }
        if (s === 7) {
            ell(c, R * 0.3, headY - R - 0.5, R * 0.62, R * 0.36, -0.35);
            c.fill();
        }
        c.fillStyle = "rgba(255,255,255,.14)";
        ell(c, -3, headY - R * 0.72, 3.6, 1.6, -0.35);
        c.fill();
        c.restore();
    };

    // What the hand holds, in front of the body: hidden from behind unless the arms are up.
    const held = () => {
        if (!st.item || boxed || !hr || (!front && !armsUp)) return;
        drawItem(c, st.item, hr[0], hr[1], t);
    };

    // The box, in front of the body; from behind, before it, where its sides show past the body.
    const carried = () => {
        if (box) drawBox(c, box.x, box.y, box.w, box.h, st.fill ?? 0);
    };

    // ---- The order of the parts, from the back to the front ----
    if (!front) {
        carried();
        if (armsForward) {
            arm(shoulderL, hl);
            arm(shoulderR, hr);
        }
        legs();
        if (!armsForward && !armsUp) {
            arm(shoulderL, hl);
            arm(shoulderR, hr);
        }
        torso();
        head();
        hairBack();
        hairFront();
        cap();
        if (armsUp) {
            arm(shoulderL, hl);
            arm(shoulderR, hr);
            held();
        }
        return;
    }
    hairBack();
    if (!seated) legs();
    torso();
    if (seated) legs();
    carried();
    if (!armsUp) {
        arm(shoulderL, hl);
        if (pose !== "drink") arm(shoulderR, hr);
    }
    head();
    face();
    hairFront();
    cap();
    if (armsUp) {
        arm(shoulderL, hl);
        arm(shoulderR, hr);
    }
    if (pose === "drink") arm(shoulderR, hr);
    if (pose === "read" && st.item === "book") drawItem(c, "book", 1, torsoTop + 7, t);
    else held();
}

/**
 * A cardboard box carried, centered on x with its top at y, `w` wide and `h` high, and the things in it that show over its edge: a
 * mug, a plant, a picture (`fill` of them, in that order).
 */
function drawBox(c, x, y, w, h, fill) {
    const left = x - w / 2, k = w / 20;
    if (fill >= 1) {
        c.fillStyle = "#fdfdfd";
        rr(c, left + 3 * k, y - 5 * k, 5 * k, 6 * k, 1.2);
        c.fill();
        c.fillStyle = "#3a86ff";
        c.fillRect(left + 3 * k, y - 3 * k, 5 * k, 1.4 * k);
    }
    if (fill >= 2) {
        c.fillStyle = "#2d6a4f";
        for (const [dx, dy, a] of [[-2.2, -5, -0.6], [2.2, -5.4, 0.6], [0, -7.5, 0]]) {
            ell(c, x + dx * k, y + dy * k, 1.6 * k, 3 * k, a);
            c.fill();
        }
        c.fillStyle = "#52b788";
        ell(c, x - 0.8 * k, y - 6 * k, 1 * k, 2 * k, -0.3);
        c.fill();
    }
    if (fill >= 3) {
        c.save();
        c.translate(left + w - 5 * k, y - 4 * k);
        c.rotate(0.25);
        c.fillStyle = "#8d6e63";
        c.fillRect(-3.5 * k, -4.5 * k, 7 * k, 8 * k);
        c.fillStyle = "#bde0fe";
        c.fillRect(-2.4 * k, -3.4 * k, 4.8 * k, 5.4 * k);
        c.fillStyle = "#ffd166";
        circle(c, 0, -1.4 * k, 1.1 * k);
        c.fill();
        c.restore();
    }
    // The box: its front, its open flaps and a strip of tape.
    c.fillStyle = "#c8a165";
    rr(c, left, y, w, h, 1.5);
    c.fill();
    c.fillStyle = "#b08850";
    c.beginPath();
    c.moveTo(left, y);
    c.lineTo(left - 2.5 * k, y - 2.5 * k);
    c.lineTo(left + 4 * k, y - 1.2 * k);
    c.lineTo(left + 4 * k, y);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(left + w, y);
    c.lineTo(left + w + 2.5 * k, y - 2.5 * k);
    c.lineTo(left + w - 4 * k, y - 1.2 * k);
    c.lineTo(left + w - 4 * k, y);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(0,0,0,.12)";
    c.fillRect(left, y + h * 0.55, w, h * 0.45);
    c.fillStyle = "rgba(255,255,255,.35)";
    c.fillRect(x - 1.2 * k, y, 2.4 * k, h);
}

/** Something held, drawn at the hand (x, y): a cup of coffee, a book, an apple, a watering can. */
export function drawItem(c, item, x, y, t) {
    switch (item) {
        case "cup":
            c.fillStyle = "#fdfdfd";
            rr(c, x - 3, y - 7, 6.5, 7.5, 1.6);
            c.fill();
            c.strokeStyle = "#c7c2ba";
            c.lineWidth = 1;
            c.stroke();
            c.beginPath();
            c.arc(x + 3.6, y - 3.4, 1.8, -Math.PI / 2, Math.PI / 2);
            c.stroke();
            c.fillStyle = "#6f4e37";
            ell(c, x + 0.25, y - 6.4, 2.6, 0.9);
            c.fill();
            break;
        case "book":
            c.fillStyle = "#f4f1ea";
            c.fillRect(x - 6, y - 5, 12, 8);
            c.fillStyle = "#3a86ff";
            c.fillRect(x - 6.5, y - 5.5, 6, 9);
            c.fillStyle = "#e76f51";
            c.fillRect(x + 0.5, y - 5.5, 6, 9);
            c.strokeStyle = "rgba(0,0,0,.25)";
            c.lineWidth = 0.8;
            line(c, x, y - 5.5, x, y + 3.5);
            break;
        case "can": {
            c.save();
            c.translate(x, y);
            c.rotate(Math.sin(t * 3) * 0.1 + 0.35);
            c.fillStyle = "#52b788";
            rr(c, -1, -5, 10, 8, 2);
            c.fill();
            c.strokeStyle = "#40916c";
            c.lineWidth = 1.6;
            line(c, 8, -2, 14, -7);
            c.beginPath();
            c.arc(4, -5, 3, Math.PI, 0);
            c.stroke();
            c.restore();
            break;
        }
        case "apple":
            c.fillStyle = "#e63946";
            circle(c, x, y - 3, 3.4);
            c.fill();
            c.fillStyle = "#2d6a4f";
            ell(c, x + 1.5, y - 7, 1.6, 0.9, -0.5);
            c.fill();
            break;
    }
}
