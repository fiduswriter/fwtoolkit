import { ensureCSS } from "./network.js";
import { escapeText } from "./basic.js";
import { gettext, staticUrl } from "./settings.js";
let resourceFieldIdCounter = 0;
const safeUrl = (value) => {
    try {
        const url = new URL(value, window.location.href);
        return ["http:", "https:", "blob:"].includes(url.protocol)
            ? value
            : null;
    }
    catch {
        return null;
    }
};
export class ResourceField {
    constructor(options) {
        this.busy = false;
        this.destroyed = false;
        this.requestId = 0;
        this.error = "";
        this.dom = options.dom;
        this.options = options;
        this.value = options.value ? { ...options.value } : null;
        this.disabled = !!options.disabled;
        this.id = `fw-resource-field-${++resourceFieldIdCounter}`;
        this.error = this.value ? this.options.validate?.(this.value) || "" : "";
        ensureCSS(staticUrl("css/fwtoolkit/resource_field.css"));
        this.render();
    }
    getValue() {
        return this.value ? { ...this.value } : null;
    }
    setValue(value) {
        if (this.busy || this.destroyed) {
            return;
        }
        this.value = value ? { ...value } : null;
        this.error = this.value ? this.options.validate?.(this.value) || "" : "";
        this.render();
        this.options.onChange?.(this.getValue());
    }
    setDisabled(disabled) {
        this.disabled = disabled;
        this.render();
    }
    setBusy(busy) {
        if (this.destroyed) {
            return;
        }
        this.busy = busy;
        this.render();
    }
    focus() {
        const choose = this.dom.querySelector("[data-resource-action='choose']");
        if (choose && !choose.disabled) {
            choose.focus();
            return;
        }
        this.dom
            .querySelector(".fw-resource-field")
            ?.focus({ preventScroll: true });
    }
    destroy() {
        this.destroyed = true;
        this.requestId++;
        this.dom.replaceChildren();
    }
    render() {
        if (this.destroyed) {
            return;
        }
        const label = this.options.label || gettext("Resource");
        const value = this.value;
        const imageUrl = value?.imageUrl ? safeUrl(value.imageUrl) : null;
        const url = value?.url ? safeUrl(value.url) : null;
        const disabled = this.disabled || this.busy;
        this.dom.innerHTML = `<section class="fw-resource-field" tabindex="-1" aria-labelledby="${this.id}-label" aria-busy="${this.busy}">
            <span id="${this.id}-label" class="fw-resource-label">${escapeText(label)}</span>
            ${value
            ? `<div class="fw-resource-value">
                ${imageUrl
                ? `<img class="fw-resource-preview" src="${escapeText(imageUrl)}" alt="" data-resource-preview />`
                : '<span class="fw-resource-preview fw-resource-placeholder" aria-hidden="true"><i class="fa-solid fa-link"></i></span>'}
                <div class="fw-resource-copy">
                    ${url
                ? `<a class="fw-resource-title" href="${escapeText(url)}">${escapeText(value.title)}</a>`
                : `<span class="fw-resource-title">${escapeText(value.title)}</span>`}
                    ${value.metadata ? `<span class="fw-resource-meta">${escapeText(value.metadata)}</span>` : ""}
                </div>
                <button class="fw-resource-remove" type="button" data-resource-action="remove" aria-label="${escapeText(gettext("Remove"))}: ${escapeText(value.title)}" title="${escapeText(gettext("Remove"))}"${disabled ? " disabled" : ""}>
                    <i class="fa-solid fa-times" aria-hidden="true"></i>
                </button>
            </div>`
            : `<p class="fw-resource-empty">${escapeText(this.options.placeholder || gettext("No resource selected"))}</p>`}
            <button class="fw-button fw-light fw-resource-choose" type="button" data-resource-action="choose"${disabled || !this.options.onChoose ? " disabled" : ""}>
                <i class="fa-solid ${this.busy ? "fa-spinner fa-pulse" : "fa-folder-open"}" aria-hidden="true"></i>
                ${escapeText(this.busy ? gettext("Loading") : this.options.chooseLabel || gettext("Choose"))}
            </button>
            ${this.error
            ? `<p class="fw-resource-error" role="alert">${escapeText(this.error)}</p>`
            : ""}
            <div class="fw-resource-status" role="status" aria-live="polite" aria-atomic="true">${this.busy ? escapeText(gettext("Loading")) : ""}</div>
        </section>`;
        this.dom
            .querySelector("[data-resource-action='choose']")
            ?.addEventListener("click", () => this.choose());
        this.dom
            .querySelector("[data-resource-action='remove']")
            ?.addEventListener("click", () => this.remove());
        this.dom
            .querySelector("[data-resource-preview]")
            ?.addEventListener("error", event => {
            ;
            event.currentTarget.hidden = true;
        });
    }
    remove() {
        this.setValue(null);
        this.focus();
    }
    async choose() {
        if (this.busy ||
            this.disabled ||
            this.destroyed ||
            !this.options.onChoose) {
            return;
        }
        const requestId = ++this.requestId;
        this.busy = true;
        this.error = "";
        this.render();
        try {
            const value = await this.options.onChoose();
            if (this.destroyed || requestId !== this.requestId) {
                return;
            }
            this.value = value ? { ...value } : null;
            this.error = this.value
                ? this.options.validate?.(this.value) || ""
                : "";
        }
        catch {
            if (!this.destroyed && requestId === this.requestId) {
                this.error = gettext("Unable to load resource");
            }
        }
        finally {
            if (!this.destroyed && requestId === this.requestId) {
                this.busy = false;
                this.render();
                this.options.onChange?.(this.getValue());
                this.focus();
            }
        }
    }
}
//# sourceMappingURL=resource_field.js.map