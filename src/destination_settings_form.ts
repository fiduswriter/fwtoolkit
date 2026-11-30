import {FormErrorItem, FormErrorSummary} from "./form_error_summary.js"
import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"

export type SettingsFormValue = string | boolean
export type SettingsFormValues = Record<string, SettingsFormValue>

interface SettingsFieldBase {
    id: string
    label: string
    description?: string
    required?: boolean | ((values: SettingsFormValues) => boolean)
    disabled?: boolean | ((values: SettingsFormValues) => boolean)
    visible?: (values: SettingsFormValues) => boolean
    validate?: (
        value: SettingsFormValue,
        values: SettingsFormValues
    ) => string | null | void
}

export type SettingsTextFieldType =
    "text" | "password" | "url" | "number" | "textarea"

export interface SettingsTextFieldDescriptor extends SettingsFieldBase {
    type: SettingsTextFieldType
    placeholder?: string
}

export interface SettingsSelectOption {
    value: string
    label: string
    disabled?: boolean
}

export interface SettingsSelectFieldDescriptor extends SettingsFieldBase {
    type: "select"
    options: readonly SettingsSelectOption[]
    placeholder?: string
}

export interface SettingsCheckboxFieldDescriptor extends SettingsFieldBase {
    type: "checkbox"
}

export type SettingsFieldDescriptor =
    | SettingsTextFieldDescriptor
    | SettingsSelectFieldDescriptor
    | SettingsCheckboxFieldDescriptor

export type SettingsFormSubmitResult = void | {
    ok: false
    message?: string
    errors?: FormErrorItem[]
}

export interface DestinationSettingsFormOptions {
    dom: HTMLElement
    fields: readonly SettingsFieldDescriptor[]
    values?: SettingsFormValues
    label?: string
    submitLabel?: string
    busyLabel?: string
    disabled?: boolean
    onChange?: (values: SettingsFormValues) => void
    onSubmit?: (
        values: SettingsFormValues
    ) => SettingsFormSubmitResult | Promise<SettingsFormSubmitResult>
}

interface FieldElements {
    descriptor: SettingsFieldDescriptor
    wrapper: HTMLDivElement
    control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    error: HTMLParagraphElement
}

let nextSettingsFormId = 0

/** Generic host-defined settings fields with no provider or credential policy. */
export class DestinationSettingsForm {
    readonly element: HTMLFormElement
    private readonly options: DestinationSettingsFormOptions
    private readonly fields: FieldElements[]
    private readonly controls = new Map<string, FieldElements["control"]>()
    private readonly summary: FormErrorSummary
    private readonly submitButton: HTMLButtonElement
    private readonly controller = new AbortController()
    private readonly id: string
    private initialValues: SettingsFormValues
    private disabled: boolean
    private busy = false
    private destroyed = false

    constructor(options: DestinationSettingsFormOptions) {
        this.options = options
        this.id = `fw-settings-form-${++nextSettingsFormId}`
        this.disabled = !!options.disabled
        this.initialValues = {...options.values}
        const ids = new Set<string>()
        options.fields.forEach(field => {
            if (!field.id || ids.has(field.id)) {
                throw new Error(
                    "Settings field ids must be non-empty and unique"
                )
            }
            ids.add(field.id)
        })
        ensureCSS(staticUrl("css/fwtoolkit/destination_settings_form.css"))
        this.element = document.createElement("form")
        this.element.className = "fw-settings-form"
        this.element.noValidate = true
        this.element.setAttribute(
            "aria-label",
            options.label || gettext("Settings")
        )
        this.element.setAttribute("aria-busy", "false")
        this.fields = options.fields.map(field => this.createField(field))
        this.fields.forEach(field => this.element.appendChild(field.wrapper))
        this.summary = new FormErrorSummary({focusFirstInvalid: true})
        this.summary.element.classList.add("fw-settings-form-summary")
        this.element.appendChild(this.summary.element)
        this.submitButton = document.createElement("button")
        this.submitButton.type = "submit"
        this.submitButton.className =
            "fw-button fw-green fw-settings-form-submit"
        this.submitButton.textContent =
            options.submitLabel || gettext("Save settings")
        this.element.appendChild(this.submitButton)
        options.dom.appendChild(this.element)
        this.element.addEventListener(
            "submit",
            event => {
                event.preventDefault()
                void this.submit()
            },
            {signal: this.controller.signal}
        )
        this.setValues(options.values || {})
    }

    getFieldId(fieldId: string): string {
        return `${this.id}-${fieldId}`
    }

    getValues(): SettingsFormValues {
        if (this.destroyed) {
            return {}
        }
        const currentValues: SettingsFormValues = {}
        this.fields.forEach(field => {
            currentValues[field.descriptor.id] = this.readControl(field.control)
        })
        const values: SettingsFormValues = {}
        this.fields.forEach(field => {
            if (!this.isVisible(field.descriptor, currentValues)) {
                return
            }
            values[field.descriptor.id] = currentValues[field.descriptor.id]
        })
        return values
    }

    getFieldValue(fieldId: string): SettingsFormValue | undefined {
        const values = this.getValues()
        return values[fieldId]
    }

    setValues(values: SettingsFormValues): void {
        if (this.destroyed) {
            return
        }
        this.fields.forEach(field => {
            this.writeControl(
                field.control,
                values[field.descriptor.id] ??
                    (field.descriptor.type === "checkbox" ? false : "")
            )
        })
        this.clearErrors()
        this.updateState()
    }

    setValue(fieldId: string, value: SettingsFormValue): void {
        const control = this.controls.get(fieldId)
        if (!control || this.destroyed) {
            return
        }
        this.writeControl(control, value)
        this.clearErrors()
        this.updateState()
    }

    setDisabled(disabled: boolean): void {
        this.disabled = disabled
        this.updateState()
    }

    setBusy(busy: boolean): void {
        this.busy = busy
        this.updateState()
    }

    setErrors(errors: FormErrorItem[]): void {
        if (this.destroyed) {
            return
        }
        this.summary.setErrors(
            errors.map(error => ({
                fieldId: this.controls.has(error.fieldId)
                    ? this.getFieldId(error.fieldId)
                    : "",
                message: error.message
            }))
        )
        this.fields.forEach(field => this.setFieldError(field, ""))
        errors.forEach(error => {
            const field = this.fields.find(
                candidate => candidate.descriptor.id === error.fieldId
            )
            if (field) {
                this.setFieldError(field, error.message)
            }
        })
    }

    setError(message: string): void {
        if (!this.destroyed) {
            this.summary.setMessage(message)
            this.fields.forEach(field => this.setFieldError(field, ""))
        }
    }

    clearErrors(): void {
        if (this.destroyed) {
            return
        }
        this.summary.clear()
        this.fields.forEach(field => this.setFieldError(field, ""))
    }

    validate(): FormErrorItem[] {
        const values = this.getValues()
        const errors: FormErrorItem[] = []
        this.fields.forEach(field => {
            const {descriptor} = field
            if (!this.isVisible(descriptor, values)) {
                return
            }
            const value = values[descriptor.id]
            let message: string | null | void
            if (
                this.resolveBoolean(descriptor.required, values) &&
                (typeof value === "string" ? !value.trim() : !value)
            ) {
                message = gettext("This field is required.")
            } else {
                try {
                    message = descriptor.validate?.(value, {...values})
                } catch {
                    message = gettext("This field could not be validated.")
                }
            }
            if (message) {
                errors.push({fieldId: descriptor.id, message})
            }
        })
        return errors
    }

    reset(): void {
        this.setValues(this.initialValues)
    }

    focus(): void {
        const first = this.fields.find(
            field =>
                this.isVisible(field.descriptor, this.getValues()) &&
                !field.control.disabled
        )
        first?.control.focus()
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.controller.abort()
        this.summary.destroy()
        this.controls.forEach(control => {
            if (
                control instanceof HTMLInputElement ||
                control instanceof HTMLTextAreaElement
            ) {
                control.value = ""
            }
        })
        this.controls.clear()
        this.initialValues = {}
        this.element.replaceChildren()
        this.element.remove()
    }

    private createField(descriptor: SettingsFieldDescriptor): FieldElements {
        const wrapper = document.createElement("div")
        wrapper.className = "fw-settings-field"
        wrapper.dataset.settingsField = descriptor.id
        const controlId = this.getFieldId(descriptor.id)
        const descriptionId = `${controlId}-description`
        const errorId = `${controlId}-error`
        const label = document.createElement("label")
        label.className = "fw-settings-field-label"
        label.htmlFor = controlId
        label.textContent = descriptor.label
        const control = this.createControl(descriptor, controlId)
        control.id = controlId
        control.name = descriptor.id
        control.setAttribute("aria-describedby", `${descriptionId} ${errorId}`)
        const description = document.createElement("p")
        description.id = descriptionId
        description.className = "fw-settings-field-description"
        description.textContent = descriptor.description || ""
        description.hidden = !description.textContent
        const error = document.createElement("p")
        error.id = errorId
        error.className = "fw-settings-field-error"
        error.hidden = true
        wrapper.append(label, control, description, error)
        this.controls.set(descriptor.id, control)
        const signal = this.controller.signal
        control.addEventListener(
            "input",
            () => {
                this.clearErrors()
                this.updateState()
                this.options.onChange?.(this.getValues())
            },
            {signal}
        )
        control.addEventListener("change", () => this.updateState(), {signal})
        return {descriptor, wrapper, control, error}
    }

    private createControl(
        descriptor: SettingsFieldDescriptor,
        id: string
    ): FieldElements["control"] {
        if (descriptor.type === "select") {
            const select = document.createElement("select")
            select.className = "fw-text"
            if (descriptor.placeholder) {
                const option = document.createElement("option")
                option.value = ""
                option.textContent = descriptor.placeholder
                select.appendChild(option)
            }
            descriptor.options.forEach(option => {
                const element = document.createElement("option")
                element.value = option.value
                element.textContent = option.label
                element.disabled = !!option.disabled
                select.appendChild(element)
            })
            return select
        }
        if (descriptor.type === "checkbox") {
            const checkbox = document.createElement("input")
            checkbox.type = "checkbox"
            checkbox.className = "fw-checkbox"
            return checkbox
        }
        if (descriptor.type === "textarea") {
            const textarea = document.createElement("textarea")
            textarea.className = "fw-text"
            textarea.rows = 4
            return textarea
        }
        const input = document.createElement("input")
        input.className = "fw-text"
        input.type = descriptor.type
        if (descriptor.placeholder) {
            input.placeholder = descriptor.placeholder
        }
        if (descriptor.type === "password") {
            input.autocomplete = "new-password"
            input.spellcheck = false
        } else if (descriptor.type === "url") {
            input.inputMode = "url"
        }
        input.id = id
        return input
    }

    private readControl(control: FieldElements["control"]): SettingsFormValue {
        if (
            control instanceof HTMLInputElement &&
            control.type === "checkbox"
        ) {
            return control.checked
        }
        return control.value
    }

    private writeControl(
        control: FieldElements["control"],
        value: SettingsFormValue
    ): void {
        if (
            control instanceof HTMLInputElement &&
            control.type === "checkbox"
        ) {
            control.checked = Boolean(value)
        } else {
            control.value = String(value)
        }
    }

    private isVisible(
        descriptor: SettingsFieldDescriptor,
        values: SettingsFormValues
    ): boolean {
        return descriptor.visible?.({...values}) !== false
    }

    private resolveBoolean(
        value: boolean | ((values: SettingsFormValues) => boolean) | undefined,
        values: SettingsFormValues
    ): boolean {
        return typeof value === "function" ? value({...values}) : !!value
    }

    private updateState(): void {
        if (this.destroyed) {
            return
        }
        const values = this.getValues()
        this.element.setAttribute("aria-busy", String(this.busy))
        this.element.classList.toggle("fw-disabled", this.disabled)
        this.fields.forEach(field => {
            const {descriptor, wrapper, control} = field
            const visible = this.isVisible(descriptor, values)
            wrapper.hidden = !visible
            control.disabled =
                this.disabled ||
                this.busy ||
                this.resolveBoolean(descriptor.disabled, values)
            if (control instanceof HTMLInputElement) {
                control.required = this.resolveBoolean(
                    descriptor.required,
                    values
                )
            }
        })
        this.submitButton.disabled = this.disabled || this.busy
        this.submitButton.textContent = this.busy
            ? this.options.busyLabel || gettext("Saving...")
            : this.options.submitLabel || gettext("Save settings")
    }

    private setFieldError(field: FieldElements, message: string): void {
        field.error.textContent = message
        field.error.hidden = !message
        field.wrapper.classList.toggle("fw-invalid", Boolean(message))
        if (message) {
            field.control.setAttribute("aria-invalid", "true")
        } else {
            field.control.removeAttribute("aria-invalid")
        }
    }

    private async submit(): Promise<void> {
        if (this.destroyed || this.disabled || this.busy) {
            return
        }
        const errors = this.validate()
        if (errors.length) {
            this.setErrors(errors)
            return
        }
        this.clearErrors()
        if (!this.options.onSubmit) {
            return
        }
        this.busy = true
        this.updateState()
        try {
            const result = await this.options.onSubmit(this.getValues())
            if (this.destroyed) {
                return
            }
            if (result && result.ok === false) {
                if (result.errors?.length) {
                    this.setErrors(result.errors)
                } else {
                    this.setError(
                        result.message ||
                            gettext("Settings could not be saved.")
                    )
                }
            }
        } catch {
            if (!this.destroyed) {
                this.setError(gettext("Settings could not be saved."))
            }
        } finally {
            if (!this.destroyed) {
                this.busy = false
                this.updateState()
            }
        }
    }
}
