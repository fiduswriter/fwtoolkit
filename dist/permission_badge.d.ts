export type PermissionBadgeVariant = "neutral" | "info" | "success" | "warning" | "danger";
export type PermissionBadgeIcon = "user" | "users" | "eye" | "comment" | "pen" | "pen-to-square" | "crown" | "lock" | "unlock" | "key" | "check" | "circle-check" | "circle-info" | "triangle-exclamation" | "circle-xmark";
export interface PermissionBadgeValue {
    /** Required human-readable permission name; never inferred from a provider. */
    label: string;
    variant?: PermissionBadgeVariant;
    icon?: PermissionBadgeIcon;
    /** Icon-only visually; the text name and tooltip remain accessible. */
    compact?: boolean;
    tooltip?: string;
    accessibleName?: string;
    disabled?: boolean;
}
export interface PermissionBadgeOptions extends PermissionBadgeValue {
    dom: HTMLElement;
}
/** Alias for hosts that use access-right terminology. */
export type AccessRightIndicator = PermissionBadge;
/** Text-and-icon access-right indicator with an accessible compact mode. */
export declare class PermissionBadge {
    readonly dom: HTMLElement;
    readonly element: HTMLElement;
    private readonly iconElement;
    private readonly labelElement;
    private readonly tooltipElement;
    private readonly tooltipId;
    private value;
    private destroyed;
    constructor(options: PermissionBadgeOptions);
    getValue(): PermissionBadgeValue;
    setValue(value: PermissionBadgeValue): void;
    update(options: Partial<PermissionBadgeValue>): void;
    destroy(): void;
    private render;
}
//# sourceMappingURL=permission_badge.d.ts.map