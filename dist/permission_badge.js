import { escapeText } from "./basic.js";
import { ensureCSS } from "./network.js";
import { gettext, staticUrl } from "./settings.js";
const instances = new WeakMap();
const VARIANTS = [
    "neutral",
    "info",
    "success",
    "warning",
    "danger"
];
const ICONS = [
    "user",
    "users",
    "eye",
    "comment",
    "pen",
    "pen-to-square",
    "crown",
    "lock",
    "unlock",
    "key",
    "check",
    "circle-check",
    "circle-info",
    "triangle-exclamation",
    "circle-xmark"
];
const DEFAULT_ICONS = {
    neutral: "user",
    info: "circle-info",
    success: "circle-check",
    warning: "triangle-exclamation",
    danger: "lock"
};
let nextBadgeId = 0;
function assertHost(dom) {
    if (!(dom instanceof HTMLElement)) {
        throw new TypeError("PermissionBadge requires a DOM host element.");
    }
}
function normalizeValue(value) {
    const label = typeof value.label === "string" && value.label.trim().length
        ? value.label
        : gettext("Permission");
    const variant = VARIANTS.includes(value.variant)
        ? value.variant
        : "neutral";
    const icon = ICONS.includes(value.icon)
        ? value.icon
        : DEFAULT_ICONS[variant];
    return {
        label,
        variant,
        icon,
        compact: Boolean(value.compact),
        tooltip: typeof value.tooltip === "string" ? value.tooltip : undefined,
        accessibleName: typeof value.accessibleName === "string"
            ? value.accessibleName
            : undefined,
        disabled: Boolean(value.disabled)
    };
}
/** Text-and-icon access-right indicator with an accessible compact mode. */
export class PermissionBadge {
    constructor(options) {
        this.destroyed = false;
        assertHost(options.dom);
        const value = normalizeValue(options);
        instances.get(options.dom)?.destroy();
        this.value = value;
        this.dom = options.dom;
        this.tooltipId = `fw-permission-tooltip-${++nextBadgeId}`;
        ensureCSS(staticUrl("css/fwtoolkit/permission_badge.css"));
        this.element = document.createElement("span");
        this.element.className = "fw-permission-badge";
        this.element.setAttribute("role", "img");
        this.element.innerHTML = `<i class="fa-solid fw-permission-badge-icon" aria-hidden="true"></i><span class="fw-permission-badge-label"></span><span class="fw-permission-badge-tooltip" role="tooltip"></span>`;
        this.dom.replaceChildren(this.element);
        this.iconElement = this.element.querySelector(".fw-permission-badge-icon");
        this.labelElement = this.element.querySelector(".fw-permission-badge-label");
        this.tooltipElement = this.element.querySelector(".fw-permission-badge-tooltip");
        this.tooltipElement.id = this.tooltipId;
        this.render();
        instances.set(this.dom, this);
    }
    getValue() {
        return { ...this.value };
    }
    setValue(value) {
        if (this.destroyed) {
            return;
        }
        this.value = normalizeValue(value);
        this.render();
    }
    update(options) {
        if (this.destroyed) {
            return;
        }
        this.setValue({ ...this.value, ...options });
    }
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.element.remove();
        if (instances.get(this.dom) === this) {
            instances.delete(this.dom);
        }
    }
    render() {
        const { label, variant, icon, compact, tooltip, accessibleName, disabled } = this.value;
        const tooltipText = tooltip?.trim() ? tooltip : label;
        this.element.classList.toggle("fw-permission-badge--compact", compact);
        this.element.dataset.variant = variant;
        this.element.dataset.disabled = String(disabled);
        this.element.dataset.hasTooltip = String(compact || Boolean(tooltip));
        this.element.setAttribute("aria-disabled", String(disabled));
        this.element.setAttribute("aria-label", accessibleName?.trim() || label);
        this.element.title = tooltipText;
        this.iconElement.className = `fa-solid fa-${icon} fw-permission-badge-icon`;
        this.labelElement.innerHTML = escapeText(label);
        this.tooltipElement.innerHTML = escapeText(tooltipText);
        if (compact || tooltip) {
            this.element.setAttribute("aria-describedby", this.tooltipId);
        }
        else {
            this.element.removeAttribute("aria-describedby");
        }
        if (compact) {
            this.element.tabIndex = 0;
        }
        else {
            this.element.removeAttribute("tabindex");
        }
    }
}
//# sourceMappingURL=permission_badge.js.map