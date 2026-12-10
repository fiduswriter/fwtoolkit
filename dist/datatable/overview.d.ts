import { DataTable } from "simple-datatables";
import { ContentMenuInit } from "../content_menu.js";
import { DatatableBulk } from "../datatable_bulk.js";
import { SortControl } from "./sort_control.js";
export interface OverviewDataTableOptions {
    /** Container element that will hold the table. */
    dom: HTMLElement;
    /** Column definitions in simple-datatables format. */
    columns: Record<string, unknown>[];
    /** Table data in simple-datatables format. */
    data: Record<string, unknown>[] | unknown[][];
    /** Index of the hidden id column. Default: 0. */
    idColumn?: number;
    /** Index of the boolean checkbox column. Default: 1. */
    checkboxColumn?: number;
    /** Optional bulk-action menu. If provided, a bulk checkbox/dropdown is rendered. */
    bulkMenu?: ContentMenuInit;
    /** Optional page object passed to the bulk menu's action callbacks. Defaults to an internal page object with `dom` and `getSelected`. */
    bulkMenuPage?: Record<string, unknown>;
    /** Extra CSS classes for the table element. */
    classes?: string[];
    /** Vertical scrolling height, e.g. "calc(100vh - 200px)". */
    scrollY?: string | false;
    /** Enable the built-in search field. */
    searchable?: boolean;
    /** `tabindex` attribute for the table element. */
    tabIndex?: number;
    /** Custom simple-datatables template function. */
    template?: (options: {
        classes: Record<string, string>;
        scrollY: string;
    }, dom: HTMLElement) => string;
    /** Explicit table headings. If omitted, headings are inferred from column definitions. */
    headings?: string[];
    /**
     * A curated list of sortable columns for the mobile "Sorting" control.
     *
     * When given, it replaces the automatically derived list. Each entry
     * names the data column to sort by and the label to show.
     */
    sortOptions?: {
        column: number;
        label: string;
        dir?: "asc" | "desc";
    }[];
    /**
     * Session storage key for the chosen sort option.
     *
     * When set, the selected column and direction survive a rebuild of the
     * table (the hosts re-create the table whenever their data changes) and
     * are re-applied on init.
     */
    sortStorageKey?: string;
    /**
     * The column the table is sorted by initially.
     *
     * Defaults to the first sortable column.
     */
    initialSort?: {
        column: number;
        dir: "asc" | "desc";
    };
    /** Localisable labels. */
    labels?: {
        noRows?: string;
        noResults?: string;
        placeholder?: string;
        searchTitle?: string;
    };
    /** Extract an id from a data row. Defaults to reading the id column cell. */
    getId?: (row: {
        cells: {
            data: unknown;
            text?: string;
        }[];
    }) => unknown;
    /** Called when the user presses Enter on a row. */
    onEnter?: (row: {
        cells: {
            data: unknown;
            text?: string;
        }[];
    }, event: KeyboardEvent) => void;
    /** Called when the user presses Delete on a row. */
    onDelete?: (row: {
        cells: {
            data: unknown;
            text?: string;
        }[];
    }, event: KeyboardEvent) => void;
    /** Called whenever the checkbox selection changes. */
    onSelectionChange?: (selected: unknown[]) => void;
    /** Optional rowRender hook. */
    rowRender?: (row: {
        cells: {
            data: unknown;
            text?: string;
        }[];
    }, tr: unknown, index: number) => void;
    /** Optional tableRender hook. */
    tableRender?: (data: unknown, table: unknown, type: string) => void;
}
export declare class OverviewDataTable {
    options: OverviewDataTableOptions;
    dom: HTMLElement;
    table: DataTable | undefined;
    dtBulk: DatatableBulk | undefined;
    lastSort: {
        column: number;
        dir: "asc" | "desc";
    };
    id: string;
    sortSelect: HTMLSelectElement | undefined;
    /** The mobile sorting control. */
    sortControl: SortControl | undefined;
    constructor(options: OverviewDataTableOptions);
    init(): void;
    /**
     * The sortable data columns, in table order.
     *
     * The `columns` definitions follow the simple-datatables model: every
     * definition names the data columns it applies to (`select` may be a list)
     * and the settings it applies to them. A data column is sortable unless
     * some definition marks it unsortable, and it is hidden when a
     * definition hides it. The label comes from the heading of that data
     * column, not from the position of the definition in the array.
     */
    getSortableColumns(): {
        column: number;
        label: string;
    }[];
    /**
     * Design 5: on narrow viewports the column headers don't fit, so sorting
     * is offered through a "Sorting" select listing every sortable column in
     * both directions. The control is hidden on wide viewports via CSS.
     */
    initSortControl(): void;
    /** Re-apply a previously chosen sort option. */
    restoreSortOption(): void;
    /** The data columns the sort control offers. */
    sortableColumnIndexes(): number[];
    syncSortControl(column: number, dir: string): void;
    insertBulkHeader(): void;
    getHeadings(): string[];
    prepareColumns(): Record<string, unknown>[];
    checkboxVisibleIndex(): number;
    renderCheckboxCell(row: {
        cells: {
            data: unknown;
            text?: string;
        }[];
    }, tr: unknown, index: number): void;
    template(options: {
        classes: Record<string, string>;
        scrollY: string;
    }, dom: HTMLElement): string;
    onSelectRow(rowIndex: number, event: KeyboardEvent): void;
    toggleRowCheckbox(rowIndex: number): void;
    notifySelectionChange(): void;
    bindRowCheckboxClick(): void;
    getSelected(): unknown[];
    update(data: Record<string, unknown>[] | unknown[][]): void;
    /**
     * Insert new rows at the end of the table.
     * Accepts the same `{data: [...rows]}` shape as simple-datatables.
     */
    insert({ data }: {
        data: unknown[][];
    }): void;
    get rows(): {
        remove: (indices: number[]) => void;
    };
    removeRows(ids: unknown[]): void;
    applyLastSort(): void;
    search(term: string): void;
    destroy(): void;
}
//# sourceMappingURL=overview.d.ts.map