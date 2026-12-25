import { ensureCSS } from "./network.js";
import { escapeText } from "./basic.js";
import { gettext, staticUrl } from "./settings.js";
let attachmentListIdCounter = 0;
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
const formatSize = (size) => {
    if (size < 1024) {
        return `${size} B`;
    }
    const units = ["KB", "MB", "GB", "TB"];
    let value = size / 1024;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024;
        unitIndex++;
    }
    return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
};
export class AttachmentList {
    constructor(options) {
        this.dom = options.dom;
        this.options = options;
        this.items = (options.items || []).map(item => ({ ...item }));
        this.disabled = !!options.disabled;
        this.statusId = `fw-attachment-status-${++attachmentListIdCounter}`;
        ensureCSS(staticUrl("css/fwtoolkit/attachment_list.css"));
        this.render();
    }
    getValue() {
        return this.items.map(item => ({ ...item }));
    }
    setItems(items) {
        this.items = items.map(item => ({ ...item }));
        this.render();
    }
    setDisabled(disabled) {
        this.disabled = disabled;
        this.render();
    }
    destroy() {
        this.dom.replaceChildren();
    }
    render() {
        const label = this.options.label || gettext("Attachments");
        this.dom.innerHTML = `<section class="fw-attachment-list" tabindex="-1" aria-label="${escapeText(label)}">
            ${this.items.length
            ? `<ul class="fw-attachment-items">
                ${this.items.map(item => this.renderItem(item)).join("")}
            </ul>`
            : `<p class="fw-attachment-empty">${escapeText(this.options.emptyMessage || gettext("No attachments"))}</p>`}
            <div id="${this.statusId}" class="fw-attachment-status" role="status" aria-live="polite" aria-atomic="true"></div>
        </section>`;
        this.dom
            .querySelectorAll("[data-attachment-open]")
            .forEach(link => {
            link.addEventListener("click", event => {
                const item = this.items.find(attachment => attachment.id === link.dataset.attachmentOpen);
                if (item && this.options.onOpen) {
                    event.preventDefault();
                    this.options.onOpen({ ...item });
                }
            });
        });
        this.dom
            .querySelectorAll("[data-attachment-remove]")
            .forEach(button => {
            button.addEventListener("click", () => this.remove(button.dataset.attachmentRemove));
        });
    }
    renderItem(item) {
        const url = item.url ? safeUrl(item.url) : null;
        const name = escapeText(item.name);
        const nameHtml = url && !this.disabled
            ? `<a class="fw-attachment-name" href="${escapeText(url)}" data-attachment-open="${escapeText(item.id)}">${name}</a>`
            : `<span class="fw-attachment-name">${name}</span>`;
        const metadata = [
            item.type ? escapeText(item.type) : "",
            typeof item.size === "number" && Number.isFinite(item.size)
                ? escapeText(formatSize(Math.max(0, item.size)))
                : ""
        ]
            .filter(Boolean)
            .join(" · ");
        return `<li class="fw-attachment-item" data-attachment-id="${escapeText(item.id)}">
            <i class="fa-solid fa-paperclip fw-attachment-icon" aria-hidden="true"></i>
            <div class="fw-attachment-copy">
                ${nameHtml}
                ${metadata ? `<span class="fw-attachment-meta">${metadata}</span>` : ""}
            </div>
            <button class="fw-attachment-remove" type="button" data-attachment-remove="${escapeText(item.id)}" aria-label="${escapeText(gettext("Remove"))}: ${name}" title="${escapeText(gettext("Remove"))}"${this.disabled ? " disabled" : ""}>
                <i class="fa-solid fa-times" aria-hidden="true"></i>
            </button>
        </li>`;
    }
    remove(id) {
        if (this.disabled) {
            return;
        }
        const index = this.items.findIndex(attachment => attachment.id === id);
        if (index === -1) {
            return;
        }
        const [item] = this.items.splice(index, 1);
        this.render();
        this.options.onChange?.(this.getValue());
        this.options.onRemove?.({ ...item });
        const status = document.getElementById(this.statusId);
        if (status) {
            status.textContent = `${gettext("Removed")}: ${item.name}`;
        }
        const focusTarget = Array.from(this.dom.querySelectorAll("[data-attachment-remove]"))[Math.min(index, this.items.length - 1)];
        if (focusTarget) {
            focusTarget.focus({ preventScroll: true });
        }
        else {
            this.dom
                .querySelector(".fw-attachment-list")
                ?.focus({ preventScroll: true });
        }
    }
}
//# sourceMappingURL=attachment_list.js.map