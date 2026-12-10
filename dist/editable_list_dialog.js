import { ActionDialog } from "./action_dialog.js";
import { gettext, interpolate } from "./settings.js";
let nextListId = 0;
let nextItemId = 0;
/** Add, rename and remove named items, preserving IDs where supplied. */
export class EditableListDialog {
    constructor(options = {}) {
        this.entries = null;
        this.useIds = false;
        this.listId = "";
        this.options = { ...options, initialItems: options.initialItems?.slice() };
        this.action = new ActionDialog({
            title: options.title ?? gettext("Edit list"),
            description: options.description,
            submitText: options.submitText ?? gettext("Save"),
            cancelText: options.cancelText,
            width: 560,
            render: body => this.render(body),
            read: body => this.read(body),
            onSubmit: items => this.validate(items)
        });
    }
    get dialog() {
        return this.action.dialog;
    }
    init() {
        if (!this.action.dialog) {
            this.entries = null;
        }
        return this.action.init();
    }
    cancel() {
        this.action.cancel();
    }
    close() {
        this.action.close();
    }
    destroy() {
        this.action.destroy();
        this.entries = null;
    }
    render(body) {
        if (!this.entries) {
            this.entries = (this.options.initialItems ?? []).map(item => typeof item === "string" ? { label: item } : { ...item });
            this.useIds = this.entries.some(item => item.id !== undefined);
            this.listId = `fw-editable-list-${++nextListId}`;
        }
        const controller = new AbortController();
        const itemLabel = this.options.itemLabel ?? gettext("Item");
        body.classList.add("fw-editable-list-dialog");
        const list = document.createElement("ul");
        list.className = "fw-editable-list";
        const add = document.createElement("button");
        add.type = "button";
        add.className = "fw-button fw-light fw-editable-list-add";
        add.dataset.action = "add";
        add.textContent = this.options.addText ?? gettext("Add item");
        body.append(list, add);
        this.renderItems(list, itemLabel);
        body.addEventListener("click", event => {
            if (!(event.target instanceof Element)) {
                return;
            }
            const button = event.target.closest("button[data-action]");
            if (!button || !body.contains(button)) {
                return;
            }
            if (button.dataset.action === "add") {
                this.add(body, itemLabel);
            }
            else if (button.dataset.action === "remove") {
                this.remove(body, Number(button.dataset.index), itemLabel);
            }
        }, { signal: controller.signal });
        body.addEventListener("input", event => {
            if (!(event.target instanceof HTMLInputElement)) {
                return;
            }
            const row = event.target.closest("[data-index]");
            const index = Number(row?.dataset.index);
            if (this.entries?.[index]) {
                this.entries[index].label = event.target.value;
            }
        }, { signal: controller.signal });
        return () => controller.abort();
    }
    renderItems(list, itemLabel) {
        list.replaceChildren();
        if (!this.entries?.length) {
            const empty = document.createElement("li");
            empty.className = "fw-editable-list-empty";
            empty.textContent =
                this.options.emptyMessage ?? gettext("No items yet.");
            list.appendChild(empty);
            return;
        }
        this.entries.forEach((entry, index) => {
            const inputId = `${this.listId}-input-${index}`;
            const row = document.createElement("li");
            row.className = "fw-editable-list-item";
            row.dataset.index = String(index);
            const label = document.createElement("label");
            label.className = "fw-visually-hidden";
            label.htmlFor = inputId;
            label.textContent = interpolate(gettext("Rename item %s"), [
                index + 1
            ]);
            const input = document.createElement("input");
            input.id = inputId;
            input.className = "fw-editable-list-input";
            input.type = "text";
            input.value = entry.label;
            input.autocomplete = "off";
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "fw-button fw-light fw-editable-list-remove";
            remove.dataset.action = "remove";
            remove.dataset.index = String(index);
            remove.textContent = gettext("Remove");
            remove.setAttribute("aria-label", interpolate(gettext("Remove %s"), [entry.label || itemLabel]));
            row.append(label, input, remove);
            list.appendChild(row);
        });
    }
    add(body, itemLabel) {
        if (!this.entries) {
            return;
        }
        this.entries.push(this.useIds
            ? { id: `fw-editable-item-${++nextItemId}`, label: "" }
            : { label: "" });
        this.renderItems(body.querySelector(".fw-editable-list"), itemLabel);
        body.dispatchEvent(new Event("input", { bubbles: true }));
        body.querySelectorAll(".fw-editable-list-input")[this.entries.length - 1]?.focus();
    }
    remove(body, index, itemLabel) {
        if (!this.entries ||
            !Number.isInteger(index) ||
            index < 0 ||
            index >= this.entries.length) {
            return;
        }
        this.entries.splice(index, 1);
        this.renderItems(body.querySelector(".fw-editable-list"), itemLabel);
        body.dispatchEvent(new Event("input", { bubbles: true }));
        const inputs = body.querySelectorAll(".fw-editable-list-input");
        const target = inputs[Math.min(index, inputs.length - 1)] ??
            body.querySelector(".fw-editable-list-add");
        target?.focus();
    }
    read(body) {
        const inputs = body.querySelectorAll(".fw-editable-list-input");
        return (this.entries ?? []).map((entry, index) => {
            const label = inputs[index]?.value ?? entry.label;
            return entry.id === undefined ? label : { id: entry.id, label };
        });
    }
    validate(items) {
        const normalized = items.map(item => typeof item === "string"
            ? item.trim()
            : { ...item, label: item.label.trim() });
        const errors = [];
        const duplicates = new Map();
        normalized.forEach((item, index) => {
            const label = typeof item === "string" ? item : item.label;
            const key = label.toLocaleLowerCase();
            const indexes = duplicates.get(key) ?? [];
            indexes.push(index);
            duplicates.set(key, indexes);
        });
        normalized.forEach((item, index) => {
            const label = typeof item === "string" ? item : item.label;
            let message;
            if (!label) {
                message = gettext("Item name cannot be empty.");
            }
            else if ((duplicates.get(label.toLocaleLowerCase())?.length ?? 0) > 1) {
                const template = typeof this.options.duplicateMessage === "function"
                    ? this.options.duplicateMessage(label)
                    : (this.options.duplicateMessage ??
                        gettext("Duplicate item: %s"));
                message = interpolate(template, [label]);
            }
            else if (this.options.validateItem) {
                try {
                    message = this.options.validateItem(label, index);
                }
                catch {
                    message = gettext("Please enter a valid item name.");
                }
            }
            if (typeof message === "string" && message) {
                errors.push({ fieldId: `${this.listId}-input-${index}`, message });
            }
        });
        if (errors.length) {
            return { ok: false, errors };
        }
        return { ok: true, value: normalized };
    }
}
//# sourceMappingURL=editable_list_dialog.js.map