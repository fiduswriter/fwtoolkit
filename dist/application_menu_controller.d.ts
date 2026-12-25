export interface ApplicationMenuItem {
    id: string;
    title: string;
    tooltip?: string;
    icon?: string;
    disabled?: boolean;
    selected?: boolean;
    separatorBefore?: boolean;
    group?: string;
    onSelect: () => void;
}
export type ApplicationMenuItems = readonly ApplicationMenuItem[] | (() => readonly ApplicationMenuItem[]);
export interface ApplicationMenuControllerOptions {
    items?: ApplicationMenuItems;
    page?: unknown;
    onOpen?: (trigger: HTMLElement) => void;
    onClose?: (trigger: HTMLElement) => void;
}
/** A lifecycle and accessibility controller around the existing ContentMenu. */
export declare class ApplicationMenuController {
    private readonly options;
    private readonly registrations;
    private session;
    private destroyed;
    constructor(options?: ApplicationMenuControllerOptions);
    get activeTrigger(): HTMLElement | null;
    get isOpen(): boolean;
    attach(trigger: HTMLElement, items?: ApplicationMenuItems): void;
    detach(trigger: HTMLElement): void;
    setItems(trigger: HTMLElement, items: ApplicationMenuItems): void;
    open(trigger: HTMLElement): boolean;
    toggle(trigger: HTMLElement): void;
    close(restoreFocus?: boolean | HTMLElement): void;
    getItemElement(id: string): HTMLElement | undefined;
    getFocusedItemId(): string | undefined;
    focusItem(id: string): boolean;
    destroy(): void;
    private adaptItems;
    private enhanceMenu;
    private bindSession;
    private syncFocusedIndex;
    private restoreAttributes;
}
//# sourceMappingURL=application_menu_controller.d.ts.map