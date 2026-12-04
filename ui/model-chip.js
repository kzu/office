// The model chip, drawn as the one of the composer of CodeAlta: "Provider / Model · Effort" with their logos, and a panel with the
// provider, the model and a slider of the reasoning effort. CodeAlta does not lend its own chip to plugins: this one follows its look.
//
// `providers` is [{ id, name, models: [{ id, name, efforts, defaultEffort, brand }] }]; `value` is { providerId, modelId, effort }.
import { useState } from "react";
import { Button, FormGroup, HTMLSelect, PopoverNext, Slider } from "@blueprintjs/core";
import { BrandIcon, Icon, html, isBrandIcon } from "codealta";

// The efforts from the least to the most, and how the chip writes them.
const EFFORTS = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
const EFFORT_LABELS = { none: "None", minimal: "Minimal", low: "Low", medium: "Medium", high: "High", xhigh: "XHigh", max: "Max" };

export const effortsOf = model => EFFORTS.filter(effort => model?.efforts.includes(effort));

// The effort a model starts with: its default, else the one in the middle of what it supports.
export function startingEffort(model) {
    const efforts = effortsOf(model);
    if (efforts.length === 0) return "";
    return efforts.includes(model.defaultEffort) ? model.defaultEffort : efforts[Math.floor((efforts.length - 1) / 2)];
}

// The logo of a provider or of the maker of a model, when CodeAlta has it.
const BRAND_NAMES = { anthropic: ["claude", "anthropic"], openai: ["openai"], google: ["gemini", "google"], xai: ["grok", "xai"] };

function Logo({ names, fallback }) {
    const name = names.filter(Boolean).flatMap(n => BRAND_NAMES[n] ?? [n]).find(isBrandIcon);
    return name ? html`<${BrandIcon} name=${name} size=${16} />` : html`<${Icon} name=${fallback} size=${16} />`;
}

const providerLogo = provider => html`<${Logo} names=${[provider?.id, provider?.id.split("-")[0]]} fallback="bot" />`;
const modelLogo = model => html`<${Logo} names=${[model?.brand]} fallback="sparkles" />`;

const section = (icon, text) => html`
    <span style=${{ display: "inline-flex", alignItems: "center", gap: 8, textTransform: "uppercase", letterSpacing: "0.06em", fontSize: 12 }}>${icon}${text}</span>`;

export default function ModelChip({ providers, value, onChange }) {
    const [open, setOpen] = useState(false);
    const provider = providers.find(p => p.id === value.providerId) ?? providers[0];
    const model = provider?.models.find(m => m.id === value.modelId) ?? provider?.models[0];
    const efforts = effortsOf(model);
    const effort = efforts.includes(value.effort) ? value.effort : startingEffort(model);

    const choose = (providerId, modelId) => {
        const nextProvider = providers.find(p => p.id === providerId) ?? providers[0];
        const nextModel = nextProvider.models.find(m => m.id === modelId) ?? nextProvider.models[0];
        onChange({ providerId: nextProvider.id, modelId: nextModel.id, effort: startingEffort(nextModel) });
    };

    const panel = html`
        <div style=${{ width: 340, padding: 16 }}>
            <${FormGroup} label=${section(providerLogo(provider), "Provider")}>
                <${HTMLSelect} fill value=${provider?.id} onChange=${e => choose(e.target.value, null)}
                    options=${providers.map(p => ({ value: p.id, label: p.name }))} />
            <//>
            <${FormGroup} label=${section(modelLogo(model), "Model")}>
                <${HTMLSelect} fill value=${model?.id} onChange=${e => choose(provider.id, e.target.value)}
                    options=${(provider?.models ?? []).map(m => ({ value: m.id, label: m.name }))} />
            <//>
            <${FormGroup} label=${section(null, "Reasoning")}>
                ${efforts.length > 1
                    ? html`<div style=${{ padding: "0 12px" }}>
                        <${Slider} min=${0} max=${efforts.length - 1} stepSize=${1} labelStepSize=${1} value=${efforts.indexOf(effort)}
                            labelRenderer=${i => EFFORT_LABELS[efforts[i]] ?? efforts[i]}
                            onChange=${i => onChange({ providerId: provider.id, modelId: model.id, effort: efforts[i] })} />
                    </div>`
                    : html`<span className="alta-muted">${efforts.length === 1 ? EFFORT_LABELS[efforts[0]] : "This model has no reasoning effort to choose."}</span>`}
            <//>
        </div>`;

    return html`
        <${PopoverNext} content=${panel} isOpen=${open} onClose=${() => setOpen(false)} placement="bottom-start">
            <${Button} variant="outlined" onClick=${() => setOpen(!open)} disabled=${!provider}
                style=${{ borderRadius: 10, padding: "6px 12px", justifyContent: "flex-start" }}
                endIcon=${open ? "chevron-up" : "chevron-down"}>
                <span style=${{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    ${providerLogo(provider)}<span>${provider?.name}</span>
                    <span className="alta-muted">/</span>
                    ${modelLogo(model)}<b>${model?.name}</b>
                    ${effort && html`<span className="alta-muted">·</span><${Icon} name="brain" size=${16} /><span>${EFFORT_LABELS[effort] ?? effort}</span>`}
                </span>
            <//>
        <//>`;
}
