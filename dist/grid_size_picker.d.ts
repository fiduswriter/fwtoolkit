export interface GridSize {
    rows: number;
    columns: number;
}
export interface GridSizePickerOptions {
    dom: HTMLElement;
    value?: GridSize;
    maxRows?: number;
    maxColumns?: number;
    label?: string;
    /** Hidden form fields use `${name}[rows]` and `${name}[columns]`. */
    name?: string;
    rowName?: string;
    columnName?: string;
    disabled?: boolean;
    onChange?: (value: GridSize) => void;
}
export declare class GridSizePicker {
    readonly element: HTMLElement;
    private readonly id;
    private readonly maxRows;
    private readonly maxColumns;
    private readonly cells;
    private readonly rowInput;
    private readonly columnInput;
    private readonly statusElement;
    private readonly options;
    private readonly listenerController;
    private value;
    private focusedIndex;
    private disabled;
    private destroyed;
    constructor(options: GridSizePickerOptions);
    getValue(): GridSize;
    setValue(value: GridSize): void;
    setDisabled(disabled: boolean): void;
    focus(): void;
    destroy(): void;
    private clamp;
    private describe;
    private indexOf;
    private handleKeydown;
    private setFocusedIndex;
    private choose;
    private updateSelection;
}
//# sourceMappingURL=grid_size_picker.d.ts.map