import { escapeText } from "./basic.js";
import { ensureCSS } from "./network.js";
import { gettext, interpolate, staticUrl } from "./settings.js";
const instances = new WeakMap();
let nextNavigatorId = 0;
function assertHost(dom) {
    if (!(dom instanceof HTMLElement)) {
        throw new TypeError("DirectoryNavigator requires a DOM host element.");
    }
}
function normalizePath(path) {
    if (!Array.isArray(path)) {
        throw new TypeError("DirectoryNavigator path must be an array.");
    }
    const ids = new Set();
    return path.map(entry => {
        if (!entry ||
            typeof entry.id !== "string" ||
            typeof entry.label !== "string" ||
            ids.has(entry.id)) {
            throw new TypeError("DirectoryNavigator path entries require unique string IDs and string labels.");
        }
        ids.add(entry.id);
        return { id: entry.id, label: entry.label };
    });
}
function normalizeEntries(entries) {
    if (!Array.isArray(entries)) {
        throw new TypeError("DirectoryNavigator entries must be an array.");
    }
    const ids = new Set();
    return entries.map(entry => {
        if (!entry ||
            typeof entry.id !== "string" ||
            entry.id.length === 0 ||
            typeof entry.label !== "string" ||
            !["folder", "file", "other"].includes(entry.kind) ||
            ids.has(entry.id)) {
            throw new TypeError("DirectoryNavigator entries require unique, non-empty string IDs, string labels, and a valid kind.");
        }
        ids.add(entry.id);
        return {
            id: entry.id,
            label: entry.label,
            kind: entry.kind,
            disabled: Boolean(entry.disabled),
            ...(entry.metadata ? { metadata: { ...entry.metadata } } : {})
        };
    });
}
function isPromiseLike(value) {
    return ((typeof value === "object" || typeof value === "function") &&
        value !== null &&
        typeof value.then === "function");
}
/**
 * A directory view whose path and contents are owned by the host. It performs
 * no provider I/O, path parsing, authentication, or credential storage.
 */
export class DirectoryNavigator {
    constructor(options) {
        this.pathElements = new Map();
        this.entryElements = new Map();
        this.pendingActions = 0;
        this.statusOverride = null;
        this.destroyed = false;
        this.handleClick = (event) => {
            if (this.destroyed) {
                return;
            }
            const target = event.target;
            if (!(target instanceof Element)) {
                return;
            }
            const button = target.closest("button[data-directory-action]");
            if (!button || !this.element.contains(button) || button.disabled) {
                return;
            }
            const action = button.dataset.directoryAction;
            if (action === "refresh" || action === "retry") {
                this.refresh();
                return;
            }
            if (this.disabled || this.isBusy() || this.loading) {
                return;
            }
            if (action === "navigate-path") {
                const index = Number(button.dataset.directoryPathIndex);
                const entry = this.path[index];
                if (entry) {
                    this.statusOverride = interpolate(gettext("Opening %s…"), [
                        entry.label || gettext("Directory")
                    ]);
                    this.runHostAction(() => this.options.onNavigate?.(this.path.slice(0, index + 1).map(item => ({ ...item }))));
                }
                return;
            }
            const index = Number(button.dataset.directoryEntryIndex);
            const entry = this.entries[index];
            if (!entry || entry.disabled) {
                return;
            }
            if (action === "navigate-entry" && entry.kind === "folder") {
                this.statusOverride = interpolate(gettext("Opening %s…"), [
                    entry.label || gettext("Folder")
                ]);
                this.runHostAction(() => this.options.onNavigate?.([
                    ...this.getPath(),
                    { id: entry.id, label: entry.label }
                ]));
            }
            else if (action === "open-entry") {
                this.statusOverride = interpolate(gettext("Opening %s…"), [
                    entry.label || gettext("Item")
                ]);
                this.runHostAction(() => this.options.onOpen?.({ ...entry }));
            }
        };
        this.handleKeydown = (event) => {
            if (this.destroyed || this.disabled || this.isBusy() || this.loading) {
                return;
            }
            const keyboard = event;
            const target = keyboard.target;
            if (!(target instanceof HTMLButtonElement)) {
                return;
            }
            const action = target.dataset.directoryAction;
            const isEntry = action === "navigate-entry" || action === "open-entry";
            const isPath = action === "navigate-path";
            if (!isEntry && !isPath) {
                return;
            }
            const controls = Array.from(isEntry ? this.entryElements.values() : this.pathElements.values()).filter((control) => control instanceof HTMLButtonElement && !control.disabled);
            const index = controls.indexOf(target);
            if (index === -1) {
                return;
            }
            let next;
            if (keyboard.key === "ArrowDown" || keyboard.key === "ArrowRight") {
                next = Math.min(controls.length - 1, index + 1);
            }
            else if (keyboard.key === "ArrowUp" || keyboard.key === "ArrowLeft") {
                next = Math.max(0, index - 1);
            }
            else if (keyboard.key === "Home") {
                next = 0;
            }
            else if (keyboard.key === "End") {
                next = controls.length - 1;
            }
            else {
                return;
            }
            keyboard.preventDefault();
            controls[next].focus();
        };
        assertHost(options.dom);
        const path = normalizePath(options.path || []);
        const entries = normalizeEntries(options.entries || []);
        instances.get(options.dom)?.destroy();
        this.options = { ...options };
        this.dom = options.dom;
        this.path = path;
        this.entries = entries;
        this.loading = Boolean(options.loading);
        this.error = typeof options.error === "string" ? options.error : null;
        this.disabled = Boolean(options.disabled);
        this.busy = Boolean(options.busy);
        ensureCSS(staticUrl("css/fwtoolkit/directory_navigator.css"));
        this.element = document.createElement("div");
        this.element.className = "fw-directory-navigator";
        this.element.id = `fw-directory-navigator-${++nextNavigatorId}`;
        this.element.tabIndex = -1;
        this.element.innerHTML = `<div class="fw-directory-header"><nav class="fw-directory-breadcrumbs" aria-label="${escapeText(gettext("Directory path"))}"><ol class="fw-directory-crumb-list"></ol></nav><button type="button" class="fw-button fw-light fw-square fw-directory-refresh" data-directory-action="refresh" aria-label="${escapeText(gettext("Refresh"))}" title="${escapeText(gettext("Refresh"))}"><i class="fa-solid fa-rotate-right" aria-hidden="true"></i></button></div><div class="fw-directory-status" role="status" aria-live="polite" aria-atomic="true"></div><div class="fw-directory-loading" hidden><span class="fw-directory-spinner" aria-hidden="true"></span><span>${escapeText(gettext("Loading directory…"))}</span></div><p class="fw-directory-empty" hidden>${escapeText(this.options.emptyMessage || gettext("This directory is empty."))}</p><div class="fw-directory-error" hidden><p class="fw-directory-error-message"></p><button type="button" class="fw-button fw-light" data-directory-action="retry">${escapeText(gettext("Retry"))}</button></div><ul class="fw-directory-list" tabindex="-1" aria-label="${escapeText(gettext("Directory entries"))}"></ul>`;
        this.dom.replaceChildren(this.element);
        this.breadcrumbElement = this.element.querySelector(".fw-directory-crumb-list");
        this.listElement = this.element.querySelector(".fw-directory-list");
        this.statusElement = this.element.querySelector(".fw-directory-status");
        this.loadingElement = this.element.querySelector(".fw-directory-loading");
        this.emptyElement = this.element.querySelector(".fw-directory-empty");
        this.errorElement = this.element.querySelector(".fw-directory-error");
        this.errorMessageElement = this.element.querySelector(".fw-directory-error-message");
        this.refreshButton = this.element.querySelector(".fw-directory-refresh");
        this.retryButton = this.element.querySelector('[data-directory-action="retry"]');
        this.element.addEventListener("click", this.handleClick);
        this.element.addEventListener("keydown", this.handleKeydown);
        this.renderBreadcrumbs();
        this.renderEntries();
        this.renderState();
        instances.set(this.dom, this);
    }
    getPath() {
        return this.destroyed ? [] : this.path.map(entry => ({ ...entry }));
    }
    /** Replace the host-owned breadcrumb path without requesting navigation. */
    setPath(path) {
        if (this.destroyed) {
            return;
        }
        const normalized = normalizePath(path);
        const focus = this.captureFocus("path");
        this.path = normalized;
        this.statusOverride = null;
        this.renderBreadcrumbs(focus);
        this.renderState();
    }
    /** Replace the current directory listing without performing provider I/O. */
    setEntries(entries) {
        if (this.destroyed) {
            return;
        }
        const normalized = normalizeEntries(entries);
        const focus = this.captureFocus("entry");
        this.entries = normalized;
        this.statusOverride = null;
        this.renderEntries(focus);
        this.renderState();
    }
    setLoading(loading) {
        if (this.destroyed) {
            return;
        }
        this.loading = Boolean(loading);
        this.renderState();
    }
    setError(error) {
        if (this.destroyed) {
            return;
        }
        this.error = typeof error === "string" ? error : null;
        this.statusOverride = null;
        this.renderState();
    }
    setDisabled(disabled) {
        if (this.destroyed) {
            return;
        }
        this.disabled = Boolean(disabled);
        this.renderState();
    }
    /** Manually mark the view busy; callback promises also manage this state. */
    setBusy(busy) {
        if (this.destroyed) {
            return;
        }
        this.busy = Boolean(busy);
        this.renderState();
    }
    /** Invoke the host refresh hook, or the error retry action. */
    refresh() {
        if (this.destroyed || this.disabled || this.loading || this.isBusy()) {
            return;
        }
        this.statusOverride = gettext("Refreshing directory…");
        this.runHostAction(() => this.options.onRefresh?.());
    }
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.element.removeEventListener("click", this.handleClick);
        this.element.removeEventListener("keydown", this.handleKeydown);
        this.element.remove();
        this.pathElements.clear();
        this.entryElements.clear();
        this.path = [];
        this.entries = [];
        this.statusElement.textContent = "";
        if (instances.get(this.dom) === this) {
            instances.delete(this.dom);
        }
    }
    isBusy() {
        return this.busy || this.pendingActions > 0;
    }
    renderBreadcrumbs(focus = this.captureFocus("path")) {
        const fragment = document.createDocumentFragment();
        this.pathElements.clear();
        if (!this.path.length) {
            const root = document.createElement("li");
            root.className = "fw-directory-root";
            root.textContent = gettext("Directory");
            fragment.appendChild(root);
        }
        this.path.forEach((entry, index) => {
            const item = document.createElement("li");
            item.className = "fw-directory-crumb";
            const current = index === this.path.length - 1;
            const control = document.createElement(current ? "span" : "button");
            control.className = "fw-directory-crumb-control";
            control.dataset.directoryPathId = entry.id;
            control.innerHTML = escapeText(entry.label || gettext("Directory"));
            if (current) {
                control.tabIndex = -1;
                control.setAttribute("aria-current", "page");
                this.pathElements.set(entry.id, control);
            }
            else {
                const button = control;
                button.type = "button";
                button.dataset.directoryAction = "navigate-path";
                button.dataset.directoryPathIndex = String(index);
                this.pathElements.set(entry.id, button);
            }
            if (index > 0) {
                const separator = document.createElement("span");
                separator.className = "fw-directory-separator";
                separator.setAttribute("aria-hidden", "true");
                separator.textContent = "/";
                item.appendChild(separator);
            }
            item.appendChild(control);
            fragment.appendChild(item);
        });
        this.breadcrumbElement.replaceChildren(fragment);
        this.restoreFocus(focus, "path");
    }
    renderEntries(focus = this.captureFocus("entry")) {
        const previous = new Map(this.entryElements);
        const fragment = document.createDocumentFragment();
        this.entryElements.clear();
        this.entries.forEach((entry, index) => {
            const item = document.createElement("li");
            item.className = "fw-directory-entry";
            const button = previous.get(entry.id) || document.createElement("button");
            button.type = "button";
            button.className = "fw-directory-entry-button";
            button.dataset.directoryAction =
                entry.kind === "folder" ? "navigate-entry" : "open-entry";
            button.dataset.directoryEntryIndex = String(index);
            button.dataset.directoryEntryId = entry.id;
            const icon = entry.kind === "folder"
                ? "fa-folder"
                : entry.kind === "file"
                    ? "fa-file"
                    : "fa-file-circle-question";
            const kind = gettext(entry.kind === "folder"
                ? "Folder"
                : entry.kind === "file"
                    ? "File"
                    : "Other");
            button.innerHTML = `<i class="fa-solid ${icon} fw-directory-entry-icon" aria-hidden="true"></i><span class="fw-directory-entry-label">${escapeText(entry.label)}</span><span class="fw-directory-entry-kind">${escapeText(kind)}</span>`;
            button.setAttribute("aria-label", entry.label
                ? interpolate(gettext("%s (%s)"), [entry.label, kind])
                : kind);
            item.appendChild(button);
            this.entryElements.set(entry.id, button);
            fragment.appendChild(item);
        });
        this.listElement.replaceChildren(fragment);
        this.restoreFocus(focus, "entry");
    }
    renderState() {
        if (this.destroyed) {
            return;
        }
        const busy = this.isBusy();
        const state = this.disabled
            ? "disabled"
            : this.loading
                ? "loading"
                : this.error !== null
                    ? "error"
                    : this.entries.length === 0
                        ? "empty"
                        : "ready";
        this.element.dataset.state = state;
        this.element.dataset.busy = String(busy);
        this.element.setAttribute("aria-busy", String(busy || this.loading));
        this.statusElement.dataset.state = state;
        this.statusElement.textContent = this.statusMessage(state, busy);
        this.errorMessageElement.textContent =
            this.error || gettext("The directory could not be loaded.");
        const navigationDisabled = this.disabled || busy || this.loading;
        this.pathElements.forEach(control => {
            if (control instanceof HTMLButtonElement) {
                control.disabled = navigationDisabled;
            }
        });
        this.entries.forEach((entry, index) => {
            const button = this.entryElements.get(entry.id);
            if (button) {
                button.disabled =
                    navigationDisabled ||
                        Boolean(entry.disabled) ||
                        this.error !== null;
                button.dataset.directoryEntryIndex = String(index);
            }
        });
        this.refreshButton.disabled = this.disabled || busy || this.loading;
        this.retryButton.disabled = this.disabled || busy;
        this.loadingElement.hidden = !this.loading || this.disabled;
        this.emptyElement.hidden =
            this.loading ||
                this.error !== null ||
                this.entries.length !== 0 ||
                this.disabled;
        this.errorElement.hidden =
            this.loading || this.error === null || this.disabled;
        this.listElement.hidden =
            this.loading ||
                this.error !== null ||
                this.entries.length === 0 ||
                this.disabled;
        const active = document.activeElement;
        if (active instanceof HTMLElement &&
            this.element.contains(active) &&
            active.closest("[hidden]")) {
            this.element.focus({ preventScroll: true });
        }
    }
    statusMessage(state, busy) {
        if (state === "disabled") {
            return gettext("Directory navigation is disabled.");
        }
        if (state === "loading") {
            return gettext("Loading directory…");
        }
        if (state === "error") {
            return this.error || gettext("The directory could not be loaded.");
        }
        if (busy) {
            return gettext("Please wait…");
        }
        if (this.statusOverride) {
            return this.statusOverride;
        }
        if (state === "empty") {
            return (this.options.emptyMessage || gettext("This directory is empty."));
        }
        return interpolate(gettext("%s entries."), [
            String(this.entries.length)
        ]);
    }
    runHostAction(action) {
        if (this.destroyed) {
            return;
        }
        let result;
        try {
            result = action();
        }
        catch {
            this.actionFailed();
            return;
        }
        if (!isPromiseLike(result)) {
            this.statusOverride = null;
            this.renderState();
            return;
        }
        this.pendingActions++;
        this.renderState();
        Promise.resolve(result).then(() => {
            if (this.destroyed) {
                return;
            }
            this.pendingActions--;
            this.statusOverride = null;
            this.renderState();
        }, () => {
            if (this.destroyed) {
                return;
            }
            this.pendingActions--;
            this.actionFailed();
        });
    }
    actionFailed() {
        this.statusOverride = null;
        this.setError(gettext("The directory request failed. Please try again."));
    }
    captureFocus(type) {
        const active = document.activeElement;
        if (!(active instanceof HTMLElement) ||
            !this.element.contains(active)) {
            return null;
        }
        if (type === "entry") {
            const id = active.closest(".fw-directory-entry-button")?.dataset.directoryEntryId;
            return id === undefined ? null : { type, id };
        }
        const id = active.closest("[data-directory-path-id]")
            ?.dataset.directoryPathId;
        return id === undefined ? null : { type, id };
    }
    restoreFocus(focus, type) {
        if (!focus || focus.type !== type || this.destroyed) {
            return;
        }
        const pathControls = Array.from(this.pathElements.values());
        const control = type === "entry"
            ? this.entryElements.get(focus.id)
            : this.pathElements.get(focus.id) ||
                pathControls[pathControls.length - 1];
        if (control instanceof HTMLElement) {
            control.focus({ preventScroll: true });
        }
    }
}
//# sourceMappingURL=directory_navigator.js.map