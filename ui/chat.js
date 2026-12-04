// Talking to an employee in the office: a panel beside the office with what was said in its chat, and a box to write to it. The
// messages are sent as the boss's own (the user's), queued when the employee is still working on the previous one; the summaries the
// employee's sub-agents sent it show folded. The chat is read again every few seconds, more often while the employee works. The badge
// of the header opens the description of its job, which the boss rewrites there: the next prompt of the chat runs with the new one.
// The pencil on its avatar opens its card (card.js): its model, its job description, and the icon and color of its avatar. The button
// beside the job's badge fires the employee, once the boss confirms; before it, when the employee prepared a presentation, a button
// shows it in the meeting room (green while the boss has not seen it).
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, Checkbox, Classes, Spinner, TextArea } from "@blueprintjs/core";
import { Icon, Markdown, html, useAlta, useRpc, useTheme } from "codealta";
import EmployeeCard, { Avatar, FireAlert } from "./card.js";

const POLL_WORKING = 1500, POLL_IDLE = 5000;
const MAX_JOB = 4000;   // as plugin.cs takes it

// The job description of the employee, to rewrite (empty removes it), and whether it reads the employee handbook.
function JobEditor({ employee, onDone }) {
    const alta = useAlta();
    const current = employee.instructions ?? "";
    const reads = employee.readsHandbook ?? true;
    const [text, setText] = useState(current);
    const [readsHandbook, setReadsHandbook] = useState(reads);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            await alta.rpc.invoke("office.job", { sessionId: employee.sessionId, text: text.trim() || null, readsHandbook }, { signal: alta.closed });
            alta.host.notify(`El puesto de ${employee.name} cambió: su próximo mensaje ya lo usa.`, { tone: "success" });
            onDone();
        } catch (failure) {
            setError(failure?.message ?? String(failure));
            setSaving(false);
        }
    };

    return html`
        <div style=${{ padding: "10px 12px", borderBottom: "1px solid rgba(128,128,128,0.25)" }}>
            <div style=${{ fontWeight: 600, marginBottom: 2 }}>Descripción del puesto</div>
            <div className="alta-muted" style=${{ fontSize: 12, marginBottom: 6 }}>Su rol, sus objetivos y las reglas que son solo suyas. Va con cada mensaje de su chat.</div>
            <${TextArea} fill autoFocus rows=${6} maxLength=${MAX_JOB} value=${text} style=${{ resize: "vertical", fontFamily: "inherit" }}
                placeholder="Ej.: Eres la responsable de QA: antes de dar algo por terminado, pide que se prueben los cambios."
                onChange=${e => setText(e.target.value)} />
            <${Checkbox} checked=${readsHandbook} onChange=${() => setReadsHandbook(!readsHandbook)} style=${{ margin: "8px 0 0" }}
                label="Leer Manual del Empleado" />
            ${error && html`<div style=${{ color: "#e5484d", fontSize: 12, marginTop: 6 }}>${error}</div>`}
            <div style=${{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
                <span className="alta-muted" style=${{ flex: 1, fontSize: 12 }}>${text.length} / ${MAX_JOB}</span>
                <${Button} size="small" text="Cancelar" onClick=${onDone} />
                <${Button} size="small" intent="primary" text="Guardar" loading=${saving} disabled=${text.trim() === current && readsHandbook === reads} onClick=${save} />
            </div>
        </div>`;
}

// `presentation` is the last one the employee prepared (plugin.cs), or null; `onPresent` shows it in the meeting room, again if seen.
export default function ChatPanel({ employee, look, presentation, presenting, onPresent, onClose, onWorking, onTalk }) {
    const alta = useAlta();
    const theme = useTheme();
    const input = useMemo(() => ({ sessionId: employee.sessionId }), [employee.sessionId]);
    const chat = useRpc("office.chat.read", input);
    const [draft, setDraft] = useState("");
    const [pending, setPending] = useState(null);   // the text being sent, shown until the chat has it
    const [error, setError] = useState(null);
    const [editingJob, setEditingJob] = useState(false);
    const [editing, setEditing] = useState(false);
    const [firing, setFiring] = useState(false);
    const list = useRef(null);

    const messages = chat.data?.messages ?? [];
    const running = !!chat.data?.running || !!pending;

    // Read again while the panel is open: often while the employee works, now and then otherwise.
    useEffect(() => {
        const timer = setInterval(() => chat.reload(), running ? POLL_WORKING : POLL_IDLE);
        return () => clearInterval(timer);
    }, [running, employee.sessionId]);

    // The employee at its desk types while it works, and speaks when an answer comes.
    useEffect(() => { onWorking?.(running); }, [running]);
    const answers = messages.filter(m => m.role === "employee").length;
    const seenAnswers = useRef(null);
    useEffect(() => {
        if (seenAnswers.current !== null && answers > seenAnswers.current) onTalk?.();
        seenAnswers.current = answers;
    }, [answers]);
    useEffect(() => () => onWorking?.(false), []);

    // The last message in view.
    useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [messages.length, pending, running]);

    const send = async () => {
        const text = draft.trim();
        if (!text || pending) return;
        setPending(text);
        setDraft("");
        setError(null);
        try {
            await alta.rpc.invoke("office.chat.send", { sessionId: employee.sessionId, text }, { signal: alta.closed });
        } catch (failure) {
            setError(failure?.message ?? String(failure));
            setDraft(text);
        }
        setPending(null);
        chat.reload();
    };

    const bubble = (message) => {
        if (message.role === "subagent") {
            return html`
                <details key=${message.sequence} style=${{ margin: "6px 0", fontSize: 12 }}>
                    <summary className="alta-muted" style=${{ cursor: "pointer" }}>Resumen de un sub-agente</summary>
                    <div style=${{ padding: "6px 10px", borderLeft: "3px solid rgba(128,128,128,0.4)", marginTop: 4 }}><${Markdown} source=${message.text} /></div>
                </details>`;
        }
        const mine = message.role === "boss";
        return html`
            <div key=${message.sequence} style=${{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", margin: "6px 0" }}>
                <div style=${{
                    maxWidth: "85%", padding: "8px 12px", borderRadius: 12, overflowWrap: "anywhere",
                    background: mine ? "#2d72d2" : theme.dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)",
                    color: mine ? "#ffffff" : undefined,
                    borderBottomRightRadius: mine ? 4 : 12, borderBottomLeftRadius: mine ? 12 : 4,
                }}>
                    ${mine ? html`<div style=${{ whiteSpace: "pre-wrap" }}>${message.text}</div>` : html`<${Markdown} source=${message.text} />`}
                </div>
            </div>`;
    };

    return html`
        <${Card} elevation=${3} className=${theme.dark ? Classes.DARK : ""}
            style=${{ position: "absolute", top: 12, right: 12, bottom: 12, width: 400, maxWidth: "calc(100% - 24px)", display: "flex", flexDirection: "column", padding: 0, overflow: "hidden" }}>
            <div style=${{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderBottom: "1px solid rgba(128,128,128,0.25)" }}>
                <button type="button" title="Tarjeta del Empleado" onClick=${() => setEditing(true)}
                    style=${{ position: "relative", padding: 0, border: "none", background: "none", cursor: "pointer", display: "inline-flex", color: "inherit" }}>
                    <${Avatar} employee=${employee} look=${look} />
                    <span style=${{ position: "absolute", right: -4, bottom: -4, width: 16, height: 16, borderRadius: 8, display: "inline-flex", alignItems: "center", justifyContent: "center",
                        background: theme.dark ? "#383e47" : "#ffffff", color: theme.dark ? "#f6f7f9" : "#1c2127", boxShadow: "0 0 0 1px rgba(128,128,128,0.45)" }}>
                        <${Icon} name="pencil" size=${10} />
                    </span>
                </button>
                <div style=${{ flex: 1, minWidth: 0 }}>
                    <div style=${{ fontWeight: 700 }}>${employee.name}</div>
                    <div className="alta-muted" style=${{ fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        ${running ? "trabajando…" : `${employee.provider}:${employee.model}${employee.effort ? "@" + employee.effort : ""}`}
                        ${employee.projects?.length ? ` · ${employee.projects.map(p => p.name).join(", ")}` : ""}
                    </div>
                </div>
                <${Button} variant="minimal" size="small" icon="id-number" active=${editingJob} intent=${employee.instructions ? "primary" : "none"}
                    title=${employee.instructions ? "Descripción del puesto" : "Sin descripción del puesto: escribir una"} onClick=${() => setEditingJob(!editingJob)} />
                ${presentation && html`<${Button} variant="minimal" size="small" icon=${html`<${Icon} name="presentation" size=${16} />`}
                    intent=${presentation.pending ? "success" : "none"} disabled=${running || presenting} onClick=${onPresent}
                    title=${running ? `${employee.name} está trabajando: la presentación, después` : `${presentation.pending ? "Ver la presentación" : "Ver de nuevo la presentación"} «${presentation.title}» en la sala de reuniones`} />`}
                <${Button} variant="minimal" size="small" icon="blocked-person" intent="danger" title=${`Despedir a ${employee.name}`} onClick=${() => setFiring(true)} />
                <${Button} variant="minimal" size="small" icon="share" title="Abrir en CodeAlta" onClick=${() => alta.host.openSession(employee.sessionId)} />
                <${Button} variant="minimal" size="small" icon="cross" title="Cerrar" onClick=${onClose} />
            </div>
            ${editingJob && html`<${JobEditor} employee=${employee} onDone=${() => setEditingJob(false)} />`}
            <div ref=${list} style=${{ flex: 1, overflowY: "auto", padding: "8px 12px" }}>
                ${chat.loading && !chat.data ? html`<${Spinner} size=${20} />` : null}
                ${chat.error && !chat.data ? html`<div className="alta-muted">No se pudo leer el chat: ${chat.error.message}</div>` : null}
                ${chat.data && messages.length === 0 && !pending
                    ? html`<div className="alta-muted" style=${{ textAlign: "center", marginTop: 24 }}>Todavía no le dijiste nada a ${employee.name}. Dale una tarea.</div>`
                    : null}
                ${messages.map(bubble)}
                ${pending && bubble({ sequence: "pending", role: "boss", text: pending })}
                ${running && html`<div className="alta-muted" style=${{ fontSize: 12, margin: "6px 0" }}>${employee.name} está trabajando…</div>`}
            </div>
            <div style=${{ padding: 10, borderTop: "1px solid rgba(128,128,128,0.25)" }}>
                ${error && html`<div style=${{ color: "#e5484d", fontSize: 12, marginBottom: 6 }}>${error}</div>`}
                <div style=${{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                    <${TextArea} fill autoResize value=${draft} placeholder=${`Escribile a ${employee.name}…`} style=${{ maxHeight: 160, fontFamily: "inherit", resize: "none" }}
                        onChange=${e => setDraft(e.target.value)}
                        onKeyDown=${e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
                    <${Button} intent="primary" icon="send-message" title="Enviar (Enter)" disabled=${!draft.trim() || !!pending} onClick=${send} />
                </div>
            </div>
            ${editing && html`<${EmployeeCard} employee=${employee} look=${look} onClose=${() => setEditing(false)} />`}
            ${firing && html`<${FireAlert} employee=${employee} dark=${theme.dark} onClose=${() => setFiring(false)} />`}
        <//>`;
}
