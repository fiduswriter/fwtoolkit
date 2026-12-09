import {escapeText} from "./basic.js"
import {FocusScope} from "./focus.js"
import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"

export type NavigationDrawerModalBehavior = boolean | "auto"

export interface NavigationDrawerState {
    open: boolean
    modal: boolean
}

export interface NavigationDrawerOptions {
    /** Mount point. Use document.body (the default) for full-page modality. */
    container?: HTMLElement
    id?: string
    header?: string
    content?: HTMLElement | DocumentFragment
    footer?: HTMLElement | DocumentFragment
    label?: string
    side?: "left" | "right"
    /** Auto is non-modal on wide viewports and modal on narrow ones. */
    modal?: NavigationDrawerModalBehavior
    breakpoint?: number
    closeOnEscape?: boolean
    closeOnBackdrop?: boolean
    initialOpen?: boolean
    initialFocus?: Element | string | null
    restoreFocus?: Element | false
    /**
     * Render the panel over the whole viewport instead of sliding in from the
     * side. Used by the mobile editor menu.
     */
    fullScreen?: boolean
    /**
     * The layout of the panel.
     *
     * "bottom" renders a bottom sheet (rounded top corners, anchored to the
     * bottom of the viewport).
     */
    layout?: "side" | "bottom"
    onOpenChange?: (state: NavigationDrawerState) => void
}

let nextNavigationDrawerId = 0

/** A responsive side/overlay panel built on the shared FocusScope stack. */
export class NavigationDrawer {
    readonly element: HTMLElement
    readonly panelElement: HTMLElement
    readonly contentElement: HTMLElement
    readonly footerElement: HTMLElement
    readonly closeButton: HTMLButtonElement
    readonly backButton: HTMLButtonElement

    private readonly id: string
    private readonly container: HTMLElement
    private readonly header: string
    private readonly label: string
    private readonly side: "left" | "right"
    private readonly closeOnEscape: boolean
    private readonly closeOnBackdrop: boolean
    private readonly initialFocus: Element | string | null
    private readonly restoreFocus: Element | false | undefined
    private readonly onOpenChange:
        ((state: NavigationDrawerState) => void) | undefined
    private readonly mediaQuery: MediaQueryList | null
    private readonly fullScreen: boolean
    private readonly layout: "side" | "bottom"

    private modalBehavior: NavigationDrawerModalBehavior
    private breakpoint: number
    private blocking = false
    private isOpenValue = false
    private destroyed = false
    private focusScope: FocusScope | null = null
    private syncingScope = false

    constructor(options: NavigationDrawerOptions = {}) {
        ensureCSS(staticUrl("css/fwtoolkit/navigation_drawer.css"))
        this.container = options.container ?? document.body
        this.id =
            options.id || `fw-navigation-drawer-${++nextNavigationDrawerId}`
        this.header = options.header ?? ""
        this.label = options.label ?? (this.header || gettext("Navigation"))
        this.side = options.side ?? "left"
        this.modalBehavior = options.modal ?? "auto"
        this.breakpoint = options.breakpoint ?? 900
        if (!Number.isFinite(this.breakpoint) || this.breakpoint < 0) {
            throw new TypeError(
                "NavigationDrawer breakpoint must be a non-negative number"
            )
        }
        this.closeOnEscape = options.closeOnEscape ?? true
        this.closeOnBackdrop = options.closeOnBackdrop ?? true
        this.initialFocus = options.initialFocus ?? null
        this.restoreFocus = options.restoreFocus
        this.onOpenChange = options.onOpenChange
        this.fullScreen = options.fullScreen ?? false
        this.layout = options.layout ?? "side"
        this.mediaQuery =
            typeof window.matchMedia === "function"
                ? window.matchMedia(`(max-width: ${this.breakpoint}px)`)
                : null

        this.element = document.createElement("div")
        this.element.id = this.id
        this.element.className = "fw-navigation-drawer"
        this.element.dataset.side = this.side
        // The panel layout is independent of the responsive "overlay"/"side"
        // state, so it gets its own attribute.
        this.element.dataset.panelLayout = this.layout
        if (this.fullScreen) {
            this.element.dataset.fullScreen = "true"
        }
        this.element.style.setProperty(
            "--fw-navigation-drawer-breakpoint",
            `${this.breakpoint}px`
        )
        this.element.hidden = true
        this.element.innerHTML = `<div class="fw-navigation-drawer-backdrop" aria-hidden="true"></div>
            <div class="fw-navigation-drawer-panel" role="dialog" tabindex="-1">
                <header class="fw-navigation-drawer-header">
                    <button type="button" class="fw-navigation-drawer-back-button" hidden title="${escapeText(gettext("Back"))}" aria-label="${escapeText(gettext("Back"))}"><span aria-hidden="true">‹</span></button>
                    <h2 class="fw-navigation-drawer-title">${escapeText(this.header)}</h2>
                    <button type="button" class="fw-navigation-drawer-close" title="${escapeText(gettext("Close"))}" aria-label="${escapeText(gettext("Close"))}"><span aria-hidden="true">×</span></button>
                </header>
                <div class="fw-navigation-drawer-content"></div>
                <footer class="fw-navigation-drawer-footer"></footer>
            </div>`
        this.panelElement = this.element.querySelector<HTMLElement>(
            ".fw-navigation-drawer-panel"
        )!
        this.contentElement = this.element.querySelector<HTMLElement>(
            ".fw-navigation-drawer-content"
        )!
        this.footerElement = this.element.querySelector<HTMLElement>(
            ".fw-navigation-drawer-footer"
        )!
        this.closeButton = this.element.querySelector<HTMLButtonElement>(
            ".fw-navigation-drawer-close"
        )!
        this.backButton = this.element.querySelector<HTMLButtonElement>(
            ".fw-navigation-drawer-back-button"
        )!
        const title = this.element.querySelector<HTMLElement>(
            ".fw-navigation-drawer-title"
        )!
        title.id = `${this.id}-title`
        if (this.header) {
            this.panelElement.setAttribute("aria-labelledby", title.id)
        } else {
            this.panelElement.setAttribute("aria-label", this.label)
        }
        if (options.content) {
            this.contentElement.append(options.content)
        }
        if (options.footer) {
            this.footerElement.append(options.footer)
            this.footerElement.hidden = false
        } else {
            this.footerElement.hidden = true
        }
        this.container.append(this.element)

        this.closeButton.addEventListener("click", this.onCloseButton)
        this.element
            .querySelector<HTMLElement>(".fw-navigation-drawer-backdrop")!
            .addEventListener("click", this.onBackdropClick)
        this.element.addEventListener("keydown", this.onKeydown)
        this.mediaQuery?.addEventListener("change", this.onViewportChange)
        window.addEventListener("resize", this.onViewportChange)
        this.updateModalState(false)

        if (options.initialOpen) {
            this.open()
        }
    }

    open(): void {
        if (this.destroyed || this.isOpenValue) {
            return
        }
        this.isOpenValue = true
        this.updateModalState(false)
        this.element.hidden = false
        this.element.dataset.state = "open"
        this.focusScope = this.createFocusScope()
        this.focusScope.activate()
        this.notifyOpenChange()
    }

    close(): void {
        if (this.destroyed || !this.isOpenValue) {
            return
        }
        this.closeInternal()
    }

    setOpen(open: boolean): void {
        if (open) {
            this.open()
        } else {
            this.close()
        }
    }

    isOpen(): boolean {
        return this.isOpenValue
    }

    isModal(): boolean {
        return this.resolveBlocking()
    }

    setModalBehavior(modal: NavigationDrawerModalBehavior): void {
        if (this.destroyed || this.modalBehavior === modal) {
            return
        }
        this.modalBehavior = modal
        this.updateModalState(true)
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        if (this.isOpenValue) {
            this.closeInternal()
        }
        this.closeButton.removeEventListener("click", this.onCloseButton)
        this.element
            .querySelector<HTMLElement>(".fw-navigation-drawer-backdrop")!
            .removeEventListener("click", this.onBackdropClick)
        this.element.removeEventListener("keydown", this.onKeydown)
        this.mediaQuery?.removeEventListener("change", this.onViewportChange)
        window.removeEventListener("resize", this.onViewportChange)
        this.contentElement.replaceChildren()
        this.footerElement.replaceChildren()
        this.element.remove()
    }

    private closeInternal(): void {
        this.isOpenValue = false
        this.element.dataset.state = "closed"
        this.focusScope?.deactivate()
        this.focusScope = null
        this.panelElement.removeAttribute("aria-modal")
        this.element.hidden = true
        this.notifyOpenChange()
    }

    private createFocusScope(): FocusScope {
        return new FocusScope({
            element: this.element,
            modal: this.blocking,
            initialFocus: this.initialFocus,
            restoreFocus: this.restoreFocus,
            onStackChange: this.syncFocusScope
        })
    }

    private resolveBlocking(): boolean {
        if (this.modalBehavior !== "auto") {
            return this.modalBehavior
        }
        return this.mediaQuery?.matches ?? window.innerWidth <= this.breakpoint
    }

    private updateModalState(notify: boolean): void {
        const previous = this.blocking
        this.blocking = this.resolveBlocking()
        this.element.dataset.layout =
            (this.mediaQuery?.matches ?? window.innerWidth <= this.breakpoint)
                ? "overlay"
                : "side"
        this.element.dataset.modal = String(this.blocking)
        if (this.blocking && this.isOpenValue) {
            this.panelElement.setAttribute("aria-modal", "true")
        } else {
            this.panelElement.removeAttribute("aria-modal")
        }
        if (
            this.isOpenValue &&
            this.focusScope &&
            this.focusScope.modal !== this.blocking
        ) {
            if (this.focusScope.isTop) {
                this.replaceFocusScope()
            }
        }
        if (notify && this.isOpenValue && previous !== this.blocking) {
            this.notifyOpenChange()
        }
    }

    private replaceFocusScope(): void {
        if (!this.focusScope || this.syncingScope) {
            return
        }
        const active = document.activeElement
        const initialFocus =
            active instanceof HTMLElement && this.element.contains(active)
                ? active
                : this.initialFocus
        this.syncingScope = true
        this.focusScope.deactivate()
        this.focusScope = this.createFocusScope()
        this.focusScope.activate(initialFocus)
        this.syncingScope = false
    }

    private syncFocusScope = (): void => {
        if (
            this.syncingScope ||
            !this.isOpenValue ||
            !this.focusScope ||
            !this.focusScope.isTop ||
            this.focusScope.modal === this.blocking
        ) {
            return
        }
        this.replaceFocusScope()
    }

    private notifyOpenChange(): void {
        this.onOpenChange?.({
            open: this.isOpenValue,
            modal: this.blocking
        })
    }

    private readonly onViewportChange = (): void => {
        this.updateModalState(true)
    }

    private readonly onCloseButton = (): void => {
        this.close()
    }

    private readonly onBackdropClick = (event: MouseEvent): void => {
        event.preventDefault()
        if (this.blocking && this.closeOnBackdrop && this.focusScope?.isTop) {
            this.close()
        }
    }

    private readonly onKeydown = (event: KeyboardEvent): void => {
        if (
            event.key === "Escape" &&
            !event.defaultPrevented &&
            this.closeOnEscape &&
            this.focusScope?.isTop
        ) {
            event.preventDefault()
            event.stopPropagation()
            this.close()
        }
    }
}
