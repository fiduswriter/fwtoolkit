import { OverviewMenuDropdownOption } from "./overview_menu.js";
export interface ExportFormat<TContext = unknown> {
    id: string;
    label: string;
    description?: string;
    hidden?: boolean | ((context: TContext) => boolean);
    disabled?: boolean | ((context: TContext) => boolean);
    action: (context: TContext) => void | Promise<void>;
}
export interface ExportMenuEntry extends OverviewMenuDropdownOption {
    description?: string;
}
/** A host-owned ordered registry. Format eligibility and conversion stay outside. */
export declare class ExportFormatRegistry<TContext = unknown> {
    private readonly formats;
    constructor(formats?: readonly ExportFormat<TContext>[]);
    register(format: ExportFormat<TContext>): void;
    unregister(id: string): boolean;
    get(id: string): ExportFormat<TContext> | undefined;
    list(): ExportFormat<TContext>[];
    clear(): void;
}
/** Builds menu entries from registry metadata and host-provided predicates. */
export declare class ExportMenuBuilder<TContext = unknown> {
    private readonly registry;
    constructor(registry: ExportFormatRegistry<TContext>);
    build(context: TContext): ExportMenuEntry[];
    private isHidden;
    private isDisabled;
}
//# sourceMappingURL=export_registry.d.ts.map