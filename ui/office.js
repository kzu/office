// The office canvas: the layout the plugin holds (plugin.cs), drawn in an isometric view in the manner of a life simulation game, with
// the people who work there.
//
// The plugin sends the office with `office.get` and then `office.watch`; this component draws it and handles the view: drag to pan,
// the wheel to zoom, the walls up, cut away or down, and the room under the pointer. iso.js builds the scene, render.js draws it on a
// canvas with the people of sim.js: the boss, whom W A S D or the arrows walk once the office has the focus, and the employees.
// **Contratar** (hire.js) adds an employee: a chat of CodeAlta at a free desk, who comes in by the door; the book beside it opens the
// employee handbook (handbook.js). A click on an employee or on
// its desk opens a panel to talk to it in the office (chat.js); a click on a thing (the coffee machine, a plant, the cat…) makes it
// react, and E uses what is near the boss (use.js). The plugin tells which employees work, which have an answer not read, and which
// sub-agents they called are at work: those come in, sit at their employee's table and leave when done (subagents.js). It also
// sends the presentations the employees prepared: one takes the boss to the meeting room (present.js), the camera flies there and
// the slide shows flat beside it (slides.js).
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, ButtonGroup, Callout, Tag } from "@blueprintjs/core";
import { html, useAlta, useRpc, useStream, useTheme, useVisible } from "codealta";
import { TILE_H, TILE_W, WALL_MODES, buildScene, deskAtPoint, project, roomAtPoint, screenRect, unproject } from "./iso.js";
import { buildWalk } from "./walk.js";
import { createSim } from "./sim.js";
import { drawFrame, fixtureActors, personActor, prepare } from "./render.js";
import { computeSky } from "./sky.js";
import { drawOverlays } from "./bubbles.js";
import HireDialog from "./hire.js";
import HandbookDialog from "./handbook.js";
import ChatPanel from "./chat.js";
import { Invitation, SlideDeck } from "./slides.js";

const MIN_SCALE = 0.35, MAX_SCALE = 3;
const WALL_LABELS = { up: "Walls up", cutaway: "Cutaway", down: "Walls down" };
const KEYS = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right" };

export default function Office() {
    const alta = useAlta();
    const theme = useTheme();
    const visible = useVisible();   // a hidden tab pauses the stream and the drawing; read before any early return
    const first = useRpc("office.get");
    const live = useStream("office.watch");
    const snapshot = live.latest ?? first.data;
    const layout = snapshot?.layout;
    const staff = snapshot?.staff ?? [];

    const [wallMode, setWallMode] = useState("cutaway");
    const [labels, setLabels] = useState(true);
    const [hover, setHover] = useState(null);
    const [hiring, setHiring] = useState(false);
    const [handbookOpen, setHandbookOpen] = useState(false);
    const [talkingTo, setTalkingTo] = useState(null);   // the session id of the employee the boss talks to
    const [focused, setFocused] = useState(false);
    // Elements kept in state, not refs: the hooks that observe them start once they exist (the office opens after a first render).
    const [root, setRoot] = useState(null);
    const height = useFillHeight(root);
    const [frame, setFrame] = useState(null);
    const canvas = useRef(null);
    const size = useSize(frame);
    // The view the user moved to, { scale, tx, ty }, or null for the fitted one. A ref: the loop of frames reads it, so a drag or the
    // wheel does not render the component again.
    const view = useRef(null);
    const [dragging, setDragging] = useState(false);

    // Every snapshot brings the layout as a new object, also when it did not change: what depends on it follows its content.
    const layoutKey = useMemo(() => (layout ? JSON.stringify(layout) : null), [layout]);
    const scene = useMemo(() => (layout ? buildScene(layout, wallMode, staff) : null), [layoutKey, wallMode, snapshot?.revision]);
    const prepared = useMemo(() => (scene ? prepare(scene) : null), [scene]);
    const sim = useMemo(() => (layout ? simFor(layout, layoutKey) : null), [layoutKey]);    const fitted = useMemo(() => (scene && size ? fit(scene.bounds, size) : null), [scene, size]);
    const currentView = () => view.current ?? fitted;

    // The staff the plugin holds: who is new walks in, who is gone walks out. Then who works and who has an answer not read; the
    // answer of the employee whose panel is open is read already.
    useEffect(() => { sim?.syncStaff(staff, performance.now()); }, [sim, snapshot?.revision]);
    useEffect(() => {
        if (!sim || !snapshot) return;
        // The presentations first: a turn that ends with one pending starts it (present.js).
        sim.present.sync(snapshot.presentations, performance.now());
        sim.setActivity(snapshot.busy, snapshot.unread, performance.now());
        sim.syncSubAgents(snapshot.subAgents, snapshot.staff, performance.now());
        if (talkingTo && snapshot.unread?.includes(talkingTo)) markSeen(talkingTo);
    }, [sim, snapshot]);
    const markSeen = (sessionId) => {
        sim?.seen(sessionId);
        alta.rpc.invoke("office.chat.seen", { sessionId }, { signal: alta.closed }).catch(() => {});
    };
    const openChat = (sessionId) => {
        setTalkingTo(sessionId);
        markSeen(sessionId);
    };

    // The presentation under way or offered (present.js), read again when it changes; one seen is told to the plugin, which stops
    // offering it.
    const [deck, setDeck] = useState(null);
    useEffect(() => {
        if (!sim) return undefined;
        setDeck(sim.present.state());
        return sim.present.listen(event => {
            if (event.type === "shown") alta.rpc.invoke("office.presentation.shown", { sessionId: event.sessionId, id: event.id }, { signal: alta.closed }).catch(() => {});
            setDeck(sim.present.state());
        });
    }, [sim]);
    useEffect(() => { sim?.setVisible(visible, performance.now()); }, [sim, visible]);
    const showing = !!deck?.show;

    // What the loop of frames reads: the latest of everything, without starting it again.
    const keys = useRef(new Set());
    const drawn = useRef([]);
    const sky = useRef(null);   // the sky of the hour, read again every ten seconds (it changes every two minutes at most)
    const state = useRef(null);
    state.current = { prepared, fitted, size, sim, labels, theme };
    useAnimation(visible && !!sim, (dt, now) => {
        const { prepared, fitted, size, sim, labels, theme } = state.current;
        const flight = camera.current;
        if (flight && size) {
            const u = Math.min(1, (now - flight.start) / FLIGHT);
            view.current = between(flight.from, flight.to, u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, size);
            if (u >= 1) {
                camera.current = null;
                flight.done?.();
            }
        }
        const element = canvas.current, current = view.current ?? fitted;
        if (!prepared || !current || !sim || !element || !size) return;
        // The pixels of the canvas follow its size on the screen and the pixel ratio (which changes on another screen).
        const ratio = window.devicePixelRatio || 1;
        const width = Math.round(size.width * ratio), height = Math.round(size.height * ratio);
        if (element.width !== width) element.width = width;
        if (element.height !== height) element.height = height;
        sim.update(dt, now, keys.current);
        if (!sky.current || now - sky.current.at > 10000) {
            const next = computeSky(new Date());
            sky.current = { at: now, sky: next.key === sky.current?.sky.key ? sky.current.sky : next };
        }
        // The lamps go on at night unless the boss switched them (see sim.lights).
        sim.lights.auto = sky.current.sky.dark > 0.3;
        const light = { sky: sky.current.sky, lamps: sim.lights.lamps ?? sim.lights.auto, coffee: sim.lights.coffee, fridge: sim.lights.fridge, desks: sim.desks() };
        const actors = [...sim.figures(now).map(personActor), ...sim.actors(now), ...fixtureActors(prepared, light, now, sim.marks, theme.fontFamily)];
        drawn.current = drawFrame(element, prepared, current, actors, {
            labels, theme, light,
            fx: (c, font) => sim.fx.draw(c, font),
            after: (c, list, toScreen, font) => drawOverlays(c, list, toScreen, font, sim, now, size),
        }, now);
    });

    useWheelZoom(frame, () => view.current ?? state.current.fitted, next => { camera.current = null; view.current = next; });
    const drag = useRef(null);
    const chatWith = talkingTo ? staff.find(e => e.sessionId === talkingTo) ?? null : null;   // gone once the employee is fired

    // While a presentation runs, the camera flies to the meeting room, framed beside the slide (and beside the chat panel when it is
    // open), with the walls cut away so that the wall screen shows; then back to the view and the walls the user had.
    const camera = useRef(null);   // the flight of the view under way: { from, to, start, done }
    const before = useRef(null);   // what the user had: { view, walls }
    const flyTo = (to, done) => {
        camera.current = { from: view.current ?? state.current.fitted, to, start: performance.now(), done };
    };
    const stage = size ? stageLayout(size, !!chatWith) : null;
    useEffect(() => {
        if (!sim || !stage) return;
        if (showing && sim.present.focus) {
            if (!before.current) {
                before.current = { view: view.current, walls: wallMode };
                setWallMode("cutaway");
            }
            flyTo(aim(sim.present.focus, stage.region));
        } else if (before.current) {
            const { view: saved, walls } = before.current;
            before.current = null;
            setWallMode(walls);
            if (state.current.fitted) flyTo(saved ?? state.current.fitted, () => { view.current = saved; });
        }
    }, [showing, sim, size, !!chatWith]);

    // The keys of the show, wherever the focus is but in a field: → or Space the next slide, ← the previous one, Escape the end.
    useEffect(() => {
        if (!showing || !visible || !sim) return undefined;
        const onKey = (event) => {
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            const target = event.target;
            if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
            if (target instanceof HTMLElement && target.tagName === "BUTTON" && (event.key === " " || event.key === "Enter")) return;   // the button's own
            const now = performance.now();
            if (event.key === "ArrowRight" || event.key === "PageDown" || event.key === " ") sim.present.next(now);
            else if (event.key === "ArrowLeft" || event.key === "PageUp") sim.present.prev(now);
            else if (event.key === "Escape") sim.present.stop(now);
            else return;
            event.preventDefault();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [showing, visible, sim]);

    if (!layout) {
        const error = first.error ?? live.error;
        return html`<div ref=${setRoot} style=${{ height, padding: 16 }}>
            ${error ? html`<${Callout} intent="danger" title="The office did not open">${error.message}<//>` : html`<span className="alta-muted">Opening the office…</span>`}
        </div>`;
    }

    const local = (event) => {
        const rect = frame.getBoundingClientRect();
        return [event.clientX - rect.left, event.clientY - rect.top];
    };
    const toWorld = ([x, y]) => {
        const current = currentView();
        return unproject((x - current.tx) / current.scale, (y - current.ty) / current.scale);
    };
    // What is under a point of the frame: an employee drawn there (the one in front first; not one fired on its way out), else a thing a click uses (the smallest
    // one there: the cat before the sofa it sits on), else the employee of the desk there.
    const hitAt = (point) => {
        const [x, y] = point;
        const figure = [...drawn.current].reverse().find(f => f.person && !f.person.boss && !(f.person.employee && f.person.leaving) && x >= f.minX && x <= f.maxX && y >= f.minY && y <= f.maxY);
        if (figure?.person.employee) return { employee: figure.person.employee };
        if (figure?.person.sub) return { sub: figure.person.sub };
        const current = currentView();
        let thing = null, best = Infinity;
        for (const candidate of sim?.clickable() ?? []) {
            const r = screenRect(candidate.box);
            const minX = current.tx + r.minX * current.scale, maxX = current.tx + r.maxX * current.scale;
            const minY = current.ty + r.minY * current.scale, maxY = current.ty + r.maxY * current.scale;
            const area = (maxX - minX) * (maxY - minY);
            if (x >= minX && x <= maxX && y >= minY && y <= maxY && area < best) { thing = candidate; best = area; }
        }
        if (thing) return { thing };
        const [wx, wy] = toWorld(point);
        const desk = deskAtPoint(layout, wx, wy);
        const employee = desk && staff.find(e => e.deskId === desk.id);
        return employee ? { employee } : null;
    };

    const onPointerDown = (event) => {
        const current = currentView();
        if (event.button !== 0 || !current) return;
        frame.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, start: current, moved: false };
    };
    const onPointerMove = (event) => {
        if (drag.current) {
            const { x, y, start } = drag.current;
            if (!drag.current.moved && Math.abs(event.clientX - x) + Math.abs(event.clientY - y) > 4) {
                drag.current.moved = true;
                setDragging(true);
            }
            if (drag.current.moved) {
                camera.current = null;   // the user takes the view back from a flight
                view.current = { ...start, tx: start.tx + event.clientX - x, ty: start.ty + event.clientY - y };
            }
            return;
        }
        if (!currentView()) return;
        const point = local(event);
        const [wx, wy] = toWorld(point);
        const room = roomAtPoint(layout, wx, wy);
        const tile = room ? { x: Math.floor(wx), y: Math.floor(wy) } : null;
        const hit = hitAt(point);
        const employee = hit?.employee ?? null, sub = hit?.sub ?? null, thing = hit?.thing ? hit.thing.click ?? hit.thing.label : null;
        setHover(previous => (previous?.room === room && previous?.tile?.x === tile?.x && previous?.tile?.y === tile?.y && previous?.employee === employee
            && previous?.sub === sub && previous?.thing === thing ? previous : { room, tile, employee, sub, thing }));
    };
    // A click that did not drag opens the talk with the employee under the pointer, or uses the thing there.
    const onPointerUp = (event) => {
        const click = drag.current && !drag.current.moved;
        drag.current = null;
        setDragging(false);
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        if (!click || !currentView()) return;
        const hit = hitAt(local(event));
        if (hit?.employee) openChat(hit.employee.sessionId);
        else hit?.thing?.clickUse(performance.now());
    };
    const onKeyDown = (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || showing) return;   // a presentation has the keys (see above)
        if (event.code === "KeyE") {
            if (!event.repeat) sim?.useNearest(performance.now());
            event.preventDefault();
            return;
        }
        const key = KEYS[event.code];
        if (!key) return;
        keys.current.add(key);
        event.preventDefault();
    };
    const onKeyUp = (event) => { const key = KEYS[event.code]; if (key) keys.current.delete(key); };
    const onBlur = () => { keys.current.clear(); setFocused(false); };

    return html`
        <div ref=${setRoot} style=${{ display: "flex", flexDirection: "column", height }}>
            <div style=${{ display: "flex", gap: 6, alignItems: "center", padding: "2px 8px", fontSize: 12, whiteSpace: "nowrap" }}>
                <strong>${layout.name}</strong>
                <${Tag} minimal round title=${`${layout.desks.length} desks · ${layout.rooms.length} rooms`}>${staff.length} ${staff.length === 1 ? "employee" : "employees"}<//>
                <span className="alta-muted" style=${{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", textAlign: "right" }}>
                    ${hover?.employee
                        ? `${hover.employee.name} · ${hover.employee.provider}:${hover.employee.model}${hover.employee.effort ? "@" + hover.employee.effort : ""} · click to talk`
                        : hover?.sub
                            ? `${hover.sub.title || "Sub-agent"} · sub-agent of ${staff.find(e => e.sessionId === hover.sub.employeeId)?.name ?? "an employee"} · ${[hover.sub.provider, hover.sub.model].filter(Boolean).join(":")}`
                        : hover?.thing
                            ? `${hover.thing} · click`
                            : hover?.room
                                ? `${hover.room.name} · ${hover.tile.x}, ${hover.tile.y}`
                                : showing ? "→ or Space: next slide · ←: previous · Esc: end the presentation"
                                : focused ? "W A S D or the arrows: walk as the boss · E: use what is near" : "Click the office, then W A S D to walk as the boss"}
                </span>
                <${Button} size="small" variant="minimal" intent="primary" icon="new-person" onClick=${() => setHiring(true)}>Contratar<//>
                <${Button} size="small" variant="minimal" icon="manual" title="Manual del Empleado" onClick=${() => setHandbookOpen(true)} />
                <${ButtonGroup} variant="minimal">
                    ${WALL_MODES.map(mode => html`<${Button} key=${mode} size="small" active=${wallMode === mode} disabled=${showing} onClick=${() => setWallMode(mode)}>${WALL_LABELS[mode]}<//>`)}
                <//>
                <${Button} size="small" variant="minimal" icon="tag" title="Labels" active=${labels} onClick=${() => setLabels(!labels)} />
                <${Button} size="small" variant="minimal" icon="zoom-to-fit" title="Fit" disabled=${showing} onClick=${() => { view.current = null; }} />
            </div>
            <div style=${{ flex: 1, position: "relative", overflow: "hidden" }}>
            <div ref=${setFrame} tabIndex=${0} role="application" aria-label=${`Isometric plan of ${layout.name}, with its people`}
                style=${{ position: "absolute", inset: 0, overflow: "hidden", outline: "none", cursor: dragging ? "grabbing" : hover?.employee || hover?.thing ? "pointer" : "grab", background: theme.surface, touchAction: "none" }}
                onPointerDown=${onPointerDown} onPointerMove=${onPointerMove} onPointerUp=${onPointerUp} onPointerLeave=${() => setHover(null)}
                onKeyDown=${onKeyDown} onKeyUp=${onKeyUp} onFocus=${() => setFocused(true)} onBlur=${onBlur}>
                <canvas ref=${canvas} style=${{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
            </div>
            ${deck?.invite && !showing && stage && html`<${Invitation} invite=${deck.invite} maxWidth=${stage.usable - 24} dark=${theme.dark}
                onAccept=${() => sim.present.accept(performance.now())} onLater=${() => sim.present.later(performance.now())} />`}
            ${showing && stage && html`<${SlideDeck} show=${deck.show} box=${stage.card}
                onPrev=${() => sim.present.prev(performance.now())} onNext=${() => sim.present.next(performance.now())}
                onToggleAuto=${() => sim.present.toggleAuto()} onEnd=${() => sim.present.stop(performance.now())} />`}
            ${chatWith && html`<${ChatPanel} key=${chatWith.sessionId} employee=${chatWith} look=${sim?.people.get(chatWith.sessionId)?.look}
                presentation=${snapshot.presentations?.find(p => p.sessionId === chatWith.sessionId) ?? null} presenting=${showing}
                onPresent=${() => sim?.present.begin(chatWith.sessionId, performance.now(), true)}
                onClose=${() => setTalkingTo(null)}
                onWorking=${working => sim?.setWorking(chatWith.sessionId, "panel", working, performance.now())}
                onTalk=${() => sim?.talk(chatWith.sessionId, performance.now())} />`}
            </div>
            ${hiring && html`<${HireDialog} onClose=${() => setHiring(false)} onHired=${employee => openChat(employee.sessionId)} />`}
            ${handbookOpen && html`<${HandbookDialog} onClose=${() => setHandbookOpen(false)} />`}
        </div>`;
}

// The life of the office outlives the component: leaving the page unmounts it, and coming back finds everyone where they were. The
// module stays loaded until the plugin or this file changes; a new layout starts a new life.
let kept = null;   // { key, sim }

function simFor(layout, key) {
    if (kept?.key !== key) kept = { key, sim: createSim(layout, buildWalk(layout)) };
    return kept.sim;
}

// Calls `tick(dt, now)` at each frame of the screen while `running`; dt in seconds, at most a twentieth of one.
function useAnimation(running, tick) {
    const latest = useRef(tick);
    latest.current = tick;
    useEffect(() => {
        if (!running) return undefined;
        let handle = 0, last = performance.now();
        const loop = (now) => {
            latest.current(Math.min(0.05, (now - last) / 1000), now);
            last = now;
            handle = requestAnimationFrame(loop);
        };
        handle = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(handle);
    }, [running]);
}

// ---- The camera of a presentation ----

const FLIGHT = 1100;    // ms of a flight of the camera
const CHAT_W = 424;     // what the chat panel takes on the right of the frame (chat.js: 400 wide, 12 from the edge) and a gap
const STAGE_MARGIN = 70;    // around the screen, the presenter and the boss: room for their bubbles

// Where the readable slide goes in the frame, and the region left for the meeting room: the slide on the left when the frame is
// wide enough, else at the bottom; never under the chat panel.
function stageLayout(size, chatOpen) {
    const m = 12, usable = Math.max(280, size.width - (chatOpen ? CHAT_W : 0));
    if (usable >= 760) {
        const width = Math.min(520, Math.round(usable * 0.44));
        const height = Math.min(size.height - 2 * m, Math.max(400, Math.round(width * 0.5625) + 120));
        return { usable, card: { left: m, top: Math.round((size.height - height) / 2), width, height }, region: { x: width + 2 * m, y: 0, w: usable - width - 2 * m, h: size.height } };
    }
    const height = Math.min(340, Math.round(size.height * 0.5));
    return { usable, card: { left: m, top: size.height - height - m, width: usable - 2 * m, height }, region: { x: 0, y: 0, w: usable, h: size.height - height - 2 * m } };
}

// The view that frames the points of the world `focus` ([x, y, z]) in `region` of the frame.
function aim(focus, region) {
    const points = focus.map(p => project(...p));
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const scale = clamp(Math.min((region.w - STAGE_MARGIN * 2) / (maxX - minX), (region.h - STAGE_MARGIN * 2) / (maxY - minY)), MIN_SCALE, MAX_SCALE);
    return { scale, tx: region.x + region.w / 2 - ((minX + maxX) / 2) * scale, ty: region.y + region.h / 2 - ((minY + maxY) / 2) * scale };
}

// The view `u` of the way from `a` to `b`: the point at the middle of the frame moves straight, the zoom evenly in its ratio.
function between(a, b, u, size) {
    const cx = size.width / 2, cy = size.height / 2;
    const ax = (cx - a.tx) / a.scale, ay = (cy - a.ty) / a.scale, bx = (cx - b.tx) / b.scale, by = (cy - b.ty) / b.scale;
    const scale = a.scale * (b.scale / a.scale) ** u, x = ax + (bx - ax) * u, y = ay + (by - ay) * u;
    return { scale, tx: cx - x * scale, ty: cy - y * scale };
}

// The view that shows the whole office in the frame, with a margin.
function fit(bounds, size) {
    const margin = 24;
    const w = bounds.maxX - bounds.minX + TILE_W, h = bounds.maxY - bounds.minY + TILE_H;
    const scale = clamp(Math.min((size.width - margin * 2) / w, (size.height - margin * 2) / h), MIN_SCALE, MAX_SCALE);
    return {
        scale,
        tx: size.width / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
        ty: size.height / 2 - ((bounds.minY + bounds.maxY) / 2) * scale,
    };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// The height that takes the element down to the bottom of the window, 480 pixels at least.
// Workaround: the tab of a canvas lays its content out as a document (auto height, a margin below), so `height: 100%` has nothing to
// fill; a script cannot ask for the whole tab yet. In a tab that does not reach the bottom of the window, the tab scrolls.
// Remove this, for `height: 100%`, once CodeAlta lets a canvas fill its tab.
const BOTTOM_MARGIN = 28;   // the margin the tab keeps under its content

function useFillHeight(element) {
    const [height, setHeight] = useState(480);
    const measure = useRef(null);
    useEffect(() => {
        if (!element) return undefined;
        measure.current = () => {
            const next = Math.max(480, Math.floor(window.innerHeight - element.getBoundingClientRect().top - BOTTOM_MARGIN));
            setHeight(previous => (previous === next ? previous : next));
        };
        const onChange = () => measure.current();
        onChange();
        const observer = new ResizeObserver(onChange);
        observer.observe(element);
        window.addEventListener("resize", onChange);
        return () => { measure.current = null; observer.disconnect(); window.removeEventListener("resize", onChange); };
    }, [element]);
    // A render can move the element down (the bar above it wraps): measured again, once per render, which a drag or the wheel no
    // longer cause.
    useEffect(() => { measure.current?.(); });
    return height;
}

// The size of an element, which follows its changes.
function useSize(element) {
    const [size, setSize] = useState(null);
    useEffect(() => {
        if (!element) return undefined;
        const observer = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            if (width > 0 && height > 0) setSize(previous => (previous?.width === width && previous?.height === height ? previous : { width, height }));
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, [element]);
    return size;
}

// The wheel zooms around the pointer. The listener is the element's own, not passive, so the page does not scroll under the office.
// `getView` and `setView` are read at each event: the latest ones, without adding the listener again.
function useWheelZoom(element, getView, setView) {
    const latest = useRef(null);
    latest.current = { getView, setView };
    useEffect(() => {
        if (!element) return undefined;
        const onWheel = (event) => {
            const view = latest.current.getView();
            if (!view) return;
            event.preventDefault();
            const rect = element.getBoundingClientRect();
            const px = event.clientX - rect.left, py = event.clientY - rect.top;
            const scale = clamp(view.scale * Math.exp(-event.deltaY * 0.0015), MIN_SCALE, MAX_SCALE);
            const k = scale / view.scale;
            latest.current.setView({ scale, tx: px - (px - view.tx) * k, ty: py - (py - view.ty) * k });
        };
        element.addEventListener("wheel", onWheel, { passive: false });
        return () => element.removeEventListener("wheel", onWheel);
    }, [element]);
}
