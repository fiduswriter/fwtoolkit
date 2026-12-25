export interface SortOption {
    /** The data column to sort by. */
    column: number;
    /** The label shown in the control. */
    label: string;
}
export interface SortValue {
    column: number;
    dir: "asc" | "desc";
}
export interface SortControlOptions {
    /** The id of the select element. */
    id?: string;
    /** The columns the control offers, in table order. */
    options: SortOption[];
    /** The currently selected sort. */
    value: SortValue;
    /**
     * A session storage key. When set, the chosen sort survives a rebuild of
     * the control.
     */
    storageKey?: string;
    /** Called when the user picks another sort. */
    onChange?: (value: SortValue) => void;
}
/**
 * Design 5: a "Sorting" select that offers every sortable column in both
 * directions. It is used by the overview data table on narrow viewports and
 * by the card layouts, which have no table headers to sort through.
 */
export declare class SortControl {
    readonly element: HTMLElement;
    readonly select: HTMLSelectElement;
    private readonly options;
    private readonly storageKey;
    private readonly onChange;
    private value;
    constructor(options: SortControlOptions);
    /** The currently selected sort. */
    getValue(): SortValue;
    /** Select a sort without notifying the host. */
    setValue(value: SortValue): void;
    /**
     * The sort stored under the control's storage key, if any.
     */
    getStoredValue(): SortValue | null;
    /** Remember the chosen sort so it survives a rebuild of the control. */
    store(): void;
}
//# sourceMappingURL=sort_control.d.ts.map