/** A host-owned ordered registry. Format eligibility and conversion stay outside. */
export class ExportFormatRegistry {
    constructor(formats = []) {
        this.formats = new Map();
        formats.forEach(format => this.register(format));
    }
    register(format) {
        if (!format.id) {
            throw new Error("Export format id is required");
        }
        this.formats.set(format.id, { ...format });
    }
    unregister(id) {
        return this.formats.delete(id);
    }
    get(id) {
        const format = this.formats.get(id);
        return format ? { ...format } : undefined;
    }
    list() {
        return Array.from(this.formats.values(), format => ({ ...format }));
    }
    clear() {
        this.formats.clear();
    }
}
/** Builds menu entries from registry metadata and host-provided predicates. */
export class ExportMenuBuilder {
    constructor(registry) {
        this.registry = registry;
    }
    build(context) {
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
                    void format.action(context);
                }
            }
        }));
    }
    isHidden(format, context) {
        return typeof format.hidden === "function"
            ? format.hidden(context)
            : !!format.hidden;
    }
    isDisabled(format, context) {
        return typeof format.disabled === "function"
            ? format.disabled(context)
            : !!format.disabled;
    }
}
//# sourceMappingURL=export_registry.js.map