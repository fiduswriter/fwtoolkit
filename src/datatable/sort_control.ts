import {escapeText} from "../basic.js"
import {gettext} from "../settings.js"

export interface SortOption {
    /** The data column to sort by. */
    column: number
    /** The label shown in the control. */
    label: string
}

export interface SortValue {
    column: number
    dir: "asc" | "desc"
}

export interface SortControlOptions {
    /** The id of the select element. */
    id?: string
    /** The columns the control offers, in table order. */
    options: SortOption[]
    /** The currently selected sort. */
    value: SortValue
    /**
     * A session storage key. When set, the chosen sort survives a rebuild of
     * the control.
     */
    storageKey?: string
    /** Called when the user picks another sort. */
    onChange?: (value: SortValue) => void
}

let nextSortControlId = 0

/**
 * Design 5: a "Sorting" select that offers every sortable column in both
 * directions. It is used by the overview data table on narrow viewports and
 * by the card layouts, which have no table headers to sort through.
 */
export class SortControl {
    readonly element: HTMLElement
    readonly select: HTMLSelectElement

    private readonly options: SortOption[]
    private readonly storageKey: string | undefined
    private readonly onChange: ((value: SortValue) => void) | undefined
    private value: SortValue

    constructor(options: SortControlOptions) {
        this.options = options.options
        this.storageKey = options.storageKey
        this.onChange = options.onChange
        this.value = options.value

        const id = options.id || `fw-sort-control-${++nextSortControlId}`
        this.element = document.createElement("div")
        this.element.className = "fw-dt-sort"
        const entries = this.options
            .map(
                ({column, label}) =>
                    `<option value="${column}:asc">${escapeText(`${label} ${gettext("ascending")}`)}</option>
                    <option value="${column}:desc">${escapeText(`${label} ${gettext("descending")}`)}</option>`
            )
            .join("")
        this.element.innerHTML = `<label for="${id}">${escapeText(gettext("Sorting"))}</label>
            <select id="${id}" class="fw-dt-sort-select">${entries}</select>`
        this.select = this.element.querySelector("select") as HTMLSelectElement
        this.select.addEventListener("change", () => {
            const [column, dir] = this.select.value.split(":") as [
                string,
                "asc" | "desc"
            ]
            this.value = {
                column: parseInt(column),
                dir: dir as "asc" | "desc"
            }
            this.store()
            this.onChange?.({...this.value})
        })
        this.setValue(this.value)
    }

    /** The currently selected sort. */
    getValue(): SortValue {
        return {...this.value}
    }

    /** Select a sort without notifying the host. */
    setValue(value: SortValue): void {
        this.value = {...value}
        this.select.value = `${value.column}:${value.dir}`
    }

    /**
     * The sort stored under the control's storage key, if any.
     */
    getStoredValue(): SortValue | null {
        const key = this.storageKey
        if (!key) {
            return null
        }
        try {
            const raw = sessionStorage.getItem(key)
            const stored = raw ? JSON.parse(raw) : null
            if (!stored || typeof stored.column !== "number") {
                return null
            }
            return {
                column: stored.column,
                dir: stored.dir === "desc" ? "desc" : "asc"
            }
        } catch {
            return null
        }
    }

    /** Remember the chosen sort so it survives a rebuild of the control. */
    store(): void {
        const key = this.storageKey
        if (!key) {
            return
        }
        try {
            sessionStorage.setItem(key, JSON.stringify(this.value))
        } catch {
            // Storage may be unavailable (private mode, disabled cookies).
        }
    }
}
