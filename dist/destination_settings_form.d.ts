import { FormErrorItem } from "./form_error_summary.js";
export type SettingsFormValue = string | boolean;
export type SettingsFormValues = Record<string, SettingsFormValue>;
interface SettingsFieldBase {
    id: string;
    label: string;
    description?: string;
    required?: boolean | ((values: SettingsFormValues) => boolean);
    disabled?: boolean | ((values: SettingsFormValues) => boolean);
    visible?: (values: SettingsFormValues) => boolean;
    validate?: (value: SettingsFormValue, values: SettingsFormValues) => string | null | void;
}
export type SettingsTextFieldType = "text" | "password" | "url" | "number" | "textarea";
export interface SettingsTextFieldDescriptor extends SettingsFieldBase {
    type: SettingsTextFieldType;
    placeholder?: string;
}
export interface SettingsSelectOption {
    value: string;
    label: string;
    disabled?: boolean;
}
export interface SettingsSelectFieldDescriptor extends SettingsFieldBase {
    type: "select";
    options: readonly SettingsSelectOption[];
    placeholder?: string;
}
export interface SettingsCheckboxFieldDescriptor extends SettingsFieldBase {
    type: "checkbox";
}
export type SettingsFieldDescriptor = SettingsTextFieldDescriptor | SettingsSelectFieldDescriptor | SettingsCheckboxFieldDescriptor;
export type SettingsFormSubmitResult = void | {
    ok: false;
    message?: string;
    errors?: FormErrorItem[];
};
export interface DestinationSettingsFormOptions {
    dom: HTMLElement;
    fields: readonly SettingsFieldDescriptor[];
    values?: SettingsFormValues;
    label?: string;
    submitLabel?: string;
    busyLabel?: string;
    disabled?: boolean;
    onChange?: (values: SettingsFormValues) => void;
    onSubmit?: (values: SettingsFormValues) => SettingsFormSubmitResult | Promise<SettingsFormSubmitResult>;
}
/** Generic host-defined settings fields with no provider or credential policy. */
export declare class DestinationSettingsForm {
    readonly element: HTMLFormElement;
    private readonly options;
    private readonly fields;
    private readonly controls;
    private readonly summary;
    private readonly submitButton;
    private readonly controller;
    private readonly id;
    private initialValues;
    private disabled;
    private busy;
    private destroyed;
    constructor(options: DestinationSettingsFormOptions);
    getFieldId(fieldId: string): string;
    getValues(): SettingsFormValues;
    getFieldValue(fieldId: string): SettingsFormValue | undefined;
    setValues(values: SettingsFormValues): void;
    setValue(fieldId: string, value: SettingsFormValue): void;
    setDisabled(disabled: boolean): void;
    setBusy(busy: boolean): void;
    setErrors(errors: FormErrorItem[]): void;
    setError(message: string): void;
    clearErrors(): void;
    validate(): FormErrorItem[];
    reset(): void;
    focus(): void;
    destroy(): void;
    private createField;
    private createControl;
    private readControl;
    private writeControl;
    private isVisible;
    private resolveBoolean;
    private updateState;
    private setFieldError;
    private submit;
}
export {};
//# sourceMappingURL=destination_settings_form.d.ts.map