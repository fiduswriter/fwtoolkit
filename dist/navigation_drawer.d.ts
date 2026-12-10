export type NavigationDrawerModalBehavior = boolean | "auto";
export interface NavigationDrawerState {
    open: boolean;
    modal: boolean;
}
export interface NavigationDrawerOptions {
    /** Mount point. Use document.body (the default) for full-page modality. */
    container?: HTMLElement;
    id?: string;
    header?: string;
    content?: HTMLElement | DocumentFragment;
    footer?: HTMLElement | DocumentFragment;
    label?: string;
    side?: "left" | "right";
    /** Auto is non-modal on wide viewports and modal on narrow ones. */
    modal?: NavigationDrawerModalBehavior;
    breakpoint?: number;
    closeOnEscape?: boolean;
    closeOnBackdrop?: boolean;
    initialOpen?: boolean;
    initialFocus?: Element | string | null;
    restoreFocus?: Element | false;
    /**
     * Render the panel over the whole viewport instead of sliding in from the
     * side. Used by the mobile editor menu.
     */
    fullScreen?: boolean;
    /**
     * The layout of the panel.
     *
     * "bottom" renders a bottom sheet (rounded top corners, anchored to the
     * bottom of the viewport).
     */
    layout?: "side" | "bottom";
    onOpenChange?: (state: NavigationDrawerState) => void;
}
/** A responsive side/overlay panel built on the shared FocusScope stack. */
export declare class NavigationDrawer {
    readonly element: HTMLElement;
    readonly panelElement: HTMLElement;
    readonly contentElement: HTMLElement;
    readonly footerElement: HTMLElement;
    readonly closeButton: HTMLButtonElement;
    readonly backButton: HTMLButtonElement;
    private readonly id;
    private readonly container;
    private readonly header;
    private readonly label;
    private readonly side;
    private readonly closeOnEscape;
    private readonly closeOnBackdrop;
    private readonly initialFocus;
    private readonly restoreFocus;
    private readonly onOpenChange;
    private readonly mediaQuery;
    private readonly fullScreen;
    private readonly layout;
    private modalBehavior;
    private breakpoint;
    private blocking;
    private isOpenValue;
    private destroyed;
    private focusScope;
    private syncingScope;
    constructor(options?: NavigationDrawerOptions);
    open(): void;
    close(): void;
    setOpen(open: boolean): void;
    isOpen(): boolean;
    isModal(): boolean;
    setModalBehavior(modal: NavigationDrawerModalBehavior): void;
    destroy(): void;
    private closeInternal;
    private createFocusScope;
    private resolveBlocking;
    private updateModalState;
    private replaceFocusScope;
    private syncFocusScope;
    private notifyOpenChange;
    private readonly onViewportChange;
    private readonly onCloseButton;
    private readonly onBackdropClick;
    private readonly onKeydown;
}
//# sourceMappingURL=navigation_drawer.d.ts.map