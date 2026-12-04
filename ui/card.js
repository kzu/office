// The card of an employee, opened by the pencil on its avatar: its model (the model chip: provider, model and reasoning effort), its
// job description (which the plugin gives its chat with each prompt), the icon and the color of its avatar. A new provider moves the chat at
// once, which CodeAlta refuses while it works; the model and the effort go with the next message sent from the office. Its "Despedir",
// like the one of the chat panel, fires the employee once the boss confirms (FireAlert).
import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Callout, Classes, Dialog, DialogBody, DialogFooter, FormGroup, InputGroup, Spinner, TextArea } from "@blueprintjs/core";
import { Icon, html, useAlta, useRpc, useTheme } from "codealta";
import { icons as lucideIcons } from "lucide-react";
import ModelChip from "./model-chip.js";

const MAX_INSTRUCTIONS = 4000;   // as plugin.cs takes them
const MAX_FOUND = 120;           // the icons a search of the card shows at most; "…" shows them all
const STEP = 180;                // the icons the browser adds each time its end comes into view

// The icons the card offers first, Lucide names: the work of an office, a factory or a company. None is the initial of the name.
const ICONS = [
    "user", "users", "briefcase", "building-2", "factory", "warehouse", "store", "handshake", "presentation", "chart-line", "calculator",
    "banknote", "file-text", "clipboard-check", "calendar", "mail", "phone", "headset", "megaphone", "laptop", "code", "wrench", "hard-hat",
    "truck",
];

// One of those icons, by chance: the one a new employee starts with.
export const randomIcon = () => ICONS[Math.floor(Math.random() * ICONS.length)];

// Every Lucide icon, by the kebab-case name `Icon` of codealta takes: it turns each part of the name to a capital and looks it up in
// the same `icons` of lucide-react. A name that would not come back to its key is left out. Built once, when a card first opens.
let allIcons = null;
const toPascal = name => name.split("-").map(part => part[0].toUpperCase() + part.slice(1)).join("");
function iconNames() {
    allIcons ??= Object.keys(lucideIcons)
        .map(key => [key, key.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z])([A-Z][a-z])/g, "$1-$2").toLowerCase()])
        .filter(([key, name]) => toPascal(name) === key)
        .map(([, name]) => name)
        .sort();
    return allIcons;
}

// The icons whose name holds every word of a search (in English: "truck", "chart pie"); all of them for an empty one.
function findIcons(query) {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? iconNames().filter(name => words.every(word => name.includes(word))) : iconNames();
}

// The colors an avatar can take; none is the color of the employee's shirt.
const COLORS = ["#e5484d", "#f76b15", "#d6a400", "#30a46c", "#12a594", "#0090ff", "#3e63dd", "#8e4ec6", "#d6409f", "#8d6e63", "#6b7280", "#65a30d"];

// The round avatar of an employee: its icon, else its initial, on its color, else the color of its shirt.
export function Avatar({ employee, look, icon = employee.icon, color = employee.color, size = 30 }) {
    return html`
        <span style=${{ width: size, height: size, borderRadius: size / 2, background: color ?? look?.shirt ?? "#8d99ae", color: "#fff", flex: "none",
            display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: size * 0.45 }}>
            ${icon ? html`<${Icon} name=${icon} size=${Math.round(size * 0.55)} />` : employee.name.charAt(0).toUpperCase()}
        </span>`;
}

export function ColorPicker({ look, value, onChange }) {
    const swatch = (color) => html`
        <button key=${color ?? "shirt"} type="button" title=${color ?? "El color de su camisa"} onClick=${() => onChange(color)}
            style=${{ width: 26, height: 26, borderRadius: 13, cursor: "pointer", padding: 0, background: color ?? look?.shirt ?? "#8d99ae",
                border: "none", color: "inherit", outline: value === color ? "2px solid currentColor" : "none", outlineOffset: 2 }} />`;
    return html`<div style=${{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>${swatch(null)}${COLORS.map(swatch)}</div>`;
}

// The icons of the office, with the one chosen when it is another, then "…", which opens the browser of every icon; or, while a
// search is written, the icons it finds, and "…" opens the browser on that search.
export function IconPicker({ employee, look, color, value, onChange, dark }) {
    const [query, setQuery] = useState("");
    const [browsing, setBrowsing] = useState(false);
    const searching = query.trim().length > 0;
    const found = useMemo(() => (searching ? findIcons(query) : null), [query]);
    const shown = found ? found.slice(0, MAX_FOUND) : value && !ICONS.includes(value) ? [value, ...ICONS] : ICONS;
    const cell = (name, content) => html`
        <${Button} key=${name ?? "initial"} variant=${value === name ? "outlined" : "minimal"} intent=${value === name ? "primary" : "none"}
            title=${name ?? "La inicial del nombre"} onClick=${() => onChange(name)} style=${{ width: 36, height: 36, padding: 0 }}>${content}<//>`;
    return html`
        <div>
            <${InputGroup} leftIcon="search" small type="search" value=${query} onChange=${e => setQuery(e.target.value)} style=${{ marginBottom: 6 }}
                placeholder=${`Buscar entre los ${iconNames().length} iconos de Lucide, en inglés: truck, chart, factory…`} />
            <div style=${{ display: "flex", flexWrap: "wrap", gap: 4, alignContent: "flex-start", ...(found ? { height: 124, overflowY: "auto" } : {}) }}>
                ${!found && cell(null, html`<${Avatar} employee=${employee} look=${look} icon=${null} color=${color} size=${24} />`)}
                ${shown.map(name => cell(name, html`<${Icon} name=${name} size=${18} />`))}
                ${found?.length === 0 && html`<span className="alta-muted" style=${{ padding: 8 }}>Ningún icono se llama así.</span>`}
                ${found?.length !== 0 && html`<${Button} key="more" variant="minimal" title="Todos los iconos" onClick=${() => setBrowsing(true)}
                    style=${{ width: 36, height: 36, padding: 0 }}><${Icon} name="ellipsis" size=${18} /><//>`}
            </div>
            ${found?.length > MAX_FOUND && html`<div className="alta-muted" style=${{ fontSize: 12, marginTop: 4 }}>
                ${found.length} iconos: se ven los primeros ${MAX_FOUND}; «…» los muestra todos.</div>`}
            ${browsing && html`<${IconBrowser} value=${value} initialQuery=${query} dark=${dark}
                onPick=${name => { onChange(name); setBrowsing(false); }} onClose=${() => setBrowsing(false)} />`}
        </div>`;
}

// Every Lucide icon with its name, in a list that grows as it scrolls (STEP more each time its end comes into view), and the search.
// A click chooses the icon and closes it.
function IconBrowser({ value, initialQuery, dark, onPick, onClose }) {
    const [query, setQuery] = useState(initialQuery);
    const [count, setCount] = useState(STEP);
    const [scroller, setScroller] = useState(null);
    const [end, setEnd] = useState(null);
    const found = useMemo(() => findIcons(query), [query]);

    // A new search starts at the top, with the first icons.
    useEffect(() => { setCount(STEP); scroller?.scrollTo({ top: 0 }); }, [query]);
    // The end in view (or near it) adds icons. Observed again after each addition: an end still in view adds more.
    useEffect(() => {
        if (!scroller || !end) return undefined;
        const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setCount(c => c + STEP); }, { root: scroller, rootMargin: "300px" });
        observer.observe(end);
        return () => observer.disconnect();
    }, [scroller, end, count, found]);

    return html`
        <${Dialog} isOpen title="Iconos" icon="grid-view" onClose=${onClose} className=${dark ? Classes.DARK : ""} style=${{ width: 760 }}>
            <${DialogBody}>
                <${InputGroup} leftIcon="search" type="search" autoFocus value=${query} onChange=${e => setQuery(e.target.value)}
                    placeholder="Buscar por nombre, en inglés: truck, chart pie, factory…"
                    rightElement=${html`<span className="alta-muted" style=${{ fontSize: 12, padding: "0 10px", lineHeight: "30px" }}>${found.length} iconos</span>`} />
                <div ref=${setScroller} style=${{ height: 440, overflowY: "auto", marginTop: 8 }}>
                    <div style=${{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))", gap: 4 }}>
                        ${found.slice(0, count).map(name => html`
                            <${Button} key=${name} variant=${value === name ? "outlined" : "minimal"} intent=${value === name ? "primary" : "none"}
                                title=${name} onClick=${() => onPick(name)} style=${{ height: 60, padding: 4, display: "flex" }}>
                                <span style=${{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, width: 64 }}>
                                    <${Icon} name=${name} size=${22} />
                                    <span className="alta-muted" style=${{ fontSize: 10, maxWidth: 64, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>${name}</span>
                                </span>
                            <//>`)}
                    </div>
                    ${found.length === 0 && html`<div className="alta-muted" style=${{ padding: 12 }}>Ningún icono se llama así.</div>`}
                    ${count < found.length && html`<div ref=${setEnd} style=${{ height: 1 }} />`}
                </div>
            <//>
        <//>`;
}

// Asks the boss to confirm, then fires the employee (`office.fire`): the desk is free again and the chat is archived, with its history.
// The office drops the employee at once, and with it the panel and the card that opened this.
export function FireAlert({ employee, dark, onClose }) {
    const alta = useAlta();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const fire = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await alta.rpc.invoke("office.fire", { sessionId: employee.sessionId }, { signal: alta.closed });
            alta.host.notify(`Despediste a ${employee.name}.`, { tone: "success" });
            onClose();
        } catch (failure) {
            setError(failure?.message ?? String(failure));
            setBusy(false);
        }
    };

    return html`
        <${Alert} isOpen intent="danger" icon="blocked-person" className=${dark ? Classes.DARK : ""} loading=${busy}
            confirmButtonText="Despedir" cancelButtonText="Cancelar" canEscapeKeyCancel=${!busy} onConfirm=${fire} onCancel=${onClose}>
            <p>¿Despedir a <b>${employee.name}</b>?</p>
            <p className="alta-muted">Deja su escritorio y su chat se archiva: el historial queda, y CodeAlta puede restaurarlo.</p>
            ${error && html`<${Callout} intent="danger">${error}<//>`}
        <//>`;
}

export default function EmployeeCard({ employee, look, onClose }) {
    const alta = useAlta();
    const theme = useTheme();
    const hiring = useRpc("office.hiring");
    const providers = hiring.data?.providers ?? [];

    // What the card shows: the employee as it is until the user changes something.
    const [choice, setChoice] = useState(null);   // { providerId, modelId, effort }
    const [instructions, setInstructions] = useState(employee.instructions ?? "");
    const [icon, setIcon] = useState(employee.icon ?? null);
    const [color, setColor] = useState(employee.color ?? null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [firing, setFiring] = useState(false);
    const value = choice ?? { providerId: employee.provider, modelId: employee.model, effort: employee.effort ?? "" };

    const save = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await alta.rpc.invoke("office.update", {
                sessionId: employee.sessionId, provider: value.providerId, model: value.modelId, effort: value.effort || null,
                instructions: instructions.trim() || null, icon, color,
            }, { signal: alta.closed });
            alta.host.notify(`Se guardó la tarjeta de ${employee.name}.`, { tone: "success" });
            onClose();
        } catch (failure) {
            setError(failure?.message ?? String(failure));
            setBusy(false);
        }
    };

    const body = hiring.loading && !hiring.data
        ? html`<${Spinner} size=${24} />`
        : hiring.error
            ? html`<${Callout} intent="danger" title="No se pudieron leer los modelos">${hiring.error.message}<//>`
            : html`
                <div style=${{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                    <${Avatar} employee=${employee} look=${look} icon=${icon} color=${color} size=${48} />
                    <div style=${{ flex: 1, minWidth: 0 }}>
                        <div style=${{ fontWeight: 700, fontSize: 16 }}>${employee.name}</div>
                        <div className="alta-muted" style=${{ fontSize: 12 }}>
                            ${employee.projects?.length ? employee.projects.map(p => p.name).join(", ") : "Sin proyectos: trabaja en su chat."}
                        </div>
                    </div>
                    <${Button} intent="danger" variant="outlined" icon="blocked-person" text="Despedir" disabled=${busy} onClick=${() => setFiring(true)} />
                </div>
                <${FormGroup} label="Modelo" helperText="Un proveedor nuevo se aplica ya; el modelo y el esfuerzo, desde su próximo mensaje.">
                    <${ModelChip} providers=${providers} value=${value} onChange=${setChoice} />
                <//>
                <${FormGroup} label="Descripción del puesto" labelFor="office-card-instructions"
                    helperText="Su rol, sus objetivos y las reglas que son solo suyas: van con cada mensaje.">
                    <${TextArea} id="office-card-instructions" fill rows=${3} maxLength=${MAX_INSTRUCTIONS} value=${instructions}
                        placeholder="Ej.: Eres la responsable de QA: antes de dar algo por terminado, pide que se prueben los cambios."
                        onChange=${e => setInstructions(e.target.value)} style=${{ resize: "vertical", minHeight: 70 }} />
                <//>
                <${FormGroup} label="Icono">
                    <${IconPicker} employee=${employee} look=${look} color=${color} value=${icon} onChange=${setIcon} dark=${theme.dark} />
                <//>
                <${FormGroup} label="Color">
                    <${ColorPicker} look=${look} value=${color} onChange=${setColor} />
                <//>
                ${error && html`<${Callout} intent="danger">${error}<//>`}`;

    return html`
        <${Dialog} isOpen title="Tarjeta del Empleado" icon="id-number" onClose=${onClose} className=${theme.dark ? Classes.DARK : ""} style=${{ width: 640 }}>
            <${DialogBody}>${body}<//>
            <${DialogFooter} actions=${html`
                <${Button} text="Cancelar" onClick=${onClose} />
                <${Button} intent="primary" text="Guardar" loading=${busy} disabled=${!value.modelId || !!hiring.error} onClick=${save} />`} />
            ${firing && html`<${FireAlert} employee=${employee} dark=${theme.dark} onClose=${() => setFiring(false)} />`}
        <//>`;
}
