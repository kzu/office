// The employee handbook: one text for all the employees of the office. Those who read it (the "Leer Manual del Empleado" tick of each
// one) get it with each prompt of their chat, before their own job description; a change counts from their next prompt. "Aplicar a
// todos los empleados" ticks "Leer Manual del Empleado" for every employee of the office when the boss saves, whatever each one had.
// It opens from the toolbar of the office, beside Contratar, and from the hiring form.
import { useEffect, useState } from "react";
import { Button, Callout, Checkbox, Classes, Dialog, DialogBody, DialogFooter, Spinner, TextArea } from "@blueprintjs/core";
import { html, useAlta, useRpc, useTheme } from "codealta";

const MAX_HANDBOOK = 8000;   // as plugin.cs takes it

export default function HandbookDialog({ onClose }) {
    const alta = useAlta();
    const theme = useTheme();
    const handbook = useRpc("office.handbook.read");
    const [text, setText] = useState(null);   // null until the handbook is read
    const [applyToAll, setApplyToAll] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => { if (handbook.data && text === null) setText(handbook.data.text ?? ""); }, [handbook.data]);

    const current = handbook.data?.text ?? "";
    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            await alta.rpc.invoke("office.handbook.save", { text: text.trim() || null, applyToAll }, { signal: alta.closed });
            alta.host.notify(applyToAll
                ? "Se guardó el Manual del Empleado: todos los empleados lo leen desde su próximo mensaje."
                : "Se guardó el Manual del Empleado: los empleados que lo leen lo usan desde su próximo mensaje.", { tone: "success" });
            onClose();
        } catch (failure) {
            setError(failure?.message ?? String(failure));
            setSaving(false);
        }
    };

    const body = text === null
        ? handbook.error
            ? html`<${Callout} intent="danger" title="No se pudo leer el manual">${handbook.error.message}<//>`
            : html`<${Spinner} size=${24} />`
        : html`
            <${Callout} intent="primary" icon="people" style=${{ marginBottom: 10 }}>
                <strong>Aplica a todos los empleados de la oficina.</strong> Lo reciben con cada mensaje los que tienen tildado
                «Leer Manual del Empleado», antes de la descripción de su puesto. Un cambio vale desde su próximo mensaje.
            <//>
            <${TextArea} fill autoFocus rows=${14} maxLength=${MAX_HANDBOOK} value=${text} style=${{ resize: "vertical", fontFamily: "inherit" }}
                placeholder="Ej.: Respondé siempre en español. Antes de cambiar algo, explicá el plan en pocas líneas. Nunca hagas push sin que te lo pida."
                onChange=${e => setText(e.target.value)} />
            <${Checkbox} checked=${applyToAll} onChange=${() => setApplyToAll(!applyToAll)} style=${{ margin: "10px 0 0" }}
                label="Aplicar a todos los empleados"
                title="Al guardar, tilda «Leer Manual del Empleado» en cada empleado de la oficina, aunque lo tuviera destildado." />
            ${error && html`<${Callout} intent="danger" style=${{ marginTop: 10 }}>${error}<//>`}`;

    return html`
        <${Dialog} isOpen title="Manual del Empleado" icon="manual" onClose=${onClose} className=${theme.dark ? Classes.DARK : ""} style=${{ width: 640 }}>
            <${DialogBody}>${body}<//>
            <${DialogFooter} actions=${html`
                <span className="alta-muted" style=${{ fontSize: 12, marginRight: "auto" }}>${text === null ? "" : `${text.length} / ${MAX_HANDBOOK}`}</span>
                <${Button} text="Cancelar" onClick=${onClose} />
                <${Button} intent="primary" text="Guardar" loading=${saving} disabled=${text === null || (text.trim() === current && !applyToAll)} onClick=${save} />`} />
        <//>`;
}
