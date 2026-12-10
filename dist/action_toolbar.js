import { ensureCSS } from "./network.js";
import { gettext, staticUrl } from "./settings.js";
/** Validate a bare Font Awesome icon name before it becomes a class name. */
export const normalizeIconName = (icon) => {
    if (typeof icon !== "string" ||
        icon.length > 64 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(icon)) {
        return undefined;
    }
    return icon;
};
const copyAction = (action) => ({ ...action });
const validateActions = (actions) => {
    const ids = new Set();
    actions.forEach(action => {
        if (!action ||
            typeof action.id !== "string" ||
            action.id.length === 0 ||
            ids.has(action.id)) {
            throw new TypeError("Toolbar actions require unique, non-empty string IDs.");
        }
        if (typeof action.label !== "string" ||
            action.label.trim().length === 0 ||
            typeof action.onActivate !== "function") {
            throw new TypeError(`Toolbar action "${action.id}" requires a label and callback.`);
        }
        ids.add(action.id);
    });
};
const placeChildren = (parent, children) => {
    const desired = new Set(children);
    Array.from(parent.children).forEach(child => {
        if (!desired.has(child)) {
            child.remove();
        }
    });
    children.forEach((child, index) => {
        if (parent.children[index] !== child) {
            parent.insertBefore(child, parent.children[index] ?? null);
        }
    });
};
/** The visible-action renderer for toolbars. Existing buttons are reused by ID. */
export class ActionToolbar {
    constructor(options = {}) {
        this.controller = new AbortController();
        this.records = new Map();
        this.segments = new Map();
        this.actions = [];
        this.destroyed = false;
        ensureCSS(staticUrl("css/fwtoolkit/action_toolbar.css"));
        this.orientation = options.orientation ?? "horizontal";
        this.element = document.createElement("div");
        this.element.className = "fw-action-toolbar";
        this.element.setAttribute("role", "toolbar");
        this.element.setAttribute("aria-label", options.label ?? gettext("Actions"));
        this.element.setAttribute("aria-orientation", this.orientation);
        this.element.addEventListener("click", event => this.onClick(event), {
            signal: this.controller.signal
        });
        this.element.addEventListener("keydown", event => this.onKeyDown(event), {
            signal: this.controller.signal
        });
        if (options.actions) {
            this.setActions(options.actions);
        }
    }
    getActions() {
        return this.actions.map(copyAction);
    }
    getAction(id) {
        const action = this.actions.find(item => item.id === id);
        return action ? copyAction(action) : undefined;
    }
    getActionElement(id) {
        return this.records.get(id)?.button;
    }
    setActions(actions) {
        if (this.destroyed) {
            return;
        }
        validateActions(actions);
        const focusedId = this.getFocusedActionId();
        const nextActions = actions.map(copyAction);
        const nextIds = new Set(nextActions.map(action => action.id));
        this.records.forEach((record, id) => {
            if (!nextIds.has(id)) {
                record.button.remove();
                this.records.delete(id);
            }
        });
        this.actions = nextActions;
        nextActions.forEach(action => {
            const record = this.records.get(action.id);
            if (record) {
                this.updateRecord(record, action);
            }
            else {
                this.records.set(action.id, this.createRecord(action));
            }
        });
        const definitions = this.createSegments(nextActions);
        const definitionKeys = new Set(definitions.map(definition => definition.key));
        this.segments.forEach((segment, key) => {
            if (!definitionKeys.has(key)) {
                segment.element.remove();
                this.segments.delete(key);
            }
        });
        definitions.forEach(definition => {
            let segment = this.segments.get(definition.key);
            if (!segment) {
                const element = document.createElement("div");
                element.className = "fw-action-toolbar__group";
                element.setAttribute("role", "group");
                segment = { element, separators: new Map() };
                this.segments.set(definition.key, segment);
            }
            segment.element.setAttribute("aria-label", definition.group || gettext("Actions"));
            const actionIds = new Set(definition.actions.map(action => action.id));
            segment.separators.forEach((separator, id) => {
                if (!actionIds.has(id)) {
                    separator.remove();
                    segment.separators.delete(id);
                }
            });
            const children = [];
            definition.actions.forEach(action => {
                if (action.separatorBefore) {
                    let separator = segment.separators.get(action.id);
                    if (!separator) {
                        separator = document.createElement("div");
                        separator.className = "fw-action-toolbar__separator";
                        separator.setAttribute("role", "separator");
                        segment.separators.set(action.id, separator);
                    }
                    separator.setAttribute("aria-orientation", this.orientation === "horizontal"
                        ? "vertical"
                        : "horizontal");
                    children.push(separator);
                }
                children.push(this.records.get(action.id).button);
            });
            placeChildren(segment.element, children);
        });
        placeChildren(this.element, definitions.map(definition => this.segments.get(definition.key).element));
        if (focusedId) {
            const button = this.records.get(focusedId)?.button;
            if (button &&
                !button.disabled &&
                document.activeElement !== button) {
                button.focus({ preventScroll: true });
            }
        }
    }
    update(id, patch) {
        if (this.destroyed) {
            return false;
        }
        const index = this.actions.findIndex(action => action.id === id);
        if (index === -1) {
            return false;
        }
        const nextActions = this.actions.map(copyAction);
        nextActions[index] = { ...nextActions[index], ...patch };
        this.setActions(nextActions);
        return true;
    }
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.controller.abort();
        this.records.clear();
        this.segments.clear();
        this.actions = [];
        this.element.replaceChildren();
        this.element.remove();
    }
    createRecord(action) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "fw-action-toolbar__button";
        button.dataset.actionId = action.id;
        const icon = document.createElement("i");
        icon.className = "fw-action-toolbar__icon";
        icon.setAttribute("aria-hidden", "true");
        const label = document.createElement("span");
        label.className = "fw-action-toolbar__label";
        button.append(icon, label);
        const record = { action, button, icon, label };
        this.updateRecord(record, action);
        return record;
    }
    updateRecord(record, action) {
        record.action = action;
        record.button.disabled = action.disabled === true;
        record.button.setAttribute("aria-label", action.label);
        if (action.tooltip !== undefined) {
            record.button.title = action.tooltip;
        }
        else {
            record.button.removeAttribute("title");
        }
        if (action.pressed === undefined) {
            record.button.removeAttribute("aria-pressed");
        }
        else {
            record.button.setAttribute("aria-pressed", String(action.pressed));
        }
        const iconName = normalizeIconName(action.icon);
        record.icon.hidden = !iconName;
        record.icon.className = iconName
            ? `fw-action-toolbar__icon fa fa-${iconName}`
            : "fw-action-toolbar__icon";
        const iconOnly = action.iconOnly ?? Boolean(iconName);
        record.button.classList.toggle("fw-action-toolbar__button--icon-only", iconOnly);
        record.button.classList.toggle("fw-action-toolbar__button--text-only", !iconName);
        // textContent keeps host-provided labels inert; no HTML string is built.
        record.label.textContent = action.label;
    }
    createSegments(actions) {
        const definitions = [];
        const occurrences = new Map();
        actions.forEach(action => {
            const group = action.group ?? "";
            const previous = definitions[definitions.length - 1];
            if (previous?.group === group) {
                previous.actions.push(action);
                return;
            }
            const occurrence = occurrences.get(group) ?? 0;
            occurrences.set(group, occurrence + 1);
            definitions.push({
                key: `${group}\u0000${occurrence}`,
                group,
                actions: [action]
            });
        });
        return definitions;
    }
    getFocusedActionId() {
        const active = document.activeElement;
        if (!(active instanceof HTMLButtonElement) ||
            !this.element.contains(active)) {
            return undefined;
        }
        return active.dataset.actionId;
    }
    onClick(event) {
        const target = event.target instanceof Element
            ? event.target.closest("button.fw-action-toolbar__button")
            : null;
        if (!target || !this.element.contains(target)) {
            return;
        }
        const record = this.records.get(target.dataset.actionId ?? "");
        if (!record ||
            record.button !== target ||
            record.action.disabled ||
            target.disabled) {
            return;
        }
        record.action.onActivate();
    }
    onKeyDown(event) {
        const buttons = Array.from(this.element.querySelectorAll("button.fw-action-toolbar__button:not(:disabled)"));
        if (!buttons.length) {
            return;
        }
        const currentIndex = buttons.indexOf(document.activeElement);
        if (currentIndex === -1) {
            return;
        }
        let nextIndex;
        switch (event.key) {
            case "ArrowRight":
            case "ArrowDown":
                nextIndex = (currentIndex + 1) % buttons.length;
                break;
            case "ArrowLeft":
            case "ArrowUp":
                nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
                break;
            case "Home":
                nextIndex = 0;
                break;
            case "End":
                nextIndex = buttons.length - 1;
                break;
        }
        if (nextIndex !== undefined) {
            event.preventDefault();
            buttons[nextIndex].focus();
        }
    }
}
//# sourceMappingURL=action_toolbar.js.map