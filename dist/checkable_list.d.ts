export interface CheckableListOption {
    id: string | number;
    label: string;
}
export interface CheckableListOptions {
    dom: HTMLElement;
    options: CheckableListOption[];
    initialValue?: (string | number)[];
    multiple?: boolean;
    onChange?: (selected: (string | number)[]) => void;
}
/**
 * A list of checkable labels for single or multiple selection.
 *
 * Each option wraps a real checkbox so the list is fully keyboard usable
 * (Tab to focus, Space to toggle). The visible label box handles pointer
 * clicks and keeps the checked class and selected set in sync.
 */
export declare class CheckableList {
    dom: HTMLElement;
    options: CheckableListOptions;
    private selected;
    constructor(options: CheckableListOptions);
    get value(): (string | number)[];
    private render;
    private updateSelection;
    private readId;
}
//# sourceMappingURL=checkable_list.d.ts.map