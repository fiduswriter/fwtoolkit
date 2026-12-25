import { ensureCSS } from "./network.js";
import { gettext, staticUrl } from "./settings.js";
let fileInputId = 0;
/** A labelled native file input with a safely rendered selection summary. */
export class FileInputField {
    constructor(options = {}) {
        this.files = [];
        this.errorMessage = "";
        this.destroyed = false;
        this.handleChange = () => {
            if (this.destroyed || this.disabled || this.busy) {
                return;
            }
            this.commit(Array.from(this.input.files ?? []), true, true);
        };
        this.handlePick = (event) => {
            if (!this.options.onPick || this.destroyed) {
                return;
            }
            if (this.disabled || this.busy) {
                event.preventDefault();
                return;
            }
            event.preventDefault();
            void this.pickFiles();
        };
        this.options = options;
        this.id = options.id ?? `fw-file-input-${++fileInputId}`;
        this.descriptionId = `${this.id}-description`;
        this.errorId = `${this.id}-error`;
        this.initialFiles = Array.from(options.initialFiles ?? []);
        this.files = this.limitFiles(this.initialFiles);
        this.disabled = options.disabled ?? false;
        this.busy = options.busy ?? false;
        ensureCSS(staticUrl("css/fwtoolkit/file_input_field.css"));
        this.element = document.createElement("div");
        this.element.className = "fw-file-input-field";
        this.element.setAttribute("aria-busy", String(this.busy));
        this.label = document.createElement("label");
        this.label.className = "fw-file-input-label";
        this.label.htmlFor = this.id;
        this.label.textContent = options.label ?? gettext("Choose file");
        this.input = document.createElement("input");
        this.input.className = "fw-file-input-native";
        this.input.type = "file";
        this.input.id = this.id;
        this.input.name = options.name ?? "";
        this.input.accept = options.accept ?? "";
        this.input.multiple = options.multiple ?? false;
        this.input.disabled = this.disabled || this.busy;
        this.input.setAttribute("aria-describedby", `${this.descriptionId} ${this.errorId}`);
        this.description = document.createElement("p");
        this.description.id = this.descriptionId;
        this.description.className = "fw-file-input-description";
        this.description.textContent = options.description ?? "";
        this.description.hidden = !this.description.textContent;
        this.error = document.createElement("p");
        this.error.id = this.errorId;
        this.error.className = "fw-file-input-error";
        this.error.setAttribute("aria-live", "polite");
        this.error.hidden = true;
        this.selection = document.createElement("div");
        this.selection.className = "fw-file-input-selection";
        this.selection.setAttribute("aria-live", "polite");
        const actions = document.createElement("div");
        actions.className = "fw-file-input-actions";
        this.clearButton = this.makeButton(gettext("Clear"), () => {
            this.clear();
            this.notifyChange();
        });
        this.resetButton = this.makeButton(gettext("Reset"), () => {
            this.reset();
            this.notifyChange();
        });
        actions.append(this.clearButton, this.resetButton);
        this.element.append(this.label, this.input, this.description, this.selection, this.error, actions);
        this.input.addEventListener("change", this.handleChange);
        this.input.addEventListener("click", this.handlePick);
        this.renderSelection();
        this.updateState();
    }
    makeButton(text, action) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "fw-button fw-light fw-file-input-action";
        button.textContent = text;
        button.addEventListener("click", action);
        return button;
    }
    limitFiles(files) {
        return this.options.multiple
            ? Array.from(files)
            : Array.from(files).slice(0, 1);
    }
    validate(files) {
        if (!this.options.validate) {
            return { valid: true, message: "" };
        }
        try {
            const result = this.options.validate(files);
            if (result === true) {
                return { valid: true, message: "" };
            }
            if (result === false) {
                return {
                    valid: false,
                    message: gettext("Please select a valid file.")
                };
            }
            if (typeof result === "string") {
                return {
                    valid: false,
                    message: result || gettext("Please select a valid file.")
                };
            }
            return {
                valid: result.valid,
                message: result.valid
                    ? ""
                    : result.message || gettext("Please select a valid file.")
            };
        }
        catch {
            return {
                valid: false,
                message: gettext("The selected files could not be validated.")
            };
        }
    }
    commit(files, notify, fromNativeInput = false) {
        if (this.destroyed) {
            return { valid: true, message: "" };
        }
        this.files = this.limitFiles(files);
        if (!fromNativeInput) {
            this.input.value = "";
        }
        const validation = this.validate(this.files);
        this.setError(validation.valid ? "" : validation.message);
        this.renderSelection();
        this.updateState();
        if (notify) {
            this.options.onChange?.(Array.from(this.files), { ...validation });
        }
        return validation;
    }
    notifyChange() {
        if (this.destroyed || this.disabled || this.busy) {
            return;
        }
        const validation = this.validate(this.files);
        this.setError(validation.valid ? "" : validation.message);
        this.options.onChange?.(Array.from(this.files), { ...validation });
    }
    async pickFiles() {
        this.setBusy(true);
        try {
            const files = await this.options.onPick?.();
            if (files) {
                this.commit(Array.from(files), true);
            }
        }
        catch {
            this.setError(gettext("The file picker could not be opened."));
        }
        finally {
            this.setBusy(false);
        }
    }
    renderSelection() {
        // File names are untrusted. Build text nodes rather than interpolating
        // them into HTML, so markup in a filename can never become active.
        this.selection.replaceChildren();
        if (!this.files.length) {
            const empty = document.createElement("p");
            empty.className = "fw-file-input-empty";
            empty.textContent = gettext("No file selected");
            this.selection.appendChild(empty);
            return;
        }
        const list = document.createElement("ul");
        list.className = "fw-file-input-files";
        list.setAttribute("aria-label", gettext("Selected files"));
        this.files.forEach(file => {
            const item = document.createElement("li");
            item.textContent = file.name;
            list.appendChild(item);
        });
        this.selection.appendChild(list);
    }
    updateState() {
        if (this.destroyed) {
            return;
        }
        const inactive = this.disabled || this.busy;
        this.element.classList.toggle("fw-disabled", this.disabled);
        this.element.classList.toggle("fw-busy", this.busy);
        this.element.setAttribute("aria-busy", String(this.busy));
        this.input.disabled = inactive;
        this.clearButton.disabled = inactive || !this.files.length;
        this.resetButton.disabled = inactive || !this.initialFiles.length;
    }
    getFiles() {
        return this.destroyed ? [] : Array.from(this.files);
    }
    /** Programmatically replace the selection without firing onChange. */
    setFiles(files) {
        return this.commit(Array.from(files), false);
    }
    clear() {
        this.commit([], false);
    }
    reset() {
        this.commit(Array.from(this.initialFiles), false);
    }
    setDisabled(disabled) {
        this.disabled = disabled;
        this.updateState();
    }
    setBusy(busy) {
        this.busy = busy;
        this.updateState();
    }
    setError(message) {
        if (this.destroyed) {
            return;
        }
        this.errorMessage = message;
        this.error.textContent = message;
        this.error.hidden = !message;
        this.element.classList.toggle("fw-invalid", Boolean(message));
        if (message) {
            this.input.setAttribute("aria-invalid", "true");
            this.input.setAttribute("aria-errormessage", this.errorId);
        }
        else {
            this.input.removeAttribute("aria-invalid");
            this.input.removeAttribute("aria-errormessage");
        }
    }
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.input.removeEventListener("change", this.handleChange);
        this.input.removeEventListener("click", this.handlePick);
        this.clearButton.remove();
        this.resetButton.remove();
        this.files = [];
        this.input.value = "";
        this.element.remove();
    }
}
//# sourceMappingURL=file_input_field.js.map