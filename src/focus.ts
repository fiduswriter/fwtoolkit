const FOCUSABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "button:not([disabled])",
    "iframe",
    "object",
    "embed",
    "[tabindex]",
    "[contenteditable='true']"
].join(",")

// A layer that is itself a modal the user must be able to interact with even
// while a (different) modal `FocusScope` is active. The modal-background sweep
// must not mark these inert: they manage their own focus and sit on top of the
// modal that triggered them. Host pages (Nextcloud's file picker, WordPress's
// media library) append such a layer directly to `<body>`, and fwtoolkit's own
// ephemeral layers (see `FocusScope.protect`) rely on the same escape hatch.
const MODAL_LAYER_SELECTOR = '[role="dialog"], [aria-modal="true"]'

const isVisible = (element: HTMLElement): boolean => {
    if (element.closest("[hidden], [inert]")) {
        return false
    }
    const style = window.getComputedStyle(element)
    return style.display !== "none" && style.visibility !== "hidden"
}

export const getFocusableElements = (container: HTMLElement): HTMLElement[] =>
    Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
    ).filter(
        element =>
            element.tabIndex >= 0 &&
            !element.matches(":disabled") &&
            isVisible(element)
    )

const focusElement = (element: HTMLElement): void => {
    element.focus({preventScroll: true})
}

// Get the index number of currently focused element. This is to set the focus close by after doing some dom changes.
export const getFocusIndex = (): number => {
    return getFocusableElements(document.body).findIndex(
        el => el === document.activeElement
    )
}

export const setFocusIndex = (index: number): void => {
    const focusableElements = getFocusableElements(document.body)
    if (index >= 0 && index < focusableElements.length) {
        focusElement(focusableElements[index])
    }
}

export type FocusTarget = Element | string | null

export interface FocusScopeOptions {
    element: HTMLElement
    modal?: boolean
    initialFocus?: FocusTarget
    restoreFocus?: Element | false
    getPortals?: () => HTMLElement[]
    onStackChange?: () => void
}

interface BackgroundState {
    inert: boolean
    ariaHidden: string | null
}

const resolveTarget = (
    target: FocusTarget,
    container: HTMLElement
): HTMLElement | null => {
    const element =
        typeof target === "string"
            ? container.querySelector<HTMLElement>(target)
            : target
    if (
        !element ||
        !(element instanceof HTMLElement) ||
        !element.isConnected ||
        element.matches(":disabled") ||
        !isVisible(element)
    ) {
        return null
    }
    return element
}

export class FocusScope {
    readonly element: HTMLElement
    readonly modal: boolean

    private static scopes: FocusScope[] = []
    private static background = new Map<HTMLElement, BackgroundState>()
    private static observer: MutationObserver | null = null
    private static extraProtected = new Set<HTMLElement>()

    /**
     * Keep `element` out of the modal-background sweep for as long as any modal
     * scope is active. Used by ephemeral layers that are not part of any
     * `FocusScope` stack (e.g. `ContentMenu`) but must stay interactive above an
     * open modal. Call {@link unprotect} when the element goes away.
     */
    static protect(element: HTMLElement): void {
        FocusScope.extraProtected.add(element)
        if (FocusScope.scopes.some(scope => scope.modal)) {
            FocusScope.updateModalBackground()
        }
    }

    static unprotect(element: HTMLElement): void {
        if (
            FocusScope.extraProtected.delete(element) &&
            FocusScope.scopes.some(scope => scope.modal)
        ) {
            FocusScope.updateModalBackground()
        }
    }

    private readonly initialFocus: FocusTarget
    private readonly restoreFocus: Element | false | undefined
    private readonly getPortals: (() => HTMLElement[]) | undefined
    private readonly onStackChange: (() => void) | undefined
    private originalTabIndex: string | null = null
    private restoreTabIndex = false
    private previousActiveElement: Element | null = null
    private lastFocusedElement: HTMLElement | null = null
    private active = false

    constructor(options: FocusScopeOptions) {
        this.element = options.element
        this.modal = options.modal ?? false
        this.initialFocus = options.initialFocus ?? null
        this.restoreFocus = options.restoreFocus
        this.getPortals = options.getPortals
        this.onStackChange = options.onStackChange
    }

    get isTop(): boolean {
        return FocusScope.scopes[FocusScope.scopes.length - 1] === this
    }

    activate(initialFocus?: FocusTarget): void {
        if (this.active) {
            return
        }
        this.active = true
        this.previousActiveElement =
            this.restoreFocus === false
                ? null
                : (this.restoreFocus ?? document.activeElement)
        FocusScope.scopes.push(this)
        FocusScope.startListening()
        FocusScope.updateModalBackground()
        FocusScope.notifyStackChange()

        const target =
            resolveTarget(
                initialFocus === undefined ? this.initialFocus : initialFocus,
                this.element
            ) ?? this.focusInitialElement()
        if (target) {
            focusElement(target)
            this.lastFocusedElement = target
        }
    }

    deactivate(): void {
        if (!this.active) {
            return
        }
        const wasTop = this.isTop
        this.active = false
        FocusScope.scopes = FocusScope.scopes.filter(scope => scope !== this)
        this.restoreRootTabIndex()

        if (wasTop) {
            FocusScope.restoreBackground()
            this.restorePreviousFocus()
            FocusScope.updateModalBackground()
        } else {
            FocusScope.updateModalBackground()
        }
        if (FocusScope.scopes.length === 0) {
            FocusScope.stopListening()
        }
        FocusScope.notifyStackChange()
        this.lastFocusedElement = null
    }

    destroy(): void {
        this.deactivate()
    }

    getFocusableElements(): HTMLElement[] {
        return getFocusableElements(this.element)
    }

    private focusInitialElement(): HTMLElement | null {
        const first = this.getFocusableElements()[0]
        if (first) {
            return first
        }
        if (!this.restoreTabIndex) {
            this.originalTabIndex = this.element.getAttribute("tabindex")
            this.restoreTabIndex = true
        }
        this.element.tabIndex = -1
        return this.element
    }

    private restoreRootTabIndex(): void {
        if (!this.restoreTabIndex) {
            return
        }
        if (this.originalTabIndex === null) {
            this.element.removeAttribute("tabindex")
        } else {
            this.element.setAttribute("tabindex", this.originalTabIndex)
        }
        this.restoreTabIndex = false
        this.originalTabIndex = null
    }

    private restorePreviousFocus(): void {
        const previous = this.previousActiveElement
        this.previousActiveElement = null
        if (
            previous instanceof HTMLElement &&
            previous.isConnected &&
            !previous.matches(":disabled") &&
            isVisible(previous)
        ) {
            focusElement(previous)
        }
    }

    private static startListening(): void {
        if (FocusScope.scopes.length === 1) {
            document.addEventListener("focusin", FocusScope.onFocusIn, true)
            document.addEventListener("keydown", FocusScope.onKeydown)
        }
        if (!FocusScope.observer) {
            FocusScope.observer = new MutationObserver(() => {
                if (FocusScope.scopes.some(scope => scope.modal)) {
                    FocusScope.updateModalBackground()
                }
            })
            FocusScope.observer.observe(document.body, {
                childList: true,
                subtree: true
            })
        }
    }

    private static stopListening(): void {
        document.removeEventListener("focusin", FocusScope.onFocusIn, true)
        document.removeEventListener("keydown", FocusScope.onKeydown)
        FocusScope.observer?.disconnect()
        FocusScope.observer = null
        FocusScope.background.clear()
    }

    private static onFocusIn(event: FocusEvent): void {
        const scope = FocusScope.scopes[FocusScope.scopes.length - 1]
        if (!scope?.modal || !(event.target instanceof Node)) {
            return
        }
        if (scope.element.contains(event.target)) {
            if (event.target instanceof HTMLElement) {
                scope.lastFocusedElement = event.target
            }
            return
        }
        // Focus moved into a host page's own modal (e.g. the Nextcloud file
        // picker): it owns its focus, so do not trap it back into our scope.
        if (FocusScope.isForeignModalLayer(event.target as Element)) {
            return
        }
        const fallback =
            (scope.lastFocusedElement &&
            scope.element.contains(scope.lastFocusedElement) &&
            isVisible(scope.lastFocusedElement)
                ? scope.lastFocusedElement
                : null) ??
            scope.getFocusableElements()[0] ??
            scope.element
        if (fallback !== event.target) {
            event.preventDefault()
            focusElement(fallback)
        }
    }

    private static onKeydown(event: KeyboardEvent): void {
        const scope = FocusScope.scopes[FocusScope.scopes.length - 1]
        if (
            !scope?.modal ||
            event.key !== "Tab" ||
            event.defaultPrevented ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
        ) {
            return
        }
        // Tab is being pressed inside a host page's own modal — let that modal
        // handle its own focus order rather than trapping it into our scope.
        if (FocusScope.isForeignModalLayer(document.activeElement)) {
            return
        }
        const elements = scope.getFocusableElements()
        if (elements.length === 0) {
            event.preventDefault()
            focusElement(scope.element)
            return
        }
        const currentIndex = elements.indexOf(
            document.activeElement as HTMLElement
        )
        if (event.shiftKey) {
            if (currentIndex <= 0) {
                event.preventDefault()
                focusElement(elements[elements.length - 1])
            }
        } else if (
            currentIndex === -1 ||
            currentIndex === elements.length - 1
        ) {
            event.preventDefault()
            focusElement(elements[0])
        }
    }

    private static notifyStackChange(): void {
        FocusScope.scopes.forEach(scope => scope.onStackChange?.())
    }

    private static isScopeElement(element: HTMLElement): boolean {
        return FocusScope.scopes.some(scope => scope.element === element)
    }

    /**
     * True when `element` sits inside a modal layer that is not part of our
     * `FocusScope` stack (a host page's own modal). Such layers manage their
     * own focus, so the trap must not pull focus back into our scope.
     */
    private static isForeignModalLayer(element: Element | null): boolean {
        if (!(element instanceof Element)) {
            return false
        }
        const modal = element.closest(MODAL_LAYER_SELECTOR)
        if (!modal) {
            return false
        }
        return !FocusScope.scopes.some(
            scope => scope.element === modal || scope.element.contains(modal)
        )
    }

    private static updateModalBackground(): void {
        FocusScope.pruneDisconnectedScopes()
        FocusScope.restoreBackground()
        let modalIndex = -1
        for (let index = FocusScope.scopes.length - 1; index >= 0; index--) {
            if (FocusScope.scopes[index].modal) {
                modalIndex = index
                break
            }
        }
        if (modalIndex === -1) {
            return
        }
        const protectedElements = new Set<HTMLElement>()
        FocusScope.scopes.slice(modalIndex).forEach(scope => {
            protectedElements.add(scope.element)
        })
        FocusScope.scopes.forEach(scope => {
            scope
                .getPortals?.()
                .forEach(portal => protectedElements.add(portal))
        })
        FocusScope.extraProtected.forEach(element =>
            protectedElements.add(element)
        )

        const hideOutside = (parent: HTMLElement): void => {
            Array.from(parent.children).forEach(child => {
                if (!(child instanceof HTMLElement)) {
                    return
                }
                const isProtected = Array.from(protectedElements).some(
                    element => element === child || child.contains(element)
                )
                if (isProtected) {
                    // Never sweep inside a protected scope root: its subtree
                    // is the modal itself and must stay fully interactive.
                    // (Portal triggers such as `.fw-wtooltip` live inside the
                    // modal; recursing here would inert everything around
                    // them.)
                    const isProtectedRoot = protectedElements.has(child)
                    const containsProtectedDescendant =
                        !isProtectedRoot &&
                        Array.from(protectedElements).some(
                            element =>
                                element !== child && child.contains(element)
                        )
                    if (containsProtectedDescendant) {
                        hideOutside(child)
                    }
                    return
                }
                // A modal layer owned by the host page — appended to `<body>`
                // on top of our modal and not part of any `FocusScope` stack —
                // manages its own focus and must stay interactive (e.g. the
                // Nextcloud file picker, which nests its `role="dialog"` inside
                // a plain wrapper element). Leave it and its subtree alone.
                if (
                    !FocusScope.isScopeElement(child) &&
                    (child.matches(MODAL_LAYER_SELECTOR) ||
                        child.querySelector(MODAL_LAYER_SELECTOR))
                ) {
                    return
                }
                if (!FocusScope.background.has(child)) {
                    FocusScope.background.set(child, {
                        inert: child.hasAttribute("inert"),
                        ariaHidden: child.getAttribute("aria-hidden")
                    })
                }
                child.setAttribute("inert", "")
                child.setAttribute("aria-hidden", "true")
            })
        }
        hideOutside(document.body)
    }

    /**
     * Deactivate scopes whose element is no longer connected to the document.
     *
     * Host pages can clear `document.body` (e.g. an SPA re-rendering the page
     * into a reused body) while a modal is still open; the modal element is
     * then dropped from the DOM without anyone calling `deactivate()`. A
     * disconnected scope can neither hold nor trap focus — leaving it on the
     * stack would keep the modal-background sweep inerting the newly rendered
     * page forever.
     *
     * Deactivating a scope can synchronously create a new scope (a
     * `NavigationDrawer` whose modal state changed replaces its own scope in
     * an `onStackChange` handler), so re-scan until no disconnected scope
     * remains. The guard bounds the loop against a misbehaving handler that
     * would keep creating scopes.
     */
    private static pruneDisconnectedScopes(): void {
        let guard = FocusScope.scopes.length + 10
        while (guard-- > 0) {
            const disconnected = FocusScope.scopes.find(
                scope => !scope.element.isConnected
            )
            if (!disconnected) {
                return
            }
            disconnected.deactivate()
        }
    }

    private static restoreBackground(): void {
        FocusScope.background.forEach((state, element) => {
            if (state.inert) {
                element.setAttribute("inert", "")
            } else {
                element.removeAttribute("inert")
            }
            if (state.ariaHidden === null) {
                element.removeAttribute("aria-hidden")
            } else {
                element.setAttribute("aria-hidden", state.ariaHidden)
            }
        })
        FocusScope.background.clear()
    }
}
