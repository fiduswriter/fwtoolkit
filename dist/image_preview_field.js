import { ensureCSS } from "./network.js";
import { escapeText } from "./basic.js";
import { gettext, staticUrl } from "./settings.js";
let imagePreviewIdCounter = 0;
const safeImageUrl = (value) => {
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
export class ImagePreviewField {
    constructor(options) {
        this.busy = false;
        this.destroyed = false;
        this.requestId = 0;
        this.imageRequestId = 0;
        this.previewError = false;
        this.loadError = "";
        this.dom = options.dom;
        this.options = options;
        this.value = options.value ? { ...options.value } : null;
        this.disabled = !!options.disabled;
        this.id = `fw-image-preview-${++imagePreviewIdCounter}`;
        ensureCSS(staticUrl("css/fwtoolkit/image_preview_field.css"));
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
        this.previewError = false;
        this.loadError = "";
        this.render();
        this.options.onChange?.(this.getValue());
    }
    setDisabled(disabled) {
        this.disabled = disabled;
        this.render();
    }
    focus() {
        const choose = this.dom.querySelector("[data-image-action='choose']");
        if (choose && !choose.disabled) {
            choose.focus();
            return;
        }
        const alt = this.dom.querySelector("[data-image-alt]");
        if (alt && !alt.disabled) {
            alt.focus();
            return;
        }
        this.dom
            .querySelector(".fw-image-preview-field")
            ?.focus({ preventScroll: true });
    }
    destroy() {
        this.destroyed = true;
        this.requestId++;
        this.imageRequestId++;
        this.dom.replaceChildren();
    }
    render() {
        if (this.destroyed) {
            return;
        }
        const imageRequestId = ++this.imageRequestId;
        const value = this.value;
        const url = value ? safeImageUrl(value.url) : null;
        const disabled = this.disabled || this.busy;
        const dimensions = value &&
            typeof value.width === "number" &&
            typeof value.height === "number"
            ? `${value.width} × ${value.height}`
            : "";
        this.dom.innerHTML = `<section class="fw-image-preview-field" tabindex="-1" aria-labelledby="${this.id}-label" aria-busy="${this.busy}">
            <span id="${this.id}-label" class="fw-image-preview-label">${escapeText(this.options.label || gettext("Image"))}</span>
            ${value
            ? `<div class="fw-image-preview-card">
                <div class="fw-image-preview-frame">
                    ${url && !this.previewError
                ? `<img class="fw-image-preview-image" src="${escapeText(url)}" alt="${escapeText(value.alt)}" data-image-preview />`
                : `<div class="fw-image-preview-fallback" role="img" aria-label="${escapeText(value.alt || gettext("Image unavailable"))}"><i class="fa-solid fa-image" aria-hidden="true"></i></div>`}
                </div>
                <div class="fw-image-preview-copy">
                    ${value.title ? `<strong class="fw-image-preview-title">${escapeText(value.title)}</strong>` : ""}
                    ${dimensions ? `<span class="fw-image-preview-meta">${escapeText(dimensions)}</span>` : ""}
                    <label class="fw-image-preview-alt-label" for="${this.id}-alt">${escapeText(gettext("Alternative text"))}</label>
                    <textarea id="${this.id}-alt" class="fw-image-preview-alt" data-image-alt rows="2"${disabled ? " disabled" : ""}>${escapeText(value.alt)}</textarea>
                </div>
                <button class="fw-image-preview-remove" type="button" data-image-action="remove" aria-label="${escapeText(gettext("Remove"))}: ${escapeText(value.title || value.alt || gettext("Image"))}" title="${escapeText(gettext("Remove"))}"${disabled ? " disabled" : ""}>
                    <i class="fa-solid fa-times" aria-hidden="true"></i>
                </button>
            </div>
            ${this.previewError || !url
                ? `<p class="fw-image-preview-error" role="alert">${escapeText(gettext("Image could not be loaded"))}</p>`
                : ""}`
            : `<p class="fw-image-preview-empty">${escapeText(gettext("No image selected"))}</p>`}
            ${this.loadError
            ? `<p class="fw-image-preview-error" role="alert">${escapeText(this.loadError)}</p>`
            : ""}
            <button class="fw-button fw-light fw-image-preview-choose" type="button" data-image-action="choose"${disabled || !this.options.onChoose ? " disabled" : ""}>
                <i class="fa-solid ${this.busy ? "fa-spinner fa-pulse" : "fa-folder-open"}" aria-hidden="true"></i>
                ${escapeText(this.busy ? gettext("Loading") : this.options.chooseLabel || gettext("Choose image"))}
            </button>
            <div class="fw-image-preview-status" role="status" aria-live="polite" aria-atomic="true">${this.busy ? escapeText(gettext("Loading")) : ""}</div>
        </section>`;
        this.dom
            .querySelector("[data-image-action='choose']")
            ?.addEventListener("click", () => this.choose());
        this.dom
            .querySelector("[data-image-action='remove']")
            ?.addEventListener("click", () => this.remove());
        this.dom
            .querySelector("[data-image-alt]")
            ?.addEventListener("input", event => {
            if (!this.value || this.disabled || this.busy) {
                return;
            }
            this.value.alt = event.currentTarget.value;
            this.updateAlternativeText();
            this.options.onChange?.(this.getValue());
        });
        this.dom
            .querySelector("[data-image-preview]")
            ?.addEventListener("error", () => {
            if (this.destroyed || imageRequestId !== this.imageRequestId) {
                return;
            }
            this.previewError = true;
            this.render();
            if (this.value) {
                this.options.onPreviewError?.({ ...this.value });
            }
        });
    }
    remove() {
        this.setValue(null);
        this.focus();
    }
    updateAlternativeText() {
        if (!this.value) {
            return;
        }
        const alt = this.value.alt;
        const fallbackLabel = alt || gettext("Image unavailable");
        const removeLabel = `${gettext("Remove")}: ${this.value.title || alt || gettext("Image")}`;
        this.dom
            .querySelector("[data-image-preview]")
            ?.setAttribute("alt", alt);
        this.dom
            .querySelector(".fw-image-preview-fallback")
            ?.setAttribute("aria-label", fallbackLabel);
        this.dom
            .querySelector("[data-image-action='remove']")
            ?.setAttribute("aria-label", removeLabel);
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
        this.loadError = "";
        this.render();
        try {
            const value = await this.options.onChoose();
            if (this.destroyed || requestId !== this.requestId) {
                return;
            }
            this.value = value ? { ...value } : null;
            this.previewError = false;
            this.loadError = "";
        }
        catch {
            if (!this.destroyed && requestId === this.requestId) {
                this.loadError = gettext("Unable to load image");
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
//# sourceMappingURL=image_preview_field.js.map