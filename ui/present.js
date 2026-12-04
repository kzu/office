// The presentations of the employees. An employee that prepared one (`alta office present`, plugin.cs) takes the boss to the
// meeting room when its turn ends: it walks to the wall screen and the boss walks by himself to a chair facing it; there it shows
// its slides one after the other, pointing at the screen and saying the heading of each, until the boss ends it or the last one is
// over; the boss claps, the employee thanks him, and both go back to their desks. When the boss is being walked with the keys, or
// the turn ended while the office was not in view, the employee invites him instead, from its desk, until he accepts or walks into
// the meeting room.
//
// This module only moves the people and keeps where the show is: office.js moves the camera and draws the readable slide
// (slides.js), render.js paints the current slide on the wall screen (`wall`). While a show runs, the boss is held (the keys do
// not walk him), the presenter lives no other life (`presenting`, see activities.js) and the meeting room is closed to the
// others (`world.closedRooms`). Times are counted with the frames (dt), so a tab hidden a while does not skip slides.
import { roomAtPoint } from "./iso.js";
import { FACING } from "./places.js";
import { PRESENT_BOSS_END, PRESENT_BOSS_WATCH, PRESENT_CALL, PRESENT_GO, PRESENT_START, PRESENT_THANKS, pick } from "./phrases.js";

const GATHER_TIMEOUT = 25000;   // ms: who has not arrived by then is put in place, so that nobody waits on a way that is stuck
const AUTO_BASE = 9000;         // ms a slide stays when the show runs by itself, and more for each character to read
const AUTO_PER_CHAR = 55;
const AUTO_MAX = 26000;
const POINT_FIRST = 2600;       // ms the presenter points at the screen when a slide comes, and again for a while every POINT_EVERY
const POINT_EVERY = 8000;
const CLAP = 3600;              // ms of applause and thanks before both go back
const INVITE_EVERY = 14000;     // ms between two calls of an employee who invites the boss
const AUTO_WINDOW = 60000;      // a turn that ended longer ago than that invites rather than starts
const SETTLE = 1500;            // ms the office must have been in view for a show to start by itself
const CHAIR_TOP = 0.5, SEATED_HIP = 0.3;   // see sim.js
const VECTORS = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const AGAINST = { s: "n", n: "s", e: "w", w: "e" };

const rand = (a, b) => a + Math.random() * (b - a);

/** How long a slide stays when the show runs by itself: longer for more text. */
export function slideTime(slide) {
    if (!slide) return AUTO_BASE;
    const text = [slide.heading, ...(slide.bullets ?? []), slide.caption, slide.quote, slide.code].filter(Boolean).join(" ");
    return Math.min(AUTO_MAX, AUTO_BASE + text.length * AUTO_PER_CHAR);
}

export function createPresent(world) {
    const { layout, walk, life, people, boss } = world;
    const stage = findStage(layout, walk);
    world.closedRooms = new Set();

    let last = new Map();          // employee id → its last presentation, as the plugin keeps it
    const turns = new Map();       // employee id → when its turn ended while the office was in view
    const settled = new Set();     // presentations seen, or put off (**Más tarde**), while the page is open: not offered again
    let invite = null;             // { id, person, deck, callAt, bossInside }
    let show = null;               // { id, person, deck, index, phase, t, slideT, auto, replay, shown }
    let visible = true, visibleSince = -Infinity;
    const listeners = new Set();
    let cached = null;

    const notify = (event = { type: "change" }) => {
        cached = null;
        for (const listener of listeners) listener(event);
    };

    // ---- What the plugin and the page say ----

    /** The presentations of the plugin (`snapshot.presentations`): the last one of each employee, pending or seen. */
    function sync(list, now) {
        last = new Map((list ?? []).map(p => [p.sessionId, p]));
        // An invitation follows its presentation: replaced by a newer one, or gone once seen elsewhere.
        if (invite) {
            const deck = last.get(invite.id);
            if (deck?.pending && !settled.has(deck.id)) {
                if (deck.id !== invite.deck.id) { invite.deck = deck; notify(); }
            } else endInvite(now);
        }
    }

    /** The chat of an employee ended a turn: with a presentation pending, it starts by itself if the office is in view. */
    function turnEnded(id, now) {
        if (visible && now - visibleSince > SETTLE) turns.set(id, now);
    }

    function setVisible(next, now) {
        if (next && !visible) visibleSince = now;
        visible = next;
    }

    // ---- The show ----

    /** Starts the presentation of an employee: its pending one, or its last one again (`replay`). False when it cannot now. */
    function begin(id, now, replay = false) {
        const deck = last.get(id), p = people.get(id);
        if (!stage || !deck || !p || p.leaving || p.working || show) return false;
        if (invite) endInvite(now, invite.id === id);
        life.interrupt(p, now);
        p.presenting = true;
        p.outing = false;
        // The places of the meeting room are the show's: nobody comes to the whiteboard or the plant meanwhile.
        const spots = roomPlaces().filter(key => life.reserve(p, key));
        world.closedRooms.add(stage.room.id);
        life.start(p, life.act("present", [life.go({ ...stage.spot, dir: stage.toAudience }), life.wait(Infinity)], { interruptible: false, spots }), now);
        life.interrupt(boss, now);
        Object.assign(boss, { seated: false, pose: "stand", lift: 0 });
        life.start(boss, life.act("present", [life.go(stage.seat), life.wait(Infinity)], { interruptible: false }), now);
        world.say(p, pick(PRESENT_GO), now, 2600);
        show = { id, person: p, deck, index: 0, phase: "gather", t: 0, slideT: 0, auto: true, replay, shown: !deck.pending };
        notify();
        return true;
    }

    // Both in place: the first slide. A presentation is seen once its first slide shows, and the plugin stops offering it.
    function talk(now) {
        show.phase = "talk";
        show.index = 0;
        world.say(show.person, pick(PRESENT_START), now, 1800);
        enterSlide(now, 1900);
        if (!show.shown) {
            show.shown = true;
            settled.add(show.deck.id);   // the plugin stops offering it too, once it hears it
            notify({ type: "shown", sessionId: show.id, id: show.deck.id });
        }
    }

    function enterSlide(now, delay = 0) {
        show.slideT = 0;
        const slide = show.deck.slides[show.index], p = show.person;
        world.later(delay, now => { if (show?.person === p && show.deck.slides[show.index] === slide) world.say(p, slide.heading, now, 5200); }, now);
        if (show.index > 0 && Math.random() < 0.3) world.later(2200, now => { if (show) world.say(boss, pick(PRESENT_BOSS_WATCH), now, 2200); }, now);
        notify();
    }

    // Who has not arrived yet is put in its place: a way stuck, or the boss skipping the walk.
    function place(person, to) {
        person.path = [];
        person.arrive = null;
        Object.assign(person, { x: to.x, y: to.y, dir: to.dir ?? person.dir, pose: to.pose ?? "stand", lift: to.lift ?? 0, moving: false });
    }

    const arrived = person => person.act?.name === "present" && person.act.i >= 1;

    function update(dt, now, { walking }) {
        if (show) runShow(dt * 1000, now);
        else if (invite) runInvite(now);
        else offer(now, walking);
    }

    function runShow(ms, now) {
        const s = show, p = s.person;
        s.t += ms;
        if (s.phase === "gather") {
            if (arrived(p) && arrived(boss)) talk(now);
            else if (s.t > GATHER_TIMEOUT) skipWalk(now);
            return;
        }
        if (s.phase === "talk") {
            s.slideT += ms;
            // Pointing at the screen when a slide comes and now and then, else turned to the boss and talking.
            const u = s.slideT, pointing = u < POINT_FIRST || u % POINT_EVERY > POINT_EVERY - 2200;
            p.pose = pointing ? "point" : "stand";
            p.dir = pointing ? stage.toScreen : stage.toAudience;
            if (u < Math.min(slideTime(s.deck.slides[s.index]) * 0.75, 12000)) p.talkingUntil = now + 200;
            if (s.auto && u > slideTime(s.deck.slides[s.index])) {
                if (s.index < s.deck.slides.length - 1) { s.index++; enterSlide(now); }
                else applause(now);
            }
            return;
        }
        if (s.phase === "clap" && s.t > CLAP) finish(now);
    }

    function skipWalk(now) {
        if (show?.phase !== "gather") return;
        if (!arrived(show.person)) place(show.person, { ...stage.spot, dir: stage.toAudience });
        if (!arrived(boss)) place(boss, stage.seat);
        // Their walk is over: their activity goes on with its wait.
        for (const person of [show.person, boss]) {
            if (person.act?.name !== "present" || person.act.i >= 1) continue;
            person.act.i = 1;
            person.act.started = false;
        }
        talk(now);
    }

    // The end the boss asked for, or the last slide over: he claps and says a word, the employee thanks him.
    function applause(now) {
        const s = show;
        s.phase = "clap";
        s.t = 0;
        boss.clapUntil = now + 2400;
        world.say(boss, pick(PRESENT_BOSS_END), now, 2600);
        Object.assign(s.person, { pose: "stand", dir: stage.toAudience });
        world.later(1100, now => {
            if (show !== s) return;
            s.person.waveUntil = now + 1800;
            world.say(s.person, pick(PRESENT_THANKS), now, 2400);
        }, now);
        notify();
    }

    // Both go back: the employee to its desk for a rest, the boss to his chair.
    function finish(now) {
        const p = show.person;
        release(now);
        p.outing = true;           // back from an outing: think() sends it to its desk to rest
        p.nextThink = now;
    }

    function release(now) {
        const p = show.person;
        world.closedRooms.delete(stage.room.id);
        p.presenting = false;
        life.interrupt(p, now);
        if (boss.act?.name === "present") goHome(now);
        show = null;
        notify();
    }

    function goHome(now) {
        life.interrupt(boss, now);
        boss.clapUntil = 0;
        life.start(boss, life.act("home", [life.go(world.bossSeat), life.doo(b => { b.seated = true; })]), now);
    }

    // ---- The invitation ----

    // A pending presentation whose employee is free: started at once after a turn that just ended in view, unless the boss is
    // being walked; offered with an invitation otherwise.
    function offer(now, walking) {
        for (const [id, deck] of last) {
            if (!deck.pending || settled.has(deck.id)) continue;
            const p = people.get(id);
            if (!p || p.leaving || p.working || p.presenting) continue;
            const ended = turns.get(id);
            turns.delete(id);
            if (ended !== undefined && now - ended < AUTO_WINDOW && visible && !walking && begin(id, now)) return;
            startInvite(id, p, deck, now);
            return;
        }
    }

    function startInvite(id, p, deck, now) {
        if (!stage) return;
        invite = { id, person: p, deck, callAt: now, bossInside: roomAtPoint(layout, boss.x, boss.y)?.id === stage.room.id };
        p.presenting = true;   // waits at its desk for the boss, no outing
        if (p.act?.name !== "desk" || p.path.length) {
            life.interrupt(p, now);
            world.goTo(p, p.desk, now);
        }
        notify();
    }

    function runInvite(now) {
        const p = invite.person;
        if (now >= invite.callAt) {
            invite.callAt = now + INVITE_EVERY;
            world.say(p, pick(PRESENT_CALL), now, 4500);
            p.waveUntil = now + 1400;
        }
        // The boss walked into the meeting room: the show starts. Not when he was there already (back from another show).
        const inside = roomAtPoint(layout, boss.x, boss.y)?.id === stage.room.id;
        if (inside && !invite.bossInside) begin(invite.id, now);
        else invite.bossInside = inside;
    }

    function endInvite(now, starting = false) {
        const p = invite.person;
        invite = null;
        if (!starting && !p.leaving) {
            p.presenting = false;
            p.nextThink = now + rand(4000, 12000);
        }
        notify();
    }

    // ---- What the boss does ----

    function next(now) {
        if (show?.phase === "gather") return skipWalk(now);
        if (show?.phase !== "talk") return;
        if (show.index < show.deck.slides.length - 1) {
            show.index++;
            enterSlide(now);
        } else applause(now);
    }

    function prev(now) {
        if (show?.phase !== "talk" || show.index === 0) return;
        show.index--;
        enterSlide(now);
    }

    function toggleAuto() {
        if (!show) return;
        show.auto = !show.auto;
        notify();
    }

    /** **Terminar** or Escape: the applause, then both go back; before the first slide, they go back at once. */
    function stop(now) {
        if (!show) return;
        if (show.phase === "talk") applause(now);
        else if (show.phase === "gather") release(now);
    }

    /** The employee's chat works again, or it is fired: its invitation or its show ends at once. */
    function abort(id, now) {
        if (invite?.id === id) endInvite(now);
        if (show?.id === id) release(now);
    }

    /** **Más tarde**: the invitation goes; the presentation stays in the employee's chat panel. */
    function later(now) {
        if (!invite) return;
        settled.add(invite.deck.id);
        endInvite(now);
    }

    // The keys of the places of the meeting room (its whiteboard, its plant…).
    function roomPlaces() {
        const keys = [];
        for (const list of Object.values(world.places)) {
            if (!Array.isArray(list)) continue;
            for (const place of list) if (place.key && place.room === stage.room.id) keys.push(place.key);
        }
        return keys;
    }

    // What office.js and slides.js read, made again only when something changes.
    function state() {
        if (cached) return cached;
        const s = show;
        cached = {
            invite: invite && { id: invite.id, name: invite.person.name, title: invite.deck.title },
            show: s && {
                id: s.id, name: s.person.name, title: s.deck.title, slides: s.deck.slides, index: s.index, phase: s.phase, auto: s.auto,
                remaining: Math.max(0, slideTime(s.deck.slides[s.index]) - s.slideT), duration: slideTime(s.deck.slides[s.index]),
            },
        };
        return cached;
    }

    return {
        sync, turnEnded, setVisible, update, begin, next, prev, toggleAuto, stop, abort, later, state,
        accept: now => invite && begin(invite.id, now),
        listen: fn => { listeners.add(fn); return () => listeners.delete(fn); },
        /** While a show runs, the keys do not walk the boss. */
        get holdsBoss() { return !!show; },
        /** The world points the camera frames during a show: the screen, the presenter and the boss's chair. */
        focus: stage?.focus ?? null,
        /** What the wall screen shows: the title while they walk in, then the slide; null when no show runs. */
        get wall() {
            if (!show || show.phase === "clap" && show.t > CLAP - 400) return null;
            const { deck, index, phase } = show;
            return { key: `${deck.id}:${phase === "gather" ? "title" : index}`, title: deck.title, slide: phase === "gather" ? null : deck.slides[index], index, count: deck.slides.length };
        },
        stage,
    };
}

// Where a show happens: the meeting room, its wall screen (`tv`), the spot beside the screen where the presenter stands, the chair
// facing it where the boss sits, and the points the camera frames. Null for an office without them.
function findStage(layout, walk) {
    const room = layout.rooms.find(r => r.kind === "meeting");
    if (!room) return null;
    const inRoom = (x, y) => x >= room.x && x < room.x + room.width && y >= room.y && y < room.y + room.depth;
    const tv = layout.furniture.find(f => f.kind === "tv" && inRoom(f.x + f.width / 2, f.y + f.depth / 2));
    if (!tv) return null;
    const facing = tv.facing ?? "s";
    const [ox, oy] = VECTORS[facing] ?? [0, 1];            // out of the wall, toward the room
    const [ax, ay] = ox ? [0, 1] : [1, 0];                  // along the wall
    const cx = tv.x + tv.width / 2, cy = tv.y + tv.depth / 2;
    const half = (ox ? tv.depth : tv.width) / 2;
    // Beside the screen, a step out from the wall, on the side of the middle of the room (else the other side).
    const toMiddle = (room.x + room.width / 2 - cx) * ax + (room.y + room.depth / 2 - cy) * ay < 0 ? -1 : 1;
    const sides = [toMiddle, -toMiddle].map(s => ({ x: cx + ax * s * (half + 0.4) + ox * 0.7, y: cy + ay * s * (half + 0.4) + oy * 0.7 }));
    const spot = sides.find(p => walk.isFree(p.x, p.y)) ?? walk.freePoint(sides[0]);
    // The chair that faces the screen, farthest from its wall, nearest its middle.
    const chairs = layout.furniture.filter(f => f.kind === "chair" && f.facing === AGAINST[facing] && inRoom(f.x + f.width / 2, f.y + f.depth / 2))
        .map(f => ({ x: f.x + f.width / 2, y: f.y + f.depth / 2 }))
        .sort((a, b) => ((b.x - cx) * ox + (b.y - cy) * oy) - ((a.x - cx) * ox + (a.y - cy) * oy) || Math.abs((a.x - cx) * ax + (a.y - cy) * ay) - Math.abs((b.x - cx) * ax + (b.y - cy) * ay));
    const chair = chairs[0];
    const seat = chair
        ? { x: chair.x, y: chair.y, dir: FACING[AGAINST[facing]], pose: "sit", lift: CHAIR_TOP - SEATED_HIP }
        : { ...walk.freePoint({ x: cx + ox * 3, y: cy + oy * 3 }), dir: FACING[AGAINST[facing]] };
    // The presenter turns to the screen to point at it, and out of the wall to talk to the boss.
    const toScreen = Math.abs(spot.x - cx) > Math.abs(spot.y - cy) ? (cx > spot.x ? "right" : "left") : cy > spot.y ? "down" : "up";
    const toAudience = FACING[facing] ?? "down";
    const focus = [
        [tv.x, tv.y + tv.depth, 2.1], [tv.x + tv.width, tv.y + tv.depth, 1.0], [tv.x + (ox ? tv.width : 0), tv.y + (ox ? 0 : tv.depth), 2.1],
        [spot.x, spot.y, 0], [spot.x, spot.y, 1.9], [seat.x, seat.y, 0], [seat.x, seat.y, 1.4],
    ];
    return { room, tv, spot, seat, toScreen, toAudience, focus };
}
