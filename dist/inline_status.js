import { ensureCSS } from "./network.js";
import { staticUrl } from "./settings.js";
/** Presentation-only status message with an optional live-region policy. */
export class InlineStatus {
    constructor(options = {}) {
        this.destroyed = false;
        ensureCSS(staticUrl("css/fwtoolkit/inline_status.css"));
        this.variant = options.variant ?? "neutral";
        this.live = options.live ?? "polite";
        this.element = document.createElement("div");
        this.element.className = "fw-inline-status";
        if (options.className) {
            const classes = options.className.split(/\s+/).filter(Boolean);
            if (classes.length) {
                this.element.classList.add(...classes);
            }
        }
        const icon = document.createElement("span");
        icon.className = "fw-inline-status-icon";
        icon.setAttribute("aria-hidden", "true");
        this.messageElement = document.createElement("span");
        this.messageElement.className = "fw-inline-status-message";
        this.element.append(icon, this.messageElement);
        this.setVariant(this.variant);
        this.setLive(this.live);
        this.setMessage(options.message ?? "");
    }
    setMessage(message) {
        if (this.destroyed) {
            return;
        }
        this.messageElement.textContent = message;
    }
    setVariant(variant) {
        if (this.destroyed) {
            return;
        }
        this.variant = variant;
        this.element.dataset.variant = variant;
        const icon = this.element.querySelector(".fw-inline-status-icon");
        if (icon) {
            icon.textContent =
                variant === "warning" || variant === "error" ? "!" : "i";
        }
    }
    setLive(live) {
        if (this.destroyed) {
            return;
        }
        this.live = live;
        if (live === "off") {
            this.element.removeAttribute("aria-live");
            this.element.removeAttribute("role");
        }
        else {
            this.element.setAttribute("aria-live", live);
            this.element.setAttribute("role", live === "assertive" ? "alert" : "status");
        }
        this.element.setAttribute("aria-atomic", "true");
    }
    update(options) {
        if (this.destroyed) {
            return;
        }
        if (options.variant !== undefined) {
            this.setVariant(options.variant);
        }
        if (options.live !== undefined) {
            this.setLive(options.live);
        }
        if (options.message !== undefined) {
            this.setMessage(options.message);
        }
    }
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.element.remove();
    }
}
//# sourceMappingURL=inline_status.js.map