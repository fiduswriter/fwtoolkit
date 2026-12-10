export interface BooleanSwitchOptions {
    id?: string;
    name?: string;
    label?: string;
    description?: string;
    checked?: boolean;
    disabled?: boolean;
    onLabel?: string;
    offLabel?: string;
    onChange?: (checked: boolean) => void;
}
/** An accessible switch backed by one real checkbox. */
export declare class BooleanSwitch {
    readonly element: HTMLDivElement;
    readonly input: HTMLInputElement;
    private readonly options;
    private readonly descriptionId;
    private readonly description;
    private readonly state;
    private disabled;
    private destroyed;
    private readonly handleChange;
    constructor(options?: BooleanSwitchOptions);
    private renderState;
    private updateState;
    get checked(): boolean;
    set checked(value: boolean);
    setChecked(checked: boolean): void;
    setDisabled(disabled: boolean): void;
    destroy(): void;
}
//# sourceMappingURL=boolean_switch.d.ts.map