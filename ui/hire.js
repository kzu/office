// The hiring form: a name, the model chip (a provider configured in CodeAlta, one of its models and a reasoning effort) and the
// projects of CodeAlta the employee works on, none or several, and instructions of the boss for it (optional). Hiring creates a chat
// of CodeAlta (a global session titled with the name) on that model, and the employee takes a free desk of the office. The plugin
// tells the chat its projects and its instructions with each prompt.
import { useState } from "react";
import { Button, Callout, Checkbox, Classes, Dialog, DialogBody, DialogFooter, FormGroup, InputGroup, Spinner, TextArea } from "@blueprintjs/core";
import { html, useAlta, useRpc, useTheme } from "codealta";
import ModelChip, { startingEffort } from "./model-chip.js";

const MAX_INSTRUCTIONS = 4000;   // as plugin.cs takes them

// The projects of CodeAlta, each with a box to tick: none, one or several. A filter by name or folder when there are many.
function ProjectPicker({ projects, selected, onChange }) {
    const [filter, setFilter] = useState("");
    const words = filter.trim().toLowerCase();
    const shown = words ? projects.filter(p => p.name.toLowerCase().includes(words) || p.path.toLowerCase().includes(words)) : projects;
    const toggle = id => onChange(selected.includes(id) ? selected.filter(other => other !== id) : [...selected, id]);
    if (projects.length === 0) return html`<span className="alta-muted">CodeAlta no tiene proyectos.</span>`;
    return html`
        <div>
            ${projects.length > 6 && html`<${InputGroup} leftIcon="search" small placeholder="Filtrar proyectos" value=${filter}
                onChange=${e => setFilter(e.target.value)} style=${{ marginBottom: 6 }} />`}
            <div style=${{ maxHeight: 200, overflowY: "auto", border: "1px solid rgba(128,128,128,0.3)", borderRadius: 6, padding: "4px 10px" }}>
                ${shown.map(project => html`
                    <${Checkbox} key=${project.id} checked=${selected.includes(project.id)} onChange=${() => toggle(project.id)}
                        style=${{ margin: "6px 0" }}
                        labelElement=${html`<span>${project.name} <span className="alta-muted" style=${{ fontSize: 12 }}>${project.path}</span></span>`} />`)}
                ${shown.length === 0 && html`<div className="alta-muted" style=${{ padding: "6px 0" }}>Ningún proyecto coincide.</div>`}
            </div>
        </div>`;
}

export default function HireDialog({ onClose, onHired }) {
    const alta = useAlta();
    const theme = useTheme();
    const hiring = useRpc("office.hiring");
    const providers = hiring.data?.providers ?? [];

    const [name, setName] = useState("");
    const [choice, setChoice] = useState(null);   // { providerId, modelId, effort }; null until the user picks one
    const [projectIds, setProjectIds] = useState([]);
    const [instructions, setInstructions] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    // Until the user picks, the model a new session of CodeAlta starts on, else the first one.
    const preferred = hiring.data?.preferred;
    const startProvider = providers.find(p => p.id === preferred?.provider) ?? providers[0];
    const startModel = startProvider?.models.find(m => m.id === preferred?.model) ?? startProvider?.models[0];
    const value = choice ?? {
        providerId: startProvider?.id,
        modelId: startModel?.id,
        effort: startModel?.efforts.includes(preferred?.effort) ? preferred.effort : startingEffort(startModel),
    };

    const submit = async () => {
        if (!name.trim() || !value.modelId || busy) return;
        setBusy(true);
        setError(null);
        try {
            const employee = await alta.rpc.invoke("office.hire",
                { name: name.trim(), provider: value.providerId, model: value.modelId, effort: value.effort, projectIds, instructions: instructions.trim() || null }, { signal: alta.closed });
            alta.host.notify(`${employee.name} trabaja ahora en la oficina.`, { tone: "success" });
            onHired?.(employee);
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
            : providers.length === 0
                ? html`<${Callout} intent="warning" title="No hay proveedores">Configura un proveedor en Ajustes > Proveedores de CodeAlta.<//>`
                : html`
                    <${FormGroup} label="Nombre" labelFor="office-hire-name">
                        <${InputGroup} id="office-hire-name" autoFocus value=${name} maxLength=${40} placeholder="Clara"
                            onChange=${e => setName(e.target.value)} onKeyDown=${e => { if (e.key === "Enter") submit(); }} />
                    <//>
                    <${FormGroup} label="Modelo">
                        <${ModelChip} providers=${providers} value=${value} onChange=${setChoice} />
                    <//>
                    <${FormGroup} label="Proyectos" helperText=${projectIds.length === 0
                        ? "Ninguno: trabaja solo en su chat."
                        : `${projectIds.length} ${projectIds.length === 1 ? "proyecto" : "proyectos"}: los trabaja con sesiones de cada uno.`}>
                        <${ProjectPicker} projects=${hiring.data?.projects ?? []} selected=${projectIds} onChange=${setProjectIds} />
                    <//>
                    <${FormGroup} label="Instrucciones" labelInfo="(opcional)" labelFor="office-hire-instructions"
                        helperText="Su rol, su estilo, las reglas que siga siempre: se le dan con cada mensaje.">
                        <${TextArea} id="office-hire-instructions" fill rows=${4} maxLength=${MAX_INSTRUCTIONS} value=${instructions}
                            placeholder="Ej.: Eres la responsable de QA: antes de dar algo por terminado, pide que se prueben los cambios."
                            onChange=${e => setInstructions(e.target.value)} style=${{ resize: "vertical", minHeight: 72 }} />
                    <//>
                    ${error && html`<${Callout} intent="danger">${error}<//>`}`;

    return html`
        <${Dialog} isOpen title="Contratar un empleado" icon="new-person" onClose=${onClose} className=${theme.dark ? Classes.DARK : ""}>
            <${DialogBody}>${body}<//>
            <${DialogFooter} actions=${html`
                <${Button} text="Cancelar" onClick=${onClose} />
                <${Button} intent="primary" text="Contratar" loading=${busy} disabled=${!name.trim() || !value.modelId} onClick=${submit} />`} />
        <//>`;
}
