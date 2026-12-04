// Talking to an employee in the office: a panel beside the office with what was said in its chat, and a box to write to it. The
// messages are sent as the boss's own (the user's), queued when the employee is still working on the previous one; the summaries the
// employee's sub-agents sent it show folded. The chat is read again every few seconds, more often while the employee works.
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, Classes, Spinner, TextArea } from "@blueprintjs/core";
import { Markdown, html, useAlta, useRpc, useTheme } from "codealta";

const POLL_WORKING = 1500, POLL_IDLE = 5000;

export default function ChatPanel({ employee, look, onClose, onWorking, onTalk }) {
    const alta = useAlta();
    const theme = useTheme();
    const input = useMemo(() => ({ sessionId: employee.sessionId }), [employee.sessionId]);
    const chat = useRpc("office.chat.read", input);
    const [draft, setDraft] = useState("");
    const [pending, setPending] = useState(null);   // the text being sent, shown until the chat has it
    const [error, setError] = useState(null);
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
                <span style=${{ width: 30, height: 30, borderRadius: 15, background: look?.shirt ?? "#8d99ae", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
                    ${employee.name.charAt(0).toUpperCase()}
                </span>
                <div style=${{ flex: 1, minWidth: 0 }}>
                    <div style=${{ fontWeight: 700 }}>${employee.name}</div>
                    <div className="alta-muted" style=${{ fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        ${running ? "trabajando…" : `${employee.provider}:${employee.model}${employee.effort ? "@" + employee.effort : ""}`}
                        ${employee.projects?.length ? ` · ${employee.projects.map(p => p.name).join(", ")}` : ""}
                    </div>
                </div>
                <${Button} variant="minimal" size="small" icon="share" title="Abrir en CodeAlta" onClick=${() => alta.host.openSession(employee.sessionId)} />
                <${Button} variant="minimal" size="small" icon="cross" title="Cerrar" onClick=${onClose} />
            </div>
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
        <//>`;
}
