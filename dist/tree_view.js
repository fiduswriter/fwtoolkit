import { escapeText } from "./basic.js";
import { ensureCSS } from "./network.js";
import { gettext, interpolate, staticUrl } from "./settings.js";
let nextTreeViewId = 0;
const buildNodes = (items, parent, seen) => {
    if (!Array.isArray(items)) {
        throw new TypeError("TreeView items must be an array");
    }
    return items.map(item => {
        if (!item ||
            typeof item.id !== "string" ||
            item.id.length === 0 ||
            typeof item.label !== "string") {
            throw new TypeError("TreeView items need a non-empty id and a label");
        }
        if (seen.has(item.id)) {
            throw new TypeError(`Duplicate TreeView item id: ${item.id}`);
        }
        seen.add(item.id);
        const node = {
            item,
            children: [],
            parent,
            hasChildren: item.hasChildren === true || (item.children?.length ?? 0) > 0,
            loaded: item.children !== undefined
        };
        node.children = buildNodes(item.children ?? [], node, seen);
        return node;
    });
};
const isAbortError = (error) => typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError";
/** A data-driven, accessible tree with optional lazy child loading. */
export class TreeView {
    constructor(options) {
        this.roots = [];
        this.nodes = new Map();
        this.selected = [];
        this.expanded = new Set();
        this.loading = new Set();
        this.loadErrors = new Set();
        this.requests = new Map();
        this.focusId = null;
        this.announcement = "";
        this.destroyed = false;
        this.onFocusIn = (event) => {
            if (!(event.target instanceof Element)) {
                return;
            }
            const item = event.target.closest("[data-tree-item-id]");
            if (!item || !this.dom.contains(item)) {
                return;
            }
            this.focusId = item.dataset.treeItemId ?? null;
            this.dom
                .querySelectorAll("[data-tree-item-id]")
                .forEach(element => {
                element.tabIndex = element === item ? 0 : -1;
            });
        };
        this.onClick = (event) => {
            if (!(event.target instanceof Element)) {
                return;
            }
            const toggle = event.target.closest("[data-tree-toggle]");
            if (toggle && this.dom.contains(toggle)) {
                event.preventDefault();
                const id = toggle.dataset.treeToggle ?? "";
                if (this.expanded.has(id)) {
                    this.collapse(id);
                }
                else {
                    this.expand(id);
                }
                return;
            }
            const item = event.target.closest("[data-tree-item-id]");
            if (!item || !this.dom.contains(item)) {
                return;
            }
            const id = item.dataset.treeItemId ?? "";
            this.focusItem(id);
            this.selectByUser(id);
        };
        this.onKeydown = (event) => {
            if (event.defaultPrevented ||
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                !(event.target instanceof Element)) {
                return;
            }
            const element = event.target.closest("[data-tree-item-id]");
            if (!element || !this.dom.contains(element)) {
                return;
            }
            const id = element.dataset.treeItemId ?? "";
            const node = this.nodes.get(id);
            if (!node) {
                return;
            }
            const visible = this.visibleNodes();
            const index = visible.indexOf(node);
            switch (event.key) {
                case "ArrowDown":
                    if (visible[index + 1]) {
                        event.preventDefault();
                        this.focusItem(visible[index + 1].item.id);
                    }
                    break;
                case "ArrowUp":
                    if (visible[index - 1]) {
                        event.preventDefault();
                        this.focusItem(visible[index - 1].item.id);
                    }
                    break;
                case "Home":
                    event.preventDefault();
                    if (visible[0]) {
                        this.focusItem(visible[0].item.id);
                    }
                    break;
                case "End":
                    event.preventDefault();
                    if (visible[visible.length - 1]) {
                        this.focusItem(visible[visible.length - 1].item.id);
                    }
                    break;
                case "ArrowRight":
                    if (!node.item.disabled && this.canExpand(node)) {
                        if (!this.expanded.has(id)) {
                            event.preventDefault();
                            this.expand(id);
                        }
                        else if (node.children[0]) {
                            event.preventDefault();
                            this.focusItem(node.children[0].item.id);
                        }
                    }
                    break;
                case "ArrowLeft":
                    event.preventDefault();
                    if (!node.item.disabled && this.expanded.has(id)) {
                        this.collapse(id);
                    }
                    else if (node.parent) {
                        this.focusItem(node.parent.item.id);
                    }
                    break;
                case "Enter":
                case " ":
                case "Spacebar":
                    event.preventDefault();
                    this.selectByUser(id);
                    break;
                default:
                    break;
            }
        };
        ensureCSS(staticUrl("css/fwtoolkit/tree_view.css"));
        this.dom = options.dom;
        const originalId = this.dom.id;
        this.ownsDomId = !originalId;
        this.id = options.id || originalId || `fw-tree-view-${++nextTreeViewId}`;
        this.dom.id = this.id;
        this.selectionMode = options.selectionMode ?? "single";
        this.loader = options.loadChildren;
        this.onSelect = options.onSelect;
        this.label = options.label ?? gettext("Tree");
        this.replaceItems(options.items ?? []);
        this.expanded = new Set(options.expanded ?? []);
        this.collectInitialExpansion(this.roots);
        this.pruneExpanded();
        this.selected = this.normalizeSelection(options.selected ?? []);
        this.focusId =
            options.initialFocus && this.nodes.has(options.initialFocus)
                ? options.initialFocus
                : (this.selected[0] ?? this.visibleNodes()[0]?.item.id ?? null);
        this.render();
        this.restartExpandedLoads();
        this.dom.addEventListener("click", this.onClick);
        this.dom.addEventListener("keydown", this.onKeydown);
        this.dom.addEventListener("focusin", this.onFocusIn);
    }
    getSelected() {
        return this.selected.slice();
    }
    setSelected(selection) {
        if (this.destroyed) {
            return;
        }
        this.selected = this.normalizeSelection(selection);
        this.updateSelectionAttributes();
    }
    setItems(items) {
        if (this.destroyed) {
            return;
        }
        this.replaceItems(items);
        this.announce("");
        this.render();
        this.restartExpandedLoads();
    }
    expand(id) {
        const node = this.nodes.get(id);
        if (this.destroyed ||
            !node ||
            node.item.disabled ||
            !this.canExpand(node) ||
            this.expanded.has(id)) {
            return false;
        }
        this.expanded.add(id);
        this.loadErrors.delete(id);
        this.render();
        this.loadNodeIfNeeded(node);
        return true;
    }
    collapse(id) {
        const node = this.nodes.get(id);
        if (this.destroyed || !node || !this.expanded.has(id)) {
            return false;
        }
        this.cancelRequest(id);
        this.expanded.delete(id);
        this.loading.delete(id);
        this.announce("");
        this.render();
        return true;
    }
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.cancelAllRequests();
        this.dom.removeEventListener("click", this.onClick);
        this.dom.removeEventListener("keydown", this.onKeydown);
        this.dom.removeEventListener("focusin", this.onFocusIn);
        this.dom.replaceChildren();
        this.dom.classList.remove("fw-tree-view");
        this.dom.removeAttribute("role");
        this.dom.removeAttribute("aria-label");
        this.dom.removeAttribute("aria-multiselectable");
        if (this.ownsDomId) {
            this.dom.removeAttribute("id");
        }
        this.roots = [];
        this.nodes.clear();
        this.selected = [];
        this.expanded.clear();
        this.focusId = null;
    }
    replaceItems(items) {
        const previousIds = new Set(this.nodes.keys());
        this.cancelAllRequests();
        this.roots = buildNodes(items, null, new Set());
        this.reindex();
        this.collectInitialExpansion(this.roots, previousIds);
        this.pruneExpanded();
        this.selected = this.normalizeSelection(this.selected);
        this.focusId =
            this.focusId && this.nodes.has(this.focusId)
                ? this.focusId
                : (this.visibleNodes()[0]?.item.id ?? null);
    }
    reindex() {
        this.nodes = new Map();
        const visit = (nodes) => {
            nodes.forEach(node => {
                this.nodes.set(node.item.id, node);
                visit(node.children);
            });
        };
        visit(this.roots);
    }
    collectInitialExpansion(nodes, knownIds = new Set()) {
        nodes.forEach(node => {
            if (!knownIds.has(node.item.id) &&
                !node.item.disabled &&
                node.item.expanded &&
                this.canExpand(node)) {
                this.expanded.add(node.item.id);
            }
            this.collectInitialExpansion(node.children, knownIds);
        });
    }
    pruneExpanded() {
        this.expanded = new Set(Array.from(this.expanded).filter(id => {
            const node = this.nodes.get(id);
            return !!node && !node.item.disabled && this.canExpand(node);
        }));
    }
    normalizeSelection(selection) {
        if (this.selectionMode === "none" || selection === null) {
            return [];
        }
        const values = typeof selection === "string" ? [selection] : selection;
        const unique = Array.from(new Set(values)).filter(id => this.nodes.has(id));
        return this.selectionMode === "single" ? unique.slice(0, 1) : unique;
    }
    canExpand(node) {
        return node.hasChildren || node.children.length > 0;
    }
    visibleNodes() {
        const visible = [];
        const visit = (nodes) => {
            nodes.forEach(node => {
                visible.push(node);
                if (this.expanded.has(node.item.id)) {
                    visit(node.children);
                }
            });
        };
        visit(this.roots);
        return visible;
    }
    render() {
        const focusedId = this.getFocusedItemId();
        const restoreFocus = focusedId !== null;
        let target = focusedId ? this.nodes.get(focusedId) : undefined;
        while (target && !this.isVisible(target)) {
            target = target.parent ?? undefined;
        }
        if (!target) {
            target = this.visibleNodes().find(node => node.item.id === this.focusId);
        }
        this.focusId =
            target?.item.id ?? this.visibleNodes()[0]?.item.id ?? null;
        this.dom.classList.add("fw-tree-view");
        this.dom.setAttribute("role", "tree");
        this.dom.setAttribute("aria-label", this.label);
        if (this.selectionMode === "multiple") {
            this.dom.setAttribute("aria-multiselectable", "true");
        }
        else {
            this.dom.removeAttribute("aria-multiselectable");
        }
        this.dom.innerHTML = `<ul class="fw-tree-view-list" role="none">
            ${this.renderNodes(this.roots, 1)}
        </ul>
        <div id="${escapeText(`${this.id}-status`)}" class="fw-tree-view-status" role="status" aria-live="polite" aria-atomic="true">${escapeText(this.announcement)}</div>`;
        if (restoreFocus && this.focusId) {
            this.focusItem(this.focusId);
        }
    }
    renderNodes(nodes, level) {
        return nodes
            .map((node, index) => {
            const { item } = node;
            const expandable = this.canExpand(node);
            const expanded = expandable && this.expanded.has(item.id);
            const selected = this.selected.includes(item.id);
            const loading = this.loading.has(item.id);
            const error = this.loadErrors.has(item.id);
            const itemId = escapeText(`${this.id}-item-${item.id}`);
            const groupId = escapeText(`${this.id}-group-${item.id}`);
            const toggleLabel = expanded
                ? interpolate(gettext("Collapse %s"), [item.label])
                : interpolate(gettext("Expand %s"), [item.label]);
            const state = loading
                ? `<span class="fw-tree-view-state">${escapeText(gettext("Loading…"))}</span>`
                : error
                    ? `<span class="fw-tree-view-state fw-tree-view-error">${escapeText(gettext("Could not load children."))}</span>`
                    : "";
            const classes = [
                "fw-tree-view-item",
                selected ? "fw-selected" : "",
                item.disabled ? "fw-disabled" : "",
                loading ? "fw-loading" : "",
                error ? "fw-load-error" : ""
            ]
                .filter(Boolean)
                .join(" ");
            const group = node.children.length > 0
                ? `<ul class="fw-tree-view-group" id="${groupId}" role="group" aria-labelledby="${itemId}"${expanded ? "" : " hidden"}>
                            ${this.renderNodes(node.children, level + 1)}
                        </ul>`
                : "";
            return `<li id="${itemId}" class="${classes}" data-tree-item-id="${escapeText(item.id)}" role="treeitem"
                    aria-level="${level}" aria-setsize="${nodes.length}" aria-posinset="${index + 1}"
                    tabindex="${item.id === this.focusId ? "0" : "-1"}"
                    ${this.selectionMode === "none" ? "" : `aria-selected="${selected}"`}
                    ${item.disabled ? 'aria-disabled="true"' : ""}
                    ${expandable ? `aria-expanded="${expanded}"` : ""}
                    ${loading ? 'aria-busy="true"' : ""}>
                    <div class="fw-tree-view-item-content">
                        ${expandable
                ? `<button type="button" class="fw-tree-view-toggle" data-tree-toggle="${escapeText(item.id)}" tabindex="-1" aria-label="${escapeText(toggleLabel)}" title="${escapeText(toggleLabel)}"${item.disabled || loading ? " disabled" : ""}><span aria-hidden="true"></span></button>`
                : '<span class="fw-tree-view-toggle-spacer" aria-hidden="true"></span>'}
                        <span class="fw-tree-view-label">${escapeText(item.label)}</span>
                        ${state}
                    </div>
                    ${group}
                </li>`;
        })
            .join("");
    }
    updateSelectionAttributes() {
        this.dom
            .querySelectorAll("[data-tree-item-id]")
            .forEach(element => {
            const selected = this.selected.includes(element.dataset.treeItemId ?? "");
            element.classList.toggle("fw-selected", selected);
            if (this.selectionMode !== "none") {
                element.setAttribute("aria-selected", String(selected));
            }
        });
    }
    selectByUser(id) {
        const node = this.nodes.get(id);
        if (this.selectionMode === "none" ||
            !node ||
            node.item.disabled ||
            this.loading.has(id) ||
            this.loadErrors.has(id)) {
            return;
        }
        const previous = this.selected;
        if (this.selectionMode === "multiple") {
            this.selected = previous.includes(id)
                ? previous.filter(selectedId => selectedId !== id)
                : [...previous, id];
        }
        else {
            this.selected = [id];
        }
        if (this.selected.join("\u0000") === previous.join("\u0000")) {
            return;
        }
        this.updateSelectionAttributes();
        this.onSelect?.(this.getSelected());
    }
    loadNodeIfNeeded(node) {
        if (!this.loader ||
            !this.canExpand(node) ||
            node.loaded ||
            node.children.length > 0 ||
            this.loading.has(node.item.id) ||
            this.requests.has(node.item.id)) {
            return;
        }
        const request = { controller: new AbortController() };
        this.requests.set(node.item.id, request);
        this.loading.add(node.item.id);
        this.render();
        this.announce(gettext("Loading children…"));
        let result;
        try {
            result = this.loader(node.item, request.controller.signal);
        }
        catch (error) {
            this.finishLoadError(node.item.id, request, error);
            return;
        }
        void Promise.resolve(result).then(children => this.finishLoad(node.item.id, request, children), error => this.finishLoadError(node.item.id, request, error));
    }
    finishLoad(id, request, items) {
        if (!this.isCurrentRequest(id, request)) {
            return;
        }
        const node = this.nodes.get(id);
        if (!node) {
            this.requests.delete(id);
            this.loading.delete(id);
            return;
        }
        let children;
        try {
            children = buildNodes(items, node, new Set(this.nodes.keys()));
        }
        catch (error) {
            this.finishLoadError(id, request, error);
            return;
        }
        this.requests.delete(id);
        this.loading.delete(id);
        this.loadErrors.delete(id);
        node.children = children;
        node.loaded = true;
        this.reindex();
        this.collectInitialExpansion(children);
        this.pruneExpanded();
        this.render();
        this.restartExpandedLoads();
        this.announce(gettext("Children loaded."));
    }
    finishLoadError(id, request, error) {
        if (!this.isCurrentRequest(id, request)) {
            return;
        }
        this.requests.delete(id);
        this.loading.delete(id);
        if (isAbortError(error)) {
            this.render();
            return;
        }
        this.loadErrors.add(id);
        this.render();
        this.announce(gettext("Could not load children."));
    }
    isCurrentRequest(id, request) {
        return (!this.destroyed &&
            !request.controller.signal.aborted &&
            this.requests.get(id) === request);
    }
    restartExpandedLoads() {
        this.visibleNodes().forEach(node => {
            if (this.expanded.has(node.item.id)) {
                this.loadNodeIfNeeded(node);
            }
        });
    }
    cancelRequest(id) {
        const request = this.requests.get(id);
        if (request) {
            request.controller.abort();
            this.requests.delete(id);
        }
        this.loading.delete(id);
    }
    cancelAllRequests() {
        this.requests.forEach(request => request.controller.abort());
        this.requests.clear();
        this.loading.clear();
        this.loadErrors.clear();
    }
    announce(message) {
        this.announcement = message;
        const status = this.dom.querySelector(".fw-tree-view-status");
        if (status) {
            status.textContent = message;
        }
    }
    isVisible(node) {
        return this.visibleNodes().some(visible => visible === node);
    }
    getFocusedItemId() {
        const active = document.activeElement;
        if (!(active instanceof Element) || !this.dom.contains(active)) {
            return null;
        }
        return (active.closest("[data-tree-item-id]")?.dataset
            .treeItemId ?? null);
    }
    findItemElement(id) {
        return (Array.from(this.dom.querySelectorAll("[data-tree-item-id]")).find(element => element.dataset.treeItemId === id) ?? null);
    }
    focusItem(id) {
        const element = this.findItemElement(id);
        if (!element) {
            return;
        }
        this.focusId = id;
        this.dom
            .querySelectorAll("[data-tree-item-id]")
            .forEach(item => {
            item.tabIndex = item.dataset.treeItemId === id ? 0 : -1;
        });
        element.focus({ preventScroll: true });
    }
}
//# sourceMappingURL=tree_view.js.map