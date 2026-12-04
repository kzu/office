// The hiring form: a name, with beside it the icon of its avatar (one of the office's, by chance, until the boss picks another; "…"
// opens every icon) and its color (the pickers of the employee card), the model chip (a provider configured in CodeAlta, one of its models and a reasoning effort) and the
// projects of CodeAlta the employee works on, none or several, and the description of its job (optional; the boss changes it later
// from its chat panel). Hiring creates a chat of CodeAlta (a global session titled with the name) on that model, and the employee takes
// a free desk of the office. The plugin tells the chat its projects and its job description with each prompt, and the employee
// handbook when its tick is on; the handbook, one for all the employees, opens from here to read or change.
import { useState } from "react";
import { Button, Callout, Checkbox, Classes, Dialog, DialogBody, DialogFooter, FormGroup, InputGroup, PopoverNext, Spinner, TextArea } from "@blueprintjs/core";
import { html, useAlta, useRpc, useTheme } from "codealta";
import ModelChip, { startingEffort } from "./model-chip.js";
import HandbookDialog from "./handbook.js";
import { Avatar, ColorPicker, IconPicker, randomIcon } from "./card.js";
import { brandShirt } from "./people.js";

const MAX_JOB = 4000;   // as plugin.cs takes it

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

// A button with a chevron that opens a panel below it, as the model chip does; `pick` hands the panel a choice and closes it.
function DropButton({ title, face, panel }) {
    const [open, setOpen] = useState(false);
    return html`
        <${PopoverNext} content=${html`<div style=${{ padding: 12 }}>${panel(() => setOpen(false))}</div>`} isOpen=${open}
            onClose=${() => setOpen(false)} placement="bottom-end">
            <${Button} variant="outlined" title=${title} onClick=${() => setOpen(!open)} endIcon=${open ? "chevron-up" : "chevron-down"}
                style=${{ padding: "2px 8px" }}>${face}<//>
        <//>`;
}

export default function HireDialog({ onClose, onHired }) {
    const alta = useAlta();
    const theme = useTheme();
    const hiring = useRpc("office.hiring");
    const providers = hiring.data?.providers ?? [];

    const [name, setName] = useState("");
    const [icon, setIcon] = useState(randomIcon);
    const [color, setColor] = useState(null);     // null: the color of its shirt
    const [choice, setChoice] = useState(null);   // { providerId, modelId, effort }; null until the user picks one
    const [projectIds, setProjectIds] = useState([]);
    const [instructions, setInstructions] = useState("");
    const [readsHandbook, setReadsHandbook] = useState(true);
    const [handbookOpen, setHandbookOpen] = useState(false);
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

    // The avatar as it will be: before the chat exists, its shirt is known only by the brand of the provider.
    const avatarOf = { name: name.trim() || "?" };
    const look = { shirt: brandShirt(value.providerId) };

    const submit = async () => {
        if (!name.trim() || !value.modelId || busy) return;
        setBusy(true);
        setError(null);
        try {
            const employee = await alta.rpc.invoke("office.hire",
                { name: name.trim(), provider: value.providerId, model: value.modelId, effort: value.effort, projectIds, instructions: instructions.trim() || null, readsHandbook, icon, color }, { signal: alta.closed });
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
                        <div style=${{ display: "flex", gap: 6 }}>
                            <div style=${{ flex: 1, minWidth: 0 }}>
                                <${InputGroup} id="office-hire-name" autoFocus value=${name} maxLength=${40} placeholder="Clara"
                                    onChange=${e => setName(e.target.value)} onKeyDown=${e => { if (e.key === "Enter") submit(); }} />
                            </div>
                            <${DropButton} title="Icono" face=${html`<${Avatar} employee=${avatarOf} look=${look} icon=${icon} color=${color} size=${22} />`}
                                panel=${close => html`<div style=${{ width: 360 }}>
                                    <${IconPicker} employee=${avatarOf} look=${look} color=${color} value=${icon} dark=${theme.dark}
                                        onChange=${picked => { setIcon(picked); close(); }} />
                                </div>`} />
                            <${DropButton} title="Color" face=${html`<span style=${{ display: "inline-block", width: 18, height: 18, borderRadius: 9,
                                    background: color ?? look.shirt ?? "#8d99ae" }} />`}
                                panel=${close => html`<div style=${{ width: 218 }}>
                                    <${ColorPicker} look=${look} value=${color} onChange=${picked => { setColor(picked); close(); }} />
                                </div>`} />
                        </div>
                    <//>
                    <${FormGroup} label="Modelo">
                        <${ModelChip} providers=${providers} value=${value} onChange=${setChoice} />
                    <//>
                    <${FormGroup} label="Proyectos" helperText=${projectIds.length === 0
                        ? "Ninguno: trabaja solo en su chat."
                        : `${projectIds.length} ${projectIds.length === 1 ? "proyecto" : "proyectos"}: los trabaja con sesiones de cada uno.`}>
                        <${ProjectPicker} projects=${hiring.data?.projects ?? []} selected=${projectIds} onChange=${setProjectIds} />
                    <//>
                    <${FormGroup} label="Descripción del puesto" labelInfo="(opcional)" labelFor="office-hire-job"
                        helperText="Su rol, sus objetivos y las reglas que son solo suyas: van con cada mensaje. Se cambia después desde su chat.">
                        <${TextArea} id="office-hire-job" fill rows=${4} maxLength=${MAX_JOB} value=${instructions}
                            placeholder="Ej.: Eres la responsable de QA: antes de dar algo por terminado, pide que se prueben los cambios."
                            onChange=${e => setInstructions(e.target.value)} style=${{ resize: "vertical", minHeight: 72 }} />
                    <//>
                    <div style=${{ display: "flex", alignItems: "center", gap: 8, marginBottom: 15 }}>
                        <${Checkbox} checked=${readsHandbook} onChange=${() => setReadsHandbook(!readsHandbook)} style=${{ margin: 0 }}
                            label="Leer Manual del Empleado" />
                        <${Button} variant="minimal" size="small" icon="manual" text="Ver o editar el manual" onClick=${() => setHandbookOpen(true)} />
                    </div>
                    ${error && html`<${Callout} intent="danger">${error}<//>`}`;

    return html`
        <${Dialog} isOpen title="Contratar un empleado" icon="new-person" onClose=${onClose} className=${theme.dark ? Classes.DARK : ""}>
            <${DialogBody}>${body}<//>
            <${DialogFooter} actions=${html`
                <${Button} text="Cancelar" onClick=${onClose} />
                <${Button} intent="primary" text="Contratar" loading=${busy} disabled=${!name.trim() || !value.modelId} onClick=${submit} />`} />
            ${handbookOpen && html`<${HandbookDialog} onClose=${() => setHandbookOpen(false)} />`}
        <//>`;
}
