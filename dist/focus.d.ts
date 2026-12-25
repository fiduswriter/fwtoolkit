export declare const getFocusableElements: (container: HTMLElement) => HTMLElement[];
export declare const getFocusIndex: () => number;
export declare const setFocusIndex: (index: number) => void;
export type FocusTarget = Element | string | null;
export interface FocusScopeOptions {
    element: HTMLElement;
    modal?: boolean;
    initialFocus?: FocusTarget;
    restoreFocus?: Element | false;
    getPortals?: () => HTMLElement[];
    onStackChange?: () => void;
}
export declare class FocusScope {
    readonly element: HTMLElement;
    readonly modal: boolean;
    private static scopes;
    private static background;
    private static observer;
    private static extraProtected;
    /**
     * Keep `element` out of the modal-background sweep for as long as any modal
     * scope is active. Used by ephemeral layers that are not part of any
     * `FocusScope` stack (e.g. `ContentMenu`) but must stay interactive above an
     * open modal. Call {@link unprotect} when the element goes away.
     */
    static protect(element: HTMLElement): void;
    static unprotect(element: HTMLElement): void;
    private readonly initialFocus;
    private readonly restoreFocus;
    private readonly getPortals;
    private readonly onStackChange;
    private originalTabIndex;
    private restoreTabIndex;
    private previousActiveElement;
    private lastFocusedElement;
    private active;
    constructor(options: FocusScopeOptions);
    get isTop(): boolean;
    activate(initialFocus?: FocusTarget): void;
    deactivate(): void;
    destroy(): void;
    getFocusableElements(): HTMLElement[];
    private focusInitialElement;
    private restoreRootTabIndex;
    private restorePreviousFocus;
    private static startListening;
    private static stopListening;
    private static onFocusIn;
    private static onKeydown;
    private static notifyStackChange;
    private static isScopeElement;
    /**
     * True when `element` sits inside a modal layer that is not part of our
     * `FocusScope` stack (a host page's own modal). Such layers manage their
     * own focus, so the trap must not pull focus back into our scope.
     */
    private static isForeignModalLayer;
    private static updateModalBackground;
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
    private static pruneDisconnectedScopes;
    private static restoreBackground;
}
//# sourceMappingURL=focus.d.ts.map