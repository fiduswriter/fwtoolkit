import { escapeText } from "./basic.js";
import { FocusScope } from "./focus.js";
import { ensureCSS } from "./network.js";
import { gettext, staticUrl } from "./settings.js";
let nextNavigationDrawerId = 0;
/** A responsive side/overlay panel built on the shared FocusScope stack. */
export class NavigationDrawer {
    constructor(options = {}) {
        this.blocking = false;
        this.isOpenValue = false;
        this.destroyed = false;
        this.focusScope = null;
        this.syncingScope = false;
        this.syncFocusScope = () => {
            if (this.syncingScope ||
                !this.isOpenValue ||
                !this.focusScope ||
                !this.focusScope.isTop ||
                this.focusScope.modal === this.blocking) {
                return;
            }
            this.replaceFocusScope();
        };
        this.onViewportChange = () => {
            this.updateModalState(true);
        };
        this.onCloseButton = () => {
            this.close();
        };
        this.onBackdropClick = (event) => {
            event.preventDefault();
            if (this.blocking && this.closeOnBackdrop && this.focusScope?.isTop) {
                this.close();
            }
        };
        this.onKeydown = (event) => {
            if (event.key === "Escape" &&
                !event.defaultPrevented &&
                this.closeOnEscape &&
                this.focusScope?.isTop) {
                event.preventDefault();
                event.stopPropagation();
                this.close();
            }
        };
        ensureCSS(staticUrl("css/fwtoolkit/navigation_drawer.css"));
        this.container = options.container ?? document.body;
        this.id =
            options.id || `fw-navigation-drawer-${++nextNavigationDrawerId}`;
        this.header = options.header ?? "";
        this.label = options.label ?? (this.header || gettext("Navigation"));
        this.side = options.side ?? "left";
        this.modalBehavior = options.modal ?? "auto";
        this.breakpoint = options.breakpoint ?? 900;
        if (!Number.isFinite(this.breakpoint) || this.breakpoint < 0) {
            throw new TypeError("NavigationDrawer breakpoint must be a non-negative number");
        }
        this.closeOnEscape = options.closeOnEscape ?? true;
        this.closeOnBackdrop = options.closeOnBackdrop ?? true;
        this.initialFocus = options.initialFocus ?? null;
        this.restoreFocus = options.restoreFocus;
        this.onOpenChange = options.onOpenChange;
        this.fullScreen = options.fullScreen ?? false;
        this.layout = options.layout ?? "side";
        this.mediaQuery =
            typeof window.matchMedia === "function"
                ? window.matchMedia(`(max-width: ${this.breakpoint}px)`)
                : null;
        this.element = document.createElement("div");
        this.element.id = this.id;
        this.element.className = "fw-navigation-drawer";
        this.element.dataset.side = this.side;
        // The panel layout is independent of the responsive "overlay"/"side"
        // state, so it gets its own attribute.
        this.element.dataset.panelLayout = this.layout;
        if (this.fullScreen) {
            this.element.dataset.fullScreen = "true";
        }
        this.element.style.setProperty("--fw-navigation-drawer-breakpoint", `${this.breakpoint}px`);
        this.element.hidden = true;
        this.element.innerHTML = `<div class="fw-navigation-drawer-backdrop" aria-hidden="true"></div>
            <div class="fw-navigation-drawer-panel" role="dialog" tabindex="-1">
                <header class="fw-navigation-drawer-header">
                    <button type="button" class="fw-navigation-drawer-back-button" hidden title="${escapeText(gettext("Back"))}" aria-label="${escapeText(gettext("Back"))}"><span aria-hidden="true">‹</span></button>
                    <h2 class="fw-navigation-drawer-title">${escapeText(this.header)}</h2>
                    <button type="button" class="fw-navigation-drawer-close" title="${escapeText(gettext("Close"))}" aria-label="${escapeText(gettext("Close"))}"><span aria-hidden="true">×</span></button>
                </header>
                <div class="fw-navigation-drawer-content"></div>
                <footer class="fw-navigation-drawer-footer"></footer>
            </div>`;
        this.panelElement = this.element.querySelector(".fw-navigation-drawer-panel");
        this.contentElement = this.element.querySelector(".fw-navigation-drawer-content");
        this.footerElement = this.element.querySelector(".fw-navigation-drawer-footer");
        this.closeButton = this.element.querySelector(".fw-navigation-drawer-close");
        this.backButton = this.element.querySelector(".fw-navigation-drawer-back-button");
        const title = this.element.querySelector(".fw-navigation-drawer-title");
        title.id = `${this.id}-title`;
        if (this.header) {
            this.panelElement.setAttribute("aria-labelledby", title.id);
        }
        else {
            this.panelElement.setAttribute("aria-label", this.label);
        }
        if (options.content) {
            this.contentElement.append(options.content);
        }
        if (options.footer) {
            this.footerElement.append(options.footer);
            this.footerElement.hidden = false;
        }
        else {
            this.footerElement.hidden = true;
        }
        this.container.append(this.element);
        this.closeButton.addEventListener("click", this.onCloseButton);
        this.element
            .querySelector(".fw-navigation-drawer-backdrop")
            .addEventListener("click", this.onBackdropClick);
        this.element.addEventListener("keydown", this.onKeydown);
        this.mediaQuery?.addEventListener("change", this.onViewportChange);
        window.addEventListener("resize", this.onViewportChange);
        this.updateModalState(false);
        if (options.initialOpen) {
            this.open();
        }
    }
    open() {
        if (this.destroyed || this.isOpenValue) {
            return;
        }
        this.isOpenValue = true;
        this.updateModalState(false);
        this.element.hidden = false;
        this.element.dataset.state = "open";
        this.focusScope = this.createFocusScope();
        this.focusScope.activate();
        this.notifyOpenChange();
    }
    close() {
        if (this.destroyed || !this.isOpenValue) {
            return;
        }
        this.closeInternal();
    }
    setOpen(open) {
        if (open) {
            this.open();
        }
        else {
            this.close();
        }
    }
    isOpen() {
        return this.isOpenValue;
    }
    isModal() {
        return this.resolveBlocking();
    }
    setModalBehavior(modal) {
        if (this.destroyed || this.modalBehavior === modal) {
            return;
        }
        this.modalBehavior = modal;
        this.updateModalState(true);
    }
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        if (this.isOpenValue) {
            this.closeInternal();
        }
        this.closeButton.removeEventListener("click", this.onCloseButton);
        this.element
            .querySelector(".fw-navigation-drawer-backdrop")
            .removeEventListener("click", this.onBackdropClick);
        this.element.removeEventListener("keydown", this.onKeydown);
        this.mediaQuery?.removeEventListener("change", this.onViewportChange);
        window.removeEventListener("resize", this.onViewportChange);
        this.contentElement.replaceChildren();
        this.footerElement.replaceChildren();
        this.element.remove();
    }
    closeInternal() {
        this.isOpenValue = false;
        this.element.dataset.state = "closed";
        this.focusScope?.deactivate();
        this.focusScope = null;
        this.panelElement.removeAttribute("aria-modal");
        this.element.hidden = true;
        this.notifyOpenChange();
    }
    createFocusScope() {
        return new FocusScope({
            element: this.element,
            modal: this.blocking,
            initialFocus: this.initialFocus,
            restoreFocus: this.restoreFocus,
            onStackChange: this.syncFocusScope
        });
    }
    resolveBlocking() {
        if (this.modalBehavior !== "auto") {
            return this.modalBehavior;
        }
        return this.mediaQuery?.matches ?? window.innerWidth <= this.breakpoint;
    }
    updateModalState(notify) {
        const previous = this.blocking;
        this.blocking = this.resolveBlocking();
        this.element.dataset.layout =
            (this.mediaQuery?.matches ?? window.innerWidth <= this.breakpoint)
                ? "overlay"
                : "side";
        this.element.dataset.modal = String(this.blocking);
        if (this.blocking && this.isOpenValue) {
            this.panelElement.setAttribute("aria-modal", "true");
        }
        else {
            this.panelElement.removeAttribute("aria-modal");
        }
        if (this.isOpenValue &&
            this.focusScope &&
            this.focusScope.modal !== this.blocking) {
            if (this.focusScope.isTop) {
                this.replaceFocusScope();
            }
        }
        if (notify && this.isOpenValue && previous !== this.blocking) {
            this.notifyOpenChange();
        }
    }
    replaceFocusScope() {
        if (!this.focusScope || this.syncingScope) {
            return;
        }
        const active = document.activeElement;
        const initialFocus = active instanceof HTMLElement && this.element.contains(active)
            ? active
            : this.initialFocus;
        this.syncingScope = true;
        this.focusScope.deactivate();
        this.focusScope = this.createFocusScope();
        this.focusScope.activate(initialFocus);
        this.syncingScope = false;
    }
    notifyOpenChange() {
        this.onOpenChange?.({
            open: this.isOpenValue,
            modal: this.blocking
        });
    }
}
//# sourceMappingURL=navigation_drawer.js.map