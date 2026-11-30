import {ApplicationMenuController} from "./application_menu_controller.js"
import type {ApplicationMenuItem} from "./application_menu_controller.js"
import {ActionToolbar} from "./action_toolbar.js"
import type {ToolbarAction} from "./action_toolbar.js"
import {ensureCSS} from "./network.js"
import {gettext, interpolate, staticUrl} from "./settings.js"

export interface OverflowActionBarOptions {
    label?: string
    overflowLabel?: string
    actions?: readonly ToolbarAction[]
}

const copyAction = (action: ToolbarAction): ToolbarAction => ({...action})

const sameActions = (
    left: readonly ToolbarAction[],
    right: readonly ToolbarAction[]
): boolean =>
    left.length === right.length &&
    left.every((action, index) => action === right[index])

/** Adaptive action placement. ActionToolbar remains the only toolbar renderer. */
export class OverflowActionBar {
    readonly element: HTMLElement
    readonly toolbar: ActionToolbar
    readonly trigger: HTMLButtonElement
    readonly menuController: ApplicationMenuController

    private readonly controller = new AbortController()
    private readonly triggerLabel: HTMLElement
    private readonly overflowLabel: string
    private observer: ResizeObserver | null = null
    private frame: number | null = null
    private fallbackTimer: number | null = null
    private fontSet: FontFaceSet | null = null
    private actions: ToolbarAction[] = []
    private visibleIds: string[] = []
    private menuSnapshot: ToolbarAction[] = []
    private pendingFocusId: string | null = null
    private refreshing = false
    private activating = false
    private destroyed = false

    private readonly onFontsReady = (): void => this.schedule()

    constructor(options: OverflowActionBarOptions = {}) {
        ensureCSS(staticUrl("css/fwtoolkit/overflow_action_bar.css"))
        this.overflowLabel = options.overflowLabel ?? gettext("More actions")
        this.element = document.createElement("div")
        this.element.className = "fw-overflow-action-bar"
        this.element.setAttribute("role", "group")
        this.element.setAttribute(
            "aria-label",
            options.label ?? gettext("Actions")
        )

        this.toolbar = new ActionToolbar({
            label: options.label ?? gettext("Actions"),
            actions: options.actions
        })
        this.trigger = document.createElement("button")
        this.trigger.type = "button"
        this.trigger.className =
            "fw-action-toolbar__button fw-action-toolbar__button--icon-only fw-overflow-action-bar__trigger"
        this.trigger.hidden = true
        const icon = document.createElement("i")
        icon.className = "fa fa-ellipsis fw-action-toolbar__icon"
        icon.setAttribute("aria-hidden", "true")
        this.triggerLabel = document.createElement("span")
        this.triggerLabel.className = "fw-action-toolbar__label"
        this.trigger.append(icon, this.triggerLabel)

        this.menuController = new ApplicationMenuController({
            onOpen: () => {
                this.menuSnapshot = this.hiddenActions()
                const pendingId = this.pendingFocusId
                this.pendingFocusId = null
                if (pendingId) {
                    this.menuController.focusItem(pendingId)
                }
            }
        })
        this.menuController.attach(this.trigger, () => this.hiddenMenuItems())
        this.element.append(this.toolbar.element, this.trigger)
        this.actions = (options.actions ?? []).map(copyAction)
        this.visibleIds = this.actions.map(action => action.id)
        this.updateTrigger()

        window.addEventListener("resize", this.onFontsReady, {
            signal: this.controller.signal
        })
        if (typeof ResizeObserver !== "undefined") {
            this.observer = new ResizeObserver(() => this.schedule())
            this.observer.observe(this.element)
        }
        if (document.fonts) {
            this.fontSet = document.fonts
            this.fontSet.addEventListener("loadingdone", this.onFontsReady)
            void this.fontSet.ready.then(() => {
                if (!this.destroyed) {
                    this.schedule()
                }
            })
        }
        if (this.actions.length) {
            this.refresh()
        }
    }

    getVisibleActions(): readonly ToolbarAction[] {
        return this.actions
            .filter(action => this.visibleIds.includes(action.id))
            .map(copyAction)
    }

    getHiddenActions(): readonly ToolbarAction[] {
        return this.actions
            .filter(action => !this.visibleIds.includes(action.id))
            .map(copyAction)
    }

    getHiddenActionIds(): string[] {
        return this.actions
            .filter(action => !this.visibleIds.includes(action.id))
            .map(action => action.id)
    }

    setActions(actions: readonly ToolbarAction[]): void {
        if (this.destroyed) {
            return
        }
        // ActionToolbar validates before OverflowActionBar changes its model.
        this.toolbar.setActions(actions)
        this.actions = actions.map(copyAction)
        if (
            this.pendingFocusId &&
            !this.actions.some(action => action.id === this.pendingFocusId)
        ) {
            this.pendingFocusId = null
        }
        this.refresh()
    }

    update(id: string, patch: Partial<Omit<ToolbarAction, "id">>): boolean {
        if (!this.actions.some(action => action.id === id)) {
            return false
        }
        this.setActions(
            this.actions.map(action =>
                action.id === id ? {...action, ...patch} : action
            )
        )
        return true
    }

    /** Re-measure after mounting or an explicit layout/font change. */
    refresh(): void {
        if (this.destroyed || this.refreshing) {
            return
        }
        this.refreshing = true
        try {
            const focusedToolbarId = this.focusedToolbarId()
            const focusedMenuItemId = this.menuController.getFocusedItemId()
            const menuWasOpen = this.menuController.isOpen
            const availableWidth = this.availableWidth()

            // Render every action first: each decision below uses actual DOM
            // geometry, never an estimated per-action width.
            this.toolbar.setActions(this.actions)
            this.trigger.hidden = true
            if (availableWidth <= 0 || this.requiredWidth() <= availableWidth) {
                this.visibleIds = this.actions.map(action => action.id)
            } else {
                this.trigger.hidden = false
                const visible = [...this.actions]
                const hideOrder = [
                    ...[...this.actions]
                        .reverse()
                        .filter(action => action.id !== focusedToolbarId),
                    ...[...this.actions]
                        .reverse()
                        .filter(action => action.id === focusedToolbarId)
                ]
                for (const action of hideOrder) {
                    const index = visible.findIndex(
                        item => item.id === action.id
                    )
                    if (index !== -1) {
                        visible.splice(index, 1)
                    }
                    this.toolbar.setActions(visible)
                    if (this.requiredWidth() <= availableWidth) {
                        break
                    }
                }
                this.visibleIds = visible.map(action => action.id)
            }

            const hidden = this.hiddenActions()
            const hiddenChanged = !sameActions(this.menuSnapshot, hidden)
            if (menuWasOpen && hiddenChanged) {
                // A rendered ContentMenu cannot be reflowed in place. Close it
                // now and, below, reopen at the same logical item when needed.
                this.menuController.setItems(this.trigger, () =>
                    this.hiddenMenuItems()
                )
            }
            this.updateTrigger()

            if (focusedMenuItemId) {
                const visibleButton =
                    this.toolbar.getActionElement(focusedMenuItemId)
                if (visibleButton && !visibleButton.disabled) {
                    visibleButton.focus({preventScroll: true})
                } else if (menuWasOpen && hidden.length && !this.activating) {
                    this.menuController.open(this.trigger)
                    if (!this.menuController.focusItem(focusedMenuItemId)) {
                        this.pendingFocusId = null
                    }
                }
            }

            if (focusedToolbarId) {
                const visibleButton =
                    this.toolbar.getActionElement(focusedToolbarId)
                if (visibleButton && !visibleButton.disabled) {
                    if (document.activeElement !== visibleButton) {
                        visibleButton.focus({preventScroll: true})
                    }
                } else {
                    this.pendingFocusId = focusedToolbarId
                    if (!this.trigger.hidden) {
                        this.trigger.focus({preventScroll: true})
                    }
                }
            }
        } finally {
            this.refreshing = false
        }
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        if (this.frame !== null) {
            window.cancelAnimationFrame(this.frame)
            this.frame = null
        }
        if (this.fallbackTimer !== null) {
            window.clearTimeout(this.fallbackTimer)
            this.fallbackTimer = null
        }
        this.observer?.disconnect()
        this.observer = null
        this.fontSet?.removeEventListener("loadingdone", this.onFontsReady)
        this.fontSet = null
        this.controller.abort()
        this.menuController.destroy()
        this.toolbar.destroy()
        this.actions = []
        this.visibleIds = []
        this.menuSnapshot = []
        this.pendingFocusId = null
        this.element.replaceChildren()
        this.element.remove()
    }

    private hiddenActions(): ToolbarAction[] {
        return this.actions.filter(
            action => !this.visibleIds.includes(action.id)
        )
    }

    private hiddenMenuItems(): ApplicationMenuItem[] {
        return this.hiddenActions().map(action => ({
            id: action.id,
            title: action.label,
            tooltip: action.tooltip,
            icon: action.icon,
            disabled: action.disabled,
            selected: action.pressed,
            separatorBefore: action.separatorBefore,
            group: action.group,
            onSelect: () => {
                this.pendingFocusId = null
                this.activating = true
                try {
                    action.onActivate()
                } finally {
                    this.activating = false
                    if (!this.destroyed) {
                        queueMicrotask(() =>
                            this.restoreActivationFocus(action.id)
                        )
                    }
                }
            }
        }))
    }

    private restoreActivationFocus(id: string): void {
        if (this.destroyed) {
            return
        }
        const button = this.toolbar.getActionElement(id)
        if (button?.isConnected && !button.disabled) {
            button.focus({preventScroll: true})
        } else if (!this.trigger.hidden) {
            this.trigger.focus({preventScroll: true})
        }
    }

    private updateTrigger(): void {
        const count = this.hiddenActions().length
        this.trigger.hidden = count === 0
        const label = count
            ? interpolate(gettext("More actions (%s hidden)"), [String(count)])
            : this.overflowLabel
        this.trigger.setAttribute("aria-label", label)
        this.trigger.title = label
        this.triggerLabel.textContent = label
        if (!count && this.menuController.isOpen) {
            this.menuController.close(true)
        }
    }

    private focusedToolbarId(): string | null {
        const active = document.activeElement
        return active instanceof HTMLButtonElement &&
            this.toolbar.element.contains(active)
            ? (active.dataset.actionId ?? null)
            : null
    }

    private availableWidth(): number {
        const rect = this.element.getBoundingClientRect()
        const style = window.getComputedStyle(this.element)
        const padding =
            (Number.parseFloat(style.paddingLeft) || 0) +
            (Number.parseFloat(style.paddingRight) || 0)
        const width =
            this.element.clientWidth || rect.width || this.element.scrollWidth
        return Math.max(0, width - padding)
    }

    private renderedWidth(element: HTMLElement): number {
        const rect = element.getBoundingClientRect()
        return Math.max(0, rect.width, element.scrollWidth)
    }

    private requiredWidth(): number {
        const toolbarWidth = this.renderedWidth(this.toolbar.element)
        if (this.trigger.hidden) {
            return toolbarWidth
        }
        const style = window.getComputedStyle(this.element)
        const gap = Number.parseFloat(style.columnGap) || 0
        return toolbarWidth + this.renderedWidth(this.trigger) + gap
    }

    private schedule(): void {
        if (
            this.destroyed ||
            this.refreshing ||
            this.frame !== null ||
            this.fallbackTimer !== null
        ) {
            return
        }
        if (typeof window.requestAnimationFrame === "function") {
            this.frame = window.requestAnimationFrame(() => {
                this.frame = null
                this.refresh()
            })
        } else {
            this.fallbackTimer = window.setTimeout(() => {
                this.fallbackTimer = null
                this.refresh()
            }, 0)
        }
    }
}
