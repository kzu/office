// The office canvas: the layout the plugin holds (plugin.cs), drawn in an isometric view in the manner of a life simulation game.
//
// The plugin sends the office with `office.get` and then `office.watch`; this component only draws it. iso.js builds the scene (floors,
// rugs, walls and furniture as boxes sorted back to front); this file draws it as SVG and handles the view: drag to pan, the wheel to
// zoom, the walls up, cut away or down, and the room under the pointer.
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, ButtonGroup, Callout, Tag } from "@blueprintjs/core";
import { html, useRpc, useStream, useTheme, useVisible } from "codealta";
import { TILE_H, TILE_W, WALL_MODES, boxPolygons, buildScene, foliageCircles, project, roomAtPoint, unproject } from "./iso.js";

const MIN_SCALE = 0.35, MAX_SCALE = 3;
const WALL_LABELS = { up: "Walls up", cutaway: "Cutaway", down: "Walls down" };

export default function Office() {
    const theme = useTheme();
    useVisible();   // a hidden tab pauses the stream below; read before any early return
    const first = useRpc("office.get");
    const live = useStream("office.watch");
    const snapshot = live.latest ?? first.data;
    const layout = snapshot?.layout;

    const [wallMode, setWallMode] = useState("cutaway");
    const [labels, setLabels] = useState(true);
    const [hover, setHover] = useState(null);
    const root = useRef(null);
    const height = useFillHeight(root);
    const frame = useRef(null);
    const size = useSize(frame);
    const [view, setView] = useState(null);   // { scale, tx, ty }; null until fitted to the frame

    const scene = useMemo(() => (layout ? buildScene(layout, wallMode) : null), [layout, wallMode]);
    const fitted = useMemo(() => (scene && size ? fit(scene.bounds, size) : null), [scene, size]);
    const current = view ?? fitted;

    // The drawing does not change with the view or the pointer: it is made once per scene and kept.
    const drawing = useMemo(() => (scene ? draw(scene) : null), [scene]);

    useWheelZoom(frame, current, setView);
    const drag = useRef(null);

    if (!layout) {
        const error = first.error ?? live.error;
        return html`<div ref=${root} style=${{ height, padding: 16 }}>
            ${error ? html`<${Callout} intent="danger" title="The office did not open">${error.message}<//>` : html`<span className="alta-muted">Opening the office…</span>`}
        </div>`;
    }

    const toWorld = (event) => {
        const rect = frame.current.getBoundingClientRect();
        return unproject((event.clientX - rect.left - current.tx) / current.scale, (event.clientY - rect.top - current.ty) / current.scale);
    };

    const onPointerDown = (event) => {
        if (event.button !== 0 || !current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, start: current };
    };
    const onPointerMove = (event) => {
        if (drag.current) {
            const { x, y, start } = drag.current;
            setView({ ...start, tx: start.tx + event.clientX - x, ty: start.ty + event.clientY - y });
            return;
        }
        if (!current) return;
        const [wx, wy] = toWorld(event);
        const room = roomAtPoint(layout, wx, wy);
        const tile = room ? { x: Math.floor(wx), y: Math.floor(wy) } : null;
        setHover(previous => (previous?.room === room && previous?.tile?.x === tile?.x && previous?.tile?.y === tile?.y ? previous : { room, tile }));
    };
    const onPointerUp = (event) => {
        drag.current = null;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
    };

    const highlight = current && hover?.tile && (() => {
        const { x, y } = hover.tile;
        const corners = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([px, py]) => project(px, py, 0).join(",")).join(" ");
        return html`<polygon points=${corners} fill="rgba(255,255,255,0.18)" stroke="#ffffff" strokeWidth=${1.5 / current.scale} pointerEvents="none" />`;
    })();

    const textColor = theme.dark ? "#ffffff" : "#1f2328";
    const halo = theme.dark ? "rgba(0,0,0,0.65)" : "rgba(255,255,255,0.85)";

    return html`
        <div ref=${root} style=${{ display: "flex", flexDirection: "column", height }}>
            <div style=${{ display: "flex", gap: 8, alignItems: "center", padding: "8px 12px", flexWrap: "wrap" }}>
                <strong>${layout.name}</strong>
                <${Tag} minimal round>${layout.desks.length} desks<//>
                <${Tag} minimal round>${layout.rooms.length} rooms<//>
                <span style=${{ flex: 1 }} />
                ${hover?.room && html`<span className="alta-muted">${hover.room.name} · ${hover.tile.x}, ${hover.tile.y}</span>`}
                <${ButtonGroup}>
                    ${WALL_MODES.map(mode => html`<${Button} key=${mode} size="small" active=${wallMode === mode} onClick=${() => setWallMode(mode)}>${WALL_LABELS[mode]}<//>`)}
                <//>
                <${Button} size="small" icon="tag" active=${labels} onClick=${() => setLabels(!labels)}>Labels<//>
                <${Button} size="small" icon="zoom-to-fit" onClick=${() => setView(null)}>Fit<//>
            </div>
            <div ref=${frame}
                style=${{ flex: 1, position: "relative", overflow: "hidden", cursor: drag.current ? "grabbing" : "grab", background: theme.surface, touchAction: "none" }}
                onPointerDown=${onPointerDown} onPointerMove=${onPointerMove} onPointerUp=${onPointerUp} onPointerLeave=${() => setHover(null)}>
                <svg width="100%" height="100%" style=${{ position: "absolute", inset: 0, display: "block" }} role="img" aria-label=${`Isometric plan of ${layout.name}`}>
                    ${current && html`<g transform=${`translate(${current.tx} ${current.ty}) scale(${current.scale})`}>
                        ${drawing}
                        ${highlight}
                        ${labels && scene.labels.map(label => html`
                            <text key=${label.key} x=${label.x} y=${label.y} textAnchor="middle" dominantBaseline="middle" pointerEvents="none"
                                style=${{ font: `600 ${13 / Math.max(current.scale, 0.6)}px ${theme.fontFamily}`, fill: textColor, stroke: halo, strokeWidth: 3 / Math.max(current.scale, 0.6), paintOrder: "stroke" }}>${label.text}</text>`)}
                    </g>`}
                </svg>
            </div>
        </div>`;
}

// The SVG of a scene: floor tiles, then what lies on the floor, then the boxes from the back to the front.
function draw(scene) {
    return html`
        <g>
            ${scene.floors.map(tile => html`<polygon key=${tile.key} points=${tile.points} fill=${tile.fill} stroke=${tile.fill} strokeWidth="0.6" />`)}
            ${scene.flats.map(flat => html`<polygon key=${flat.key} points=${flat.points} fill=${flat.fill} stroke=${flat.stroke ?? "none"} strokeWidth="1.2" />`)}
            ${scene.items.map(item => item.foliage
                ? html`<g key=${item.key}>${foliageCircles(item).map(c => html`<circle key=${c.key} cx=${c.cx} cy=${c.cy} r=${c.r} fill=${c.fill} stroke="rgba(0,0,0,0.12)" strokeWidth="0.8" />`)}</g>`
                : html`<g key=${item.key}>${boxPolygons(item).map((p, i) => html`<polygon key=${i} points=${p.points} fill=${p.fill} stroke=${p.stroke ?? "rgba(0,0,0,0.18)"} strokeWidth=${p.stroke ? 1.2 : 0.5} strokeLinejoin="round" />`)}</g>`)}
        </g>`;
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

function useFillHeight(ref) {
    const [height, setHeight] = useState(480);
    useEffect(() => {
        const element = ref.current;
        if (!element) return undefined;
        const measure = () => {
            const next = Math.max(480, Math.floor(window.innerHeight - element.getBoundingClientRect().top - BOTTOM_MARGIN));
            setHeight(previous => (previous === next ? previous : next));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        window.addEventListener("resize", measure);
        return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
    });
    return height;
}

// The size of an element, which follows its changes.
function useSize(ref) {
    const [size, setSize] = useState(null);
    useEffect(() => {
        const element = ref.current;
        if (!element) return undefined;
        const observer = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            if (width > 0 && height > 0) setSize(previous => (previous?.width === width && previous?.height === height ? previous : { width, height }));
        });
        observer.observe(element);
        return () => observer.disconnect();
    });
    return size;
}

// The wheel zooms around the pointer. The listener is the element's own, not passive, so the page does not scroll under the office.
function useWheelZoom(ref, current, setView) {
    const latest = useRef(current);
    latest.current = current;
    useEffect(() => {
        const element = ref.current;
        if (!element) return undefined;
        const onWheel = (event) => {
            const view = latest.current;
            if (!view) return;
            event.preventDefault();
            const rect = element.getBoundingClientRect();
            const px = event.clientX - rect.left, py = event.clientY - rect.top;
            const scale = clamp(view.scale * Math.exp(-event.deltaY * 0.0015), MIN_SCALE, MAX_SCALE);
            const k = scale / view.scale;
            setView({ scale, tx: px - (px - view.tx) * k, ty: py - (py - view.ty) * k });
        };
        element.addEventListener("wheel", onWheel, { passive: false });
        return () => element.removeEventListener("wheel", onWheel);
    });
}
