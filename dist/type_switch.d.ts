export interface TypeSwitchOptions {
    dom: HTMLElement;
    label1: string;
    label2: string;
    /**
     * "text" (default): legacy two-label sliding pill with fields beside it.
     * "icon": compact icon-thumb toggle above the fields (Design 5). Shows a
     * circular dark thumb with `icon1`/`icon2` sliding on a white track and a
     * tooltip naming the current mode.
     */
    variant?: "text" | "icon";
    /** FontAwesome classes for the thumb icon in mode 1 / mode 2 (icon variant). */
    icon1?: string;
    icon2?: string;
    /** Tooltip text in mode 1 / mode 2. Defaults to `label1` / `label2`. */
    tooltip1?: string;
    tooltip2?: string;
    render1?: () => string | HTMLElement;
    render2?: () => string | HTMLElement;
    initialMode?: 1 | 2;
    disabled?: boolean;
    beforeChange?: (mode: 1 | 2) => void;
    onChange?: (mode: 1 | 2) => void;
}
/**
 * A two-state toggle that switches between two rendered views.
 *
 * With `variant: "icon"` the toggle renders as a Design 5 icon-thumb switch
 * placed above its content on its own row, with a portal tooltip so it is
 * never clipped by a scrolling dialog body.
 */
export declare class TypeSwitch {
    dom: HTMLElement;
    options: TypeSwitchOptions;
    private currentMode;
    private switcher;
    private inner;
    private thumbIcon;
    private tooltipEl;
    private readonly tooltipId;
    private readonly abort;
    constructor(options: TypeSwitchOptions);
    get mode(): 1 | 2;
    set mode(mode: 1 | 2);
    switchMode(): void;
    /**
     * The container element that holds the current mode's rendered content.
     * Host code can use this to query or further initialise sub-widgets after
     * a switch.
     */
    get innerElement(): HTMLElement;
    /** Remove document-level tooltip and listeners. */
    destroy(): void;
    private currentTooltipText;
    private currentIcon;
    private renderWrapper;
    private updateView;
    private showTooltip;
    private positionTooltip;
    private hideTooltip;
    private setContent;
}
//# sourceMappingURL=type_switch.d.ts.map