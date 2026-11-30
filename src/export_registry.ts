import {OverviewMenuDropdownOption} from "./overview_menu.js"

export interface ExportFormat<TContext = unknown> {
    id: string
    label: string
    description?: string
    hidden?: boolean | ((context: TContext) => boolean)
    disabled?: boolean | ((context: TContext) => boolean)
    action: (context: TContext) => void | Promise<void>
}

export interface ExportMenuEntry extends OverviewMenuDropdownOption {
    description?: string
}

/** A host-owned ordered registry. Format eligibility and conversion stay outside. */
export class ExportFormatRegistry<TContext = unknown> {
    private readonly formats = new Map<string, ExportFormat<TContext>>()

    constructor(formats: readonly ExportFormat<TContext>[] = []) {
        formats.forEach(format => this.register(format))
    }

    register(format: ExportFormat<TContext>): void {
        if (!format.id) {
            throw new Error("Export format id is required")
        }
        this.formats.set(format.id, {...format})
    }

    unregister(id: string): boolean {
        return this.formats.delete(id)
    }

    get(id: string): ExportFormat<TContext> | undefined {
        const format = this.formats.get(id)
        return format ? {...format} : undefined
    }

    list(): ExportFormat<TContext>[] {
        return Array.from(this.formats.values(), format => ({...format}))
    }

    clear(): void {
        this.formats.clear()
    }
}

/** Builds menu entries from registry metadata and host-provided predicates. */
export class ExportMenuBuilder<TContext = unknown> {
    private readonly registry: ExportFormatRegistry<TContext>

    constructor(registry: ExportFormatRegistry<TContext>) {
        this.registry = registry
    }

    build(context: TContext): ExportMenuEntry[] {
        return this.registry
            .list()
            .filter(format => !this.isHidden(format, context))
            .map(format => ({
                id: format.id,
                title: format.label,
                description: format.description,
                disabled: this.isDisabled(format, context),
                action: () => {
                    if (!this.isDisabled(format, context)) {
                        void format.action(context)
                    }
                }
            }))
    }

    private isHidden(
        format: ExportFormat<TContext>,
        context: TContext
    ): boolean {
        return typeof format.hidden === "function"
            ? format.hidden(context)
            : !!format.hidden
    }

    private isDisabled(
        format: ExportFormat<TContext>,
        context: TContext
    ): boolean {
        return typeof format.disabled === "function"
            ? format.disabled(context)
            : !!format.disabled
    }
}
