import {escapeText} from "./basic.js"
import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"

export interface MediaCardMetadataEntry {
    label: string
    value: string
}

export type MediaCardMetadata =
    Readonly<Record<string, string>> | readonly MediaCardMetadataEntry[]

export interface MediaCardAction {
    label: string
    onAction: (item: MediaCardItem, event: MouseEvent) => void
}

export interface MediaCardItem {
    id: string
    title: string
    image?: string | null
    imageAlt?: string
    metadata?: MediaCardMetadata
    disabled?: boolean
    loading?: boolean
    error?: string | null
    action?: MediaCardAction
    /**
     * Several actions behind a menu button.
     *
     * Mutually exclusive with {@link MediaCardItem.action}.
     */
    actions?: MediaCardAction[]
}

export interface MediaCardGridOptions {
    id?: string
    items?: readonly MediaCardItem[]
    selected?: string | readonly string[] | null
    multiple?: boolean
    label?: string
    loading?: boolean
    error?: string | null
    emptyMessage?: string
    onSelect?: (selectedIds: string[]) => void
}

export interface MediaCardGridRefreshOptions {
    items?: readonly MediaCardItem[]
    selected?: string | readonly string[] | null
    loading?: boolean
    error?: string | null
}

interface FocusTarget {
    id: string
    action: boolean
    index: number
}

let nextMediaCardGridId = 0

const isSafeImageUrl = (value: unknown): value is string => {
    if (typeof value !== "string") {
        return false
    }
    const trimmed = value.trim()
    if (!trimmed || /\p{Cc}/u.test(trimmed)) {
        return false
    }
    if (
        /^data:image\/(?:png|gif|jpe?g|webp|avif|bmp|x-icon);base64,[a-z0-9+/=]+$/i.test(
            trimmed
        )
    ) {
        return true
    }
    try {
        const url = new URL(trimmed, window.location.href)
        return ["http:", "https:", "blob:"].includes(url.protocol)
    } catch {
        return false
    }
}

const metadataEntries = (
    metadata: MediaCardMetadata | undefined
): MediaCardMetadataEntry[] => {
    if (!metadata) {
        return []
    }
    if (Array.isArray(metadata)) {
        return metadata
            .filter(
                entry =>
                    !!entry &&
                    typeof entry.label === "string" &&
                    typeof entry.value === "string"
            )
            .map(entry => ({label: entry.label, value: entry.value}))
    }
    return Object.entries(metadata)
        .filter(([, value]) => typeof value === "string")
        .map(([label, value]) => ({label, value}))
}

const validateItems = (items: readonly MediaCardItem[]): MediaCardItem[] => {
    if (!Array.isArray(items)) {
        throw new TypeError("MediaCardGrid items must be an array")
    }
    const seen = new Set<string>()
    items.forEach(item => {
        if (
            !item ||
            typeof item.id !== "string" ||
            item.id.length === 0 ||
            typeof item.title !== "string"
        ) {
            throw new TypeError(
                "MediaCardGrid items need a non-empty id and a title"
            )
        }
        if (seen.has(item.id)) {
            throw new TypeError(`Duplicate MediaCardGrid item id: ${item.id}`)
        }
        seen.add(item.id)
        if (
            item.action &&
            (typeof item.action.label !== "string" ||
                typeof item.action.onAction !== "function")
        ) {
            throw new TypeError(
                "MediaCardGrid actions need a label and onAction callback"
            )
        }
        if (item.actions) {
            item.actions.forEach((action: MediaCardAction) => {
                if (
                    typeof action.label !== "string" ||
                    typeof action.onAction !== "function"
                ) {
                    throw new TypeError(
                        "MediaCardGrid actions need a label and onAction callback"
                    )
                }
            })
        }
    })
    return items.slice()
}

/** Responsive media-card layout and selection; the host owns all media data. */
export class MediaCardGrid {
    readonly element: HTMLElement

    private readonly id: string
    private readonly label: string
    private readonly emptyMessage: string
    private readonly multiple: boolean
    private readonly onSelect: ((selectedIds: string[]) => void) | undefined
    private readonly statusElement: HTMLElement
    private readonly listElement: HTMLElement

    private items: MediaCardItem[] = []
    private itemsById = new Map<string, MediaCardItem>()
    private selected: string[] = []
    private loading = false
    private error: string | null = null
    private pendingFocus: FocusTarget | null = null
    private destroyed = false

    constructor(options: MediaCardGridOptions = {}) {
        ensureCSS(staticUrl("css/fwtoolkit/media_card_grid.css"))
        this.id = options.id || `fw-media-card-grid-${++nextMediaCardGridId}`
        this.label = options.label ?? gettext("Media")
        this.emptyMessage = options.emptyMessage ?? gettext("No media items.")
        this.multiple = options.multiple ?? false
        this.onSelect = options.onSelect
        this.loading = options.loading ?? false
        this.error = options.error || null

        this.element = document.createElement("div")
        this.element.id = this.id
        this.element.className = "fw-media-card-grid"
        this.element.setAttribute("role", "group")
        this.element.setAttribute("aria-label", this.label)
        this.element.tabIndex = -1
        this.element.innerHTML = `<div class="fw-media-card-status" role="status" aria-live="polite" aria-atomic="true"></div>
            <div class="fw-media-card-list" role="list" aria-label="${escapeText(this.label)}"></div>`
        this.statusElement = this.element.querySelector<HTMLElement>(
            ".fw-media-card-status"
        )!
        this.listElement = this.element.querySelector<HTMLElement>(
            ".fw-media-card-list"
        )!

        this.replaceItems(options.items ?? [])
        this.selected = this.normalizeSelection(options.selected ?? [])
        this.render()
        this.element.addEventListener("click", this.onClick)
        this.element.addEventListener("keydown", this.onKeydown)
        this.element.addEventListener("focusout", this.onFocusOut)
        this.element.addEventListener("error", this.onImageError, true)
    }

    getSelected(): string[] {
        return this.selected.slice()
    }

    setSelected(selection: string | readonly string[] | null): void {
        if (this.destroyed) {
            return
        }
        this.selected = this.normalizeSelection(selection)
        this.updateSelectionAttributes()
    }

    setItems(items: readonly MediaCardItem[]): void {
        if (this.destroyed) {
            return
        }
        this.replaceItems(items)
        this.render()
    }

    refresh(options: MediaCardGridRefreshOptions = {}): void {
        if (this.destroyed) {
            return
        }
        if (options.items !== undefined) {
            this.replaceItems(options.items)
        }
        if (options.selected !== undefined) {
            this.selected = this.normalizeSelection(options.selected)
        }
        if (options.loading !== undefined) {
            this.loading = options.loading
        }
        if (options.error !== undefined) {
            this.error = options.error || null
        }
        this.render()
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.element.removeEventListener("click", this.onClick)
        this.element.removeEventListener("keydown", this.onKeydown)
        this.element.removeEventListener("focusout", this.onFocusOut)
        this.element.removeEventListener("error", this.onImageError, true)
        this.element.remove()
        this.element.replaceChildren()
        this.items = []
        this.itemsById.clear()
        this.selected = []
        this.pendingFocus = null
    }

    private replaceItems(items: readonly MediaCardItem[]): void {
        this.items = validateItems(items)
        this.itemsById = new Map(this.items.map(item => [item.id, item]))
        this.selected = this.selected.filter(id => this.itemsById.has(id))
    }

    private normalizeSelection(
        selection: string | readonly string[] | null
    ): string[] {
        if (selection === null) {
            return []
        }
        const values = typeof selection === "string" ? [selection] : selection
        const unique = Array.from(new Set(values)).filter(id =>
            this.itemsById.has(id)
        )
        return this.multiple ? unique : unique.slice(0, 1)
    }

    private render(): void {
        const activeFocus = this.getFocusTarget()
        if (activeFocus) {
            this.pendingFocus = activeFocus
        }
        const focusTarget = this.pendingFocus
        this.element.setAttribute("aria-busy", String(this.loading))
        this.listElement.setAttribute("aria-busy", String(this.loading))
        this.statusElement.dataset.state = "normal"
        this.statusElement.textContent = ""
        this.statusElement.setAttribute("role", "status")
        this.statusElement.setAttribute("aria-live", "polite")

        if (this.loading) {
            this.statusElement.dataset.state = "loading"
            this.statusElement.textContent = gettext("Loading media…")
            this.listElement.innerHTML = Array.from(
                {length: 3},
                () =>
                    '<div class="fw-media-card-skeleton" aria-hidden="true"></div>'
            ).join("")
        } else if (this.error) {
            this.statusElement.dataset.state = "error"
            this.statusElement.textContent = this.error
            this.statusElement.setAttribute("role", "alert")
            this.statusElement.setAttribute("aria-live", "assertive")
            this.listElement.innerHTML = ""
        } else if (this.items.length === 0) {
            this.statusElement.dataset.state = "empty"
            this.statusElement.textContent = this.emptyMessage
            this.listElement.innerHTML = ""
        } else {
            this.listElement.innerHTML = this.items
                .map(this.renderCard)
                .join("")
        }

        if (focusTarget) {
            const cards = Array.from(
                this.listElement.querySelectorAll<HTMLElement>("[data-card-id]")
            )
            const targetExists = cards.some(
                element => element.dataset.cardId === focusTarget.id
            )
            this.restoreFocus(focusTarget)
            if (targetExists || cards.length > 0) {
                this.pendingFocus = null
            }
        }
    }

    private renderActionMenu = (item: MediaCardItem): string => {
        const actions = item.actions ?? []
        if (!actions.length) {
            return ""
        }
        const menuId = escapeText(`${this.id}-actions-${item.id}`)
        return `<div class="fw-media-card-actions">
            <button type="button" class="fw-media-card-actions-button" aria-haspopup="menu" aria-expanded="false" aria-controls="${menuId}" aria-label="${escapeText(gettext("Actions"))}" data-card-actions="${escapeText(item.id)}">
                <i class="fa-solid fa-ellipsis-vertical"></i>
            </button>
            <div class="fw-menu fw-media-card-actions-menu" id="${menuId}" role="menu" hidden>
                <ul>
                    ${actions
                        .map(
                            (action, index) =>
                                `<li><button type="button" class="fw-menu-item" role="menuitem" data-card-action="${escapeText(item.id)}" data-card-action-index="${index}">${escapeText(action.label)}</button></li>`
                        )
                        .join("")}
                </ul>
            </div>
        </div>`
    }

    private renderCard = (item: MediaCardItem): string => {
        const selected = this.selected.includes(item.id)
        const disabled = !!(item.disabled || item.loading || item.error)
        const metadata = metadataEntries(item.metadata)
        const itemDomId = escapeText(`${this.id}-item-${item.id}`)
        const titleId = escapeText(`${this.id}-title-${item.id}`)
        const metadataId = escapeText(`${this.id}-metadata-${item.id}`)
        const stateId = escapeText(`${this.id}-state-${item.id}`)
        const safeImage = isSafeImageUrl(item.image)
        const hasImage =
            typeof item.image === "string" && item.image.trim().length > 0
        const fallbackLabel = hasImage
            ? gettext("Image unavailable")
            : gettext("No image")
        const initial = Array.from(item.title.trim())[0]?.toUpperCase() || "?"
        const state = item.loading
            ? `<span id="${stateId}" class="fw-media-card-state">${escapeText(gettext("Loading…"))}</span>`
            : item.error
              ? `<span id="${stateId}" class="fw-media-card-state fw-media-card-error">${escapeText(item.error)}</span>`
              : ""
        const describedBy = [
            metadata.length > 0 ? metadataId : "",
            state ? stateId : ""
        ]
            .filter(Boolean)
            .join(" ")
        const classes = [
            "fw-media-card",
            selected ? "fw-selected" : "",
            disabled ? "fw-disabled" : ""
        ]
            .filter(Boolean)
            .join(" ")
        return `<article id="${itemDomId}" class="${classes}" data-card-id="${escapeText(item.id)}" role="listitem">
            <div class="fw-media-card-select" data-card-select="${escapeText(item.id)}" role="checkbox" aria-checked="${selected}" aria-labelledby="${titleId}"${describedBy ? ` aria-describedby="${describedBy}"` : ""}${disabled ? ' aria-disabled="true"' : ""} tabindex="0">
                <div class="fw-media-card-image" data-image-state="${safeImage ? "loading" : hasImage ? "error" : "missing"}">
                    ${
                        safeImage
                            ? `<img src="${escapeText(item.image!)}" alt="${escapeText(item.imageAlt ?? "")}" loading="lazy" decoding="async">`
                            : ""
                    }
                    <span class="fw-media-card-image-fallback" role="img" aria-label="${escapeText(fallbackLabel)}"${safeImage ? " hidden" : ""}>
                        <span class="fw-media-card-image-initial" aria-hidden="true">${escapeText(initial)}</span>
                        <span class="fw-media-card-image-fallback-label">${escapeText(fallbackLabel)}</span>
                    </span>
                </div>
                <div class="fw-media-card-body">
                    <h3 class="fw-media-card-title" id="${titleId}">${escapeText(item.title)}</h3>
                    ${
                        metadata.length > 0
                            ? `<dl class="fw-media-card-metadata" id="${metadataId}">${metadata
                                  .map(
                                      entry =>
                                          `<div><dt>${escapeText(entry.label)}</dt><dd>${escapeText(entry.value)}</dd></div>`
                                  )
                                  .join("")}</dl>`
                            : ""
                    }
                    ${state}
                </div>
            </div>
            ${
                item.action
                    ? `<button type="button" class="fw-media-card-action" data-card-action="${escapeText(item.id)}"${disabled ? " disabled" : ""}>${escapeText(item.action.label)}</button>`
                    : ""
            }
            ${this.renderActionMenu(item)}
        </article>`
    }

    private updateSelectionAttributes(): void {
        this.listElement
            .querySelectorAll<HTMLElement>("[data-card-select]")
            .forEach(element => {
                const selected = this.selected.includes(
                    element.dataset.cardSelect ?? ""
                )
                element.setAttribute("aria-checked", String(selected))
                element
                    .closest(".fw-media-card")
                    ?.classList.toggle("fw-selected", selected)
            })
    }

    /** Open or close the action menu of a card. */
    private toggleActionMenu(button: HTMLElement): void {
        const itemId = button.dataset.cardActions ?? ""
        const menu = this.listElement.querySelector<HTMLElement>(
            `#${CSS.escape(`${this.id}-actions-${itemId}`)}`
        )
        if (!menu) {
            return
        }
        const isOpen = !menu.hidden
        this.closeActionMenus()
        if (isOpen) {
            return
        }
        menu.hidden = false
        button.setAttribute("aria-expanded", "true")
    }

    /** Close every open action menu. */
    private closeActionMenus(): void {
        this.listElement
            .querySelectorAll<HTMLElement>(".fw-media-card-actions-menu")
            .forEach(menu => {
                menu.hidden = true
            })
        this.listElement
            .querySelectorAll<HTMLElement>("[data-card-actions]")
            .forEach(button => {
                button.setAttribute("aria-expanded", "false")
            })
    }

    private selectByUser(id: string): void {
        const item = this.itemsById.get(id)
        if (!item || item.disabled || item.loading || item.error) {
            return
        }
        const previous = this.selected
        this.selected = this.multiple
            ? previous.includes(id)
                ? previous.filter(selectedId => selectedId !== id)
                : [...previous, id]
            : [id]
        if (this.selected.join("\u0000") === previous.join("\u0000")) {
            return
        }
        this.updateSelectionAttributes()
        this.onSelect?.(this.getSelected())
    }

    private getFocusTarget(): FocusTarget | null {
        const active = document.activeElement
        if (!(active instanceof Element) || !this.element.contains(active)) {
            return null
        }
        const card = active.closest<HTMLElement>("[data-card-id]")
        if (!card) {
            return null
        }
        const cards = Array.from(
            this.listElement.querySelectorAll<HTMLElement>("[data-card-id]")
        )
        return {
            id: card.dataset.cardId ?? "",
            action: !!active.closest("[data-card-action]"),
            index: cards.indexOf(card)
        }
    }

    private restoreFocus(target: FocusTarget): void {
        const cards = Array.from(
            this.listElement.querySelectorAll<HTMLElement>("[data-card-id]")
        )
        const card =
            cards.find(element => element.dataset.cardId === target.id) ??
            cards[Math.min(Math.max(target.index, 0), cards.length - 1)]
        const actionButton = target.action
            ? card?.querySelector<HTMLButtonElement>("[data-card-action]")
            : null
        const focusElement =
            actionButton && !actionButton.disabled
                ? actionButton
                : card?.querySelector<HTMLElement>("[data-card-select]")
        if (focusElement) {
            focusElement.focus({preventScroll: true})
        } else {
            this.element.focus({preventScroll: true})
        }
    }

    private readonly onFocusOut = (event: FocusEvent): void => {
        if (
            event.relatedTarget instanceof Node &&
            this.element.contains(event.relatedTarget)
        ) {
            return
        }
        this.pendingFocus = null
    }

    private readonly onClick = (event: MouseEvent): void => {
        if (!(event.target instanceof Element)) {
            return
        }
        // The action menu button toggles its menu.
        const actionsButton = event.target.closest<HTMLElement>(
            "[data-card-actions]"
        )
        if (actionsButton && this.element.contains(actionsButton)) {
            event.preventDefault()
            event.stopPropagation()
            this.toggleActionMenu(actionsButton)
            return
        }
        // An entry of an open action menu runs its action.
        const actionEntry = event.target.closest<HTMLElement>(
            "[data-card-action-index]"
        )
        if (actionEntry && this.element.contains(actionEntry)) {
            event.preventDefault()
            event.stopPropagation()
            const item = this.itemsById.get(
                actionEntry.dataset.cardAction ?? ""
            )
            const index = Number.parseInt(
                actionEntry.dataset.cardActionIndex ?? "",
                10
            )
            const action = item?.actions?.[index]
            this.closeActionMenus()
            if (item && action && !item.disabled) {
                action.onAction(item, event)
            }
            return
        }
        const action = event.target.closest<HTMLElement>("[data-card-action]")
        if (action && this.element.contains(action)) {
            event.preventDefault()
            event.stopPropagation()
            const item = this.itemsById.get(action.dataset.cardAction ?? "")
            if (
                item?.action &&
                !item.disabled &&
                !item.loading &&
                !item.error
            ) {
                item.action.onAction(item, event)
            }
            return
        }
        const select = event.target.closest<HTMLElement>("[data-card-select]")
        if (!select || !this.element.contains(select)) {
            return
        }
        const id = select.dataset.cardSelect ?? ""
        select.focus({preventScroll: true})
        this.selectByUser(id)
    }

    private readonly onKeydown = (event: KeyboardEvent): void => {
        if (
            event.defaultPrevented ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            !(event.target instanceof Element)
        ) {
            return
        }
        if (event.target.closest("[data-card-action]")) {
            return
        }
        const select = event.target.closest<HTMLElement>("[data-card-select]")
        if (!select || !this.element.contains(select)) {
            return
        }
        if (["Enter", " ", "Spacebar"].includes(event.key)) {
            event.preventDefault()
            this.selectByUser(select.dataset.cardSelect ?? "")
        }
    }

    private readonly onImageError = (event: Event): void => {
        if (!(event.target instanceof HTMLImageElement)) {
            return
        }
        const card = event.target.closest<HTMLElement>("[data-card-id]")
        const fallback = card?.querySelector<HTMLElement>(
            ".fw-media-card-image-fallback"
        )
        const imageContainer = card?.querySelector<HTMLElement>(
            ".fw-media-card-image"
        )
        if (!fallback || !imageContainer) {
            return
        }
        event.target.remove()
        fallback.hidden = false
        fallback.setAttribute("aria-label", gettext("Image unavailable"))
        const label = fallback.querySelector<HTMLElement>(
            ".fw-media-card-image-fallback-label"
        )
        if (label) {
            label.textContent = gettext("Image unavailable")
        }
        imageContainer.dataset.imageState = "error"
    }
}
