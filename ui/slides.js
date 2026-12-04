// The presentation of an employee, flat and readable beside the office: the slide the wall screen shows (present.js keeps which),
// in large type, with its controls: the previous and next slide, the counter, the pause of the show that runs by itself, and
// **Terminar**. And the invitation of an employee that waits for the boss with a presentation. The slide looks like the wall
// screen of the meeting room (art.js `slideScreen`), dark in both themes.
import { Button, Card } from "@blueprintjs/core";
import { Icon, html } from "codealta";

const INK = { back: "#26304d", frame: "#1f2133", heading: "#f4d35e", accent: "#06d6a0", text: "#e9eef8", muted: "#aeb9d3", code: "#151827" };

// **bold** and `code` of a line, the rest as written.
function inline(text) {
    return String(text ?? "").split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean).map((part, i) =>
        part.startsWith("**") ? html`<strong key=${i} style=${{ color: "#ffffff" }}>${part.slice(2, -2)}</strong>`
            : part.startsWith("`") ? html`<code key=${i} style=${{ background: INK.code, padding: "0 4px", borderRadius: 3, color: "#8ef0c6" }}>${part.slice(1, -1)}</code>`
                : part);
}

function Slide({ slide }) {
    return html`
        <div>
            <div style=${{ color: INK.heading, fontSize: 26, fontWeight: 800, lineHeight: 1.2 }}>${inline(slide.heading)}</div>
            <div style=${{ width: 56, height: 4, background: INK.accent, borderRadius: 2, margin: "10px 0 16px" }} />
            ${slide.big && html`
                <div style=${{ display: "flex", alignItems: "baseline", gap: 14, margin: "0 0 14px", flexWrap: "wrap" }}>
                    <span style=${{ color: "#ffffff", fontSize: 54, fontWeight: 900, lineHeight: 1 }}>${slide.big}</span>
                    ${slide.caption && html`<span style=${{ color: INK.muted, fontSize: 17, fontWeight: 600 }}>${inline(slide.caption)}</span>`}
                </div>`}
            ${slide.bullets?.length > 0 && html`
                <ul style=${{ margin: 0, padding: 0, listStyle: "none" }}>
                    ${slide.bullets.map((bullet, i) => html`
                        <li key=${i} style=${{ display: "flex", gap: 10, color: INK.text, fontSize: 18, lineHeight: 1.4, margin: "0 0 8px" }}>
                            <span style=${{ flex: "none", width: 8, height: 8, marginTop: 9, borderRadius: 2, background: INK.accent }} />
                            <span>${inline(bullet)}</span>
                        </li>`)}
                </ul>`}
            ${slide.quote && html`
                <blockquote style=${{ margin: "12px 0 0", padding: "4px 0 4px 14px", borderLeft: `4px solid ${INK.heading}`, color: INK.muted, fontSize: 17, fontStyle: "italic" }}>
                    ${inline(slide.quote)}
                </blockquote>`}
            ${slide.code && html`
                <pre style=${{ margin: "12px 0 0", padding: "10px 12px", background: INK.code, color: "#8ef0c6", borderRadius: 6, fontSize: 13, lineHeight: 1.45, overflowX: "auto", whiteSpace: "pre" }}>${slide.code}</pre>`}
        </div>`;
}

/**
 * The slide of the show under way (`show`, from present.js `state()`) at `box` { left, top, width, height } in the frame, with its
 * controls.
 */
export function SlideDeck({ show, box, onPrev, onNext, onToggleAuto, onEnd }) {
    const { slides, index, phase } = show;
    const slide = slides[index];
    const talking = phase === "talk";
    const body = phase === "gather"
        ? html`
            <div style=${{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%", textAlign: "center", gap: 14 }}>
                <div style=${{ color: INK.heading, fontSize: 28, fontWeight: 800, lineHeight: 1.2 }}>${inline(show.title)}</div>
                <div style=${{ width: 56, height: 4, background: INK.accent, borderRadius: 2, margin: "0 auto" }} />
                <div style=${{ color: INK.muted, fontSize: 15 }}>${show.name} y vos van a la sala de reuniones…</div>
            </div>`
        : phase === "clap"
            ? html`<div style=${{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: INK.heading, fontSize: 30, fontWeight: 800 }}>¡Fin! 👏</div>`
            : html`<${Slide} key=${index} slide=${slide} />`;
    const dark = { color: INK.text };
    return html`
        <${Card} elevation=${4} style=${{ position: "absolute", ...box, padding: 0, display: "flex", flexDirection: "column", overflow: "hidden", background: INK.back, border: `3px solid ${INK.frame}`, color: INK.text }}>
            <div style=${{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", fontSize: 12, color: INK.muted, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                <${Icon} name="presentation" size=${14} />
                <span style=${{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}><strong style=${dark}>${show.name}</strong> · ${show.title}</span>
                <span>${index + 1} / ${slides.length}</span>
            </div>
            <div style=${{ flex: 1, minHeight: 0, overflowY: "auto", padding: "18px 22px" }}>${body}</div>
            ${talking && show.auto && html`
                <div style=${{ height: 3, background: "rgba(255,255,255,0.08)" }}>
                    <div key=${`${index}:${show.remaining}`} style=${{ height: "100%", background: INK.accent, transformOrigin: "left",
                        animation: `office-slide-time ${show.remaining}ms linear forwards`, transform: `scaleX(${1 - show.remaining / show.duration})` }} />
                </div>`}
            <style>${`@keyframes office-slide-time { to { transform: scaleX(1); } }`}</style>
            <div style=${{ display: "flex", alignItems: "center", gap: 6, padding: "8px 10px", background: INK.frame }}>
                <${Button} variant="minimal" icon="chevron-left" title="Anterior (←)" disabled=${!talking || index === 0} onClick=${onPrev} style=${dark} />
                <${Button} variant="minimal" icon="chevron-right" title=${phase === "gather" ? "Empezar ya (Espacio)" : "Siguiente (→ o Espacio)"} disabled=${phase === "clap"} onClick=${onNext} style=${dark} />
                <${Button} variant="minimal" icon=${show.auto ? "pause" : "play"} title=${show.auto ? "Pausar: pasar las diapositivas a mano" : "Seguir solo"} disabled=${!talking}
                    onClick=${onToggleAuto} style=${dark} />
                <span style=${{ flex: 1, fontSize: 11, color: INK.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>← → Espacio · Esc termina</span>
                <${Button} intent="primary" icon="stop" text="Terminar" disabled=${phase === "clap"} onClick=${onEnd} />
            </div>
        <//>`;
}

/**
 * An employee waits for the boss with a presentation: see it now, or later (from its chat panel). At the bottom of the frame: the
 * call of the employee shows above its head, at the back of the office.
 */
export function Invitation({ invite, maxWidth, dark, onAccept, onLater }) {
    return html`
        <${Card} elevation=${3} style=${{ position: "absolute", bottom: 12, left: 12, maxWidth, padding: "10px 12px", display: "flex", alignItems: "center", gap: 12,
            background: dark ? "#2f343c" : "#ffffff", color: dark ? "#f6f7f9" : "#1c2127" }}>
            <span style=${{ fontSize: 24 }}>📊</span>
            <div style=${{ minWidth: 0 }}>
                <div style=${{ fontWeight: 700 }}>${invite.name} preparó una presentación</div>
                <div className="alta-muted" style=${{ fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>«${invite.title}» · te espera en la sala de reuniones</div>
            </div>
            <${Button} intent="primary" icon="play" text="Ver presentación" onClick=${onAccept} />
            <${Button} variant="minimal" text="Más tarde" onClick=${onLater} />
        <//>`;
}
