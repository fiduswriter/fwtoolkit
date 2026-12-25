import { FormErrorSummary } from "./form_error_summary.js";
import { ensureCSS } from "./network.js";
import { gettext, staticUrl } from "./settings.js";
let nextSettingsFormId = 0;
/** Generic host-defined settings fields with no provider or credential policy. */
export class DestinationSettingsForm {
    constructor(options) {
        this.controls = new Map();
        this.controller = new AbortController();
        this.busy = false;
        this.destroyed = false;
        this.options = options;
        this.id = `fw-settings-form-${++nextSettingsFormId}`;
        this.disabled = !!options.disabled;
        this.initialValues = { ...options.values };
        const ids = new Set();
        options.fields.forEach(field => {
            if (!field.id || ids.has(field.id)) {
                throw new Error("Settings field ids must be non-empty and unique");
            }
            ids.add(field.id);
        });
        ensureCSS(staticUrl("css/fwtoolkit/destination_settings_form.css"));
        this.element = document.createElement("form");
        this.element.className = "fw-settings-form";
        this.element.noValidate = true;
        this.element.setAttribute("aria-label", options.label || gettext("Settings"));
        this.element.setAttribute("aria-busy", "false");
        this.fields = options.fields.map(field => this.createField(field));
        this.fields.forEach(field => this.element.appendChild(field.wrapper));
        this.summary = new FormErrorSummary({ focusFirstInvalid: true });
        this.summary.element.classList.add("fw-settings-form-summary");
        this.element.appendChild(this.summary.element);
        this.submitButton = document.createElement("button");
        this.submitButton.type = "submit";
        this.submitButton.className =
            "fw-button fw-green fw-settings-form-submit";
        this.submitButton.textContent =
            options.submitLabel || gettext("Save settings");
        this.element.appendChild(this.submitButton);
        options.dom.appendChild(this.element);
        this.element.addEventListener("submit", event => {
            event.preventDefault();
            void this.submit();
        }, { signal: this.controller.signal });
        this.setValues(options.values || {});
    }
    getFieldId(fieldId) {
        return `${this.id}-${fieldId}`;
    }
    getValues() {
        if (this.destroyed) {
            return {};
        }
        const currentValues = {};
        this.fields.forEach(field => {
            currentValues[field.descriptor.id] = this.readControl(field.control);
        });
        const values = {};
        this.fields.forEach(field => {
            if (!this.isVisible(field.descriptor, currentValues)) {
                return;
            }
            values[field.descriptor.id] = currentValues[field.descriptor.id];
        });
        return values;
    }
    getFieldValue(fieldId) {
        const values = this.getValues();
        return values[fieldId];
    }
    setValues(values) {
        if (this.destroyed) {
            return;
        }
        this.fields.forEach(field => {
            this.writeControl(field.control, values[field.descriptor.id] ??
                (field.descriptor.type === "checkbox" ? false : ""));
        });
        this.clearErrors();
        this.updateState();
    }
    setValue(fieldId, value) {
        const control = this.controls.get(fieldId);
        if (!control || this.destroyed) {
            return;
        }
        this.writeControl(control, value);
        this.clearErrors();
        this.updateState();
    }
    setDisabled(disabled) {
        this.disabled = disabled;
        this.updateState();
    }
    setBusy(busy) {
        this.busy = busy;
        this.updateState();
    }
    setErrors(errors) {
        if (this.destroyed) {
            return;
        }
        this.summary.setErrors(errors.map(error => ({
            fieldId: this.controls.has(error.fieldId)
                ? this.getFieldId(error.fieldId)
                : "",
            message: error.message
        })));
        this.fields.forEach(field => this.setFieldError(field, ""));
        errors.forEach(error => {
            const field = this.fields.find(candidate => candidate.descriptor.id === error.fieldId);
            if (field) {
                this.setFieldError(field, error.message);
            }
        });
    }
    setError(message) {
        if (!this.destroyed) {
            this.summary.setMessage(message);
            this.fields.forEach(field => this.setFieldError(field, ""));
        }
    }
    clearErrors() {
        if (this.destroyed) {
            return;
        }
        this.summary.clear();
        this.fields.forEach(field => this.setFieldError(field, ""));
    }
    validate() {
        const values = this.getValues();
        const errors = [];
        this.fields.forEach(field => {
            const { descriptor } = field;
            if (!this.isVisible(descriptor, values)) {
                return;
            }
            const value = values[descriptor.id];
            let message;
            if (this.resolveBoolean(descriptor.required, values) &&
                (typeof value === "string" ? !value.trim() : !value)) {
                message = gettext("This field is required.");
            }
            else {
                try {
                    message = descriptor.validate?.(value, { ...values });
                }
                catch {
                    message = gettext("This field could not be validated.");
                }
            }
            if (message) {
                errors.push({ fieldId: descriptor.id, message });
            }
        });
        return errors;
    }
    reset() {
        this.setValues(this.initialValues);
    }
    focus() {
        const first = this.fields.find(field => this.isVisible(field.descriptor, this.getValues()) &&
            !field.control.disabled);
        first?.control.focus();
    }
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.controller.abort();
        this.summary.destroy();
        this.controls.forEach(control => {
            if (control instanceof HTMLInputElement ||
                control instanceof HTMLTextAreaElement) {
                control.value = "";
            }
        });
        this.controls.clear();
        this.initialValues = {};
        this.element.replaceChildren();
        this.element.remove();
    }
    createField(descriptor) {
        const wrapper = document.createElement("div");
        wrapper.className = "fw-settings-field";
        wrapper.dataset.settingsField = descriptor.id;
        const controlId = this.getFieldId(descriptor.id);
        const descriptionId = `${controlId}-description`;
        const errorId = `${controlId}-error`;
        const label = document.createElement("label");
        label.className = "fw-settings-field-label";
        label.htmlFor = controlId;
        label.textContent = descriptor.label;
        const control = this.createControl(descriptor, controlId);
        control.id = controlId;
        control.name = descriptor.id;
        control.setAttribute("aria-describedby", `${descriptionId} ${errorId}`);
        const description = document.createElement("p");
        description.id = descriptionId;
        description.className = "fw-settings-field-description";
        description.textContent = descriptor.description || "";
        description.hidden = !description.textContent;
        const error = document.createElement("p");
        error.id = errorId;
        error.className = "fw-settings-field-error";
        error.hidden = true;
        wrapper.append(label, control, description, error);
        this.controls.set(descriptor.id, control);
        const signal = this.controller.signal;
        control.addEventListener("input", () => {
            this.clearErrors();
            this.updateState();
            this.options.onChange?.(this.getValues());
        }, { signal });
        control.addEventListener("change", () => this.updateState(), { signal });
        return { descriptor, wrapper, control, error };
    }
    createControl(descriptor, id) {
        if (descriptor.type === "select") {
            const select = document.createElement("select");
            select.className = "fw-text";
            if (descriptor.placeholder) {
                const option = document.createElement("option");
                option.value = "";
                option.textContent = descriptor.placeholder;
                select.appendChild(option);
            }
            descriptor.options.forEach(option => {
                const element = document.createElement("option");
                element.value = option.value;
                element.textContent = option.label;
                element.disabled = !!option.disabled;
                select.appendChild(element);
            });
            return select;
        }
        if (descriptor.type === "checkbox") {
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "fw-checkbox";
            return checkbox;
        }
        if (descriptor.type === "textarea") {
            const textarea = document.createElement("textarea");
            textarea.className = "fw-text";
            textarea.rows = 4;
            return textarea;
        }
        const input = document.createElement("input");
        input.className = "fw-text";
        input.type = descriptor.type;
        if (descriptor.placeholder) {
            input.placeholder = descriptor.placeholder;
        }
        if (descriptor.type === "password") {
            input.autocomplete = "new-password";
            input.spellcheck = false;
        }
        else if (descriptor.type === "url") {
            input.inputMode = "url";
        }
        input.id = id;
        return input;
    }
    readControl(control) {
        if (control instanceof HTMLInputElement &&
            control.type === "checkbox") {
            return control.checked;
        }
        return control.value;
    }
    writeControl(control, value) {
        if (control instanceof HTMLInputElement &&
            control.type === "checkbox") {
            control.checked = Boolean(value);
        }
        else {
            control.value = String(value);
        }
    }
    isVisible(descriptor, values) {
        return descriptor.visible?.({ ...values }) !== false;
    }
    resolveBoolean(value, values) {
        return typeof value === "function" ? value({ ...values }) : !!value;
    }
    updateState() {
        if (this.destroyed) {
            return;
        }
        const values = this.getValues();
        this.element.setAttribute("aria-busy", String(this.busy));
        this.element.classList.toggle("fw-disabled", this.disabled);
        this.fields.forEach(field => {
            const { descriptor, wrapper, control } = field;
            const visible = this.isVisible(descriptor, values);
            wrapper.hidden = !visible;
            control.disabled =
                this.disabled ||
                    this.busy ||
                    this.resolveBoolean(descriptor.disabled, values);
            if (control instanceof HTMLInputElement) {
                control.required = this.resolveBoolean(descriptor.required, values);
            }
        });
        this.submitButton.disabled = this.disabled || this.busy;
        this.submitButton.textContent = this.busy
            ? this.options.busyLabel || gettext("Saving...")
            : this.options.submitLabel || gettext("Save settings");
    }
    setFieldError(field, message) {
        field.error.textContent = message;
        field.error.hidden = !message;
        field.wrapper.classList.toggle("fw-invalid", Boolean(message));
        if (message) {
            field.control.setAttribute("aria-invalid", "true");
        }
        else {
            field.control.removeAttribute("aria-invalid");
        }
    }
    async submit() {
        if (this.destroyed || this.disabled || this.busy) {
            return;
        }
        const errors = this.validate();
        if (errors.length) {
            this.setErrors(errors);
            return;
        }
        this.clearErrors();
        if (!this.options.onSubmit) {
            return;
        }
        this.busy = true;
        this.updateState();
        try {
            const result = await this.options.onSubmit(this.getValues());
            if (this.destroyed) {
                return;
            }
            if (result && result.ok === false) {
                if (result.errors?.length) {
                    this.setErrors(result.errors);
                }
                else {
                    this.setError(result.message ||
                        gettext("Settings could not be saved."));
                }
            }
        }
        catch {
            if (!this.destroyed) {
                this.setError(gettext("Settings could not be saved."));
            }
        }
        finally {
            if (!this.destroyed) {
                this.busy = false;
                this.updateState();
            }
        }
    }
}
//# sourceMappingURL=destination_settings_form.js.map