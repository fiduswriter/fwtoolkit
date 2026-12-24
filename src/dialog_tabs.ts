import {ensureCSS} from "./network.js"
import {escapeText} from "./basic.js"
import {staticUrl} from "./settings.js"

export interface DialogTab {
    id?: string
    title: string
    description?: string
    template: () => string
}

export interface DialogTabsOptions {
    containerId?: string
    onShow?: (index: number) => void
}

/**
 * Reusable tab switcher for page/dialog content.
 *
 * Renders a `.fw-tabs-nav` tablist plus `.fw-tab-content.fw-tabs-panel` panels
 * and handles switching between them with pointer and keyboard (arrow keys,
 * Home/End and Space; Enter activates links natively).
 */
export class DialogTabs {
    tabs: DialogTab[]
    options: DialogTabsOptions

    constructor(tabs: DialogTab[], options: DialogTabsOptions = {}) {
        this.tabs = tabs
        this.options = options
        ensureCSS(staticUrl("css/fwtoolkit/ui_tabs.css"))
    }

    /**
     * Generate the tab HTML. The caller is responsible for wrapping it in a
     * container element if needed.
     */
    render(): string {
        const {containerId} = this.options
        const wrapperAttrs = containerId ? ` id="${containerId}"` : ""
        return `<div${wrapperAttrs}>
            <ul class="fw-tabs-nav" role="tablist">
                ${this.tabs
                    .map(
                        (tab, index) =>
                            `<li class="fw-tab-link ${index === 0 ? "fw-current-tab" : ""}" role="presentation">
                                <a href="#${this.tabId(index, tab)}" id="${this.tabId(index, tab)}-tab" class="fw-tab-link-inner" role="tab" aria-controls="${this.tabId(index, tab)}" aria-selected="${index === 0 ? "true" : "false"}" tabindex="${index === 0 ? "0" : "-1"}" title="${escapeText(
                                    tab.description || ""
                                )}">
                                    ${escapeText(tab.title)}
                                </a>
                            </li>`
                    )
                    .join("")}
            </ul>
            ${this.tabs
                .map(
                    (tab, index) =>
                        `<div class="fw-tab-content fw-tabs-panel" id="${this.tabId(
                            index,
                            tab
                        )}" role="tabpanel" aria-labelledby="${this.tabId(index, tab)}-tab" title="${escapeText(tab.description || "")}">
                            ${tab.template()}
                        </div>`
                )
                .join("")}
        </div>`
    }

    /**
     * Wire click and keyboard handlers on the tabs inside `container` and
     * show the first tab. Call this after the rendered HTML has been inserted
     * into the DOM.
     */
    bind(container: HTMLElement): void {
        const tabLinks = Array.from(
            container.querySelectorAll<HTMLAnchorElement>(
                ".fw-tabs-nav .fw-tab-link a"
            )
        )
        tabLinks.forEach((linkEl, index) => {
            linkEl.addEventListener("click", event => {
                event.preventDefault()
                this.showTab(index, container)
            })
            linkEl.addEventListener("keydown", event => {
                let nextIndex: number | undefined
                switch (event.key) {
                    case "ArrowRight":
                    case "ArrowDown":
                        nextIndex = (index + 1) % tabLinks.length
                        break
                    case "ArrowLeft":
                    case "ArrowUp":
                        nextIndex =
                            (index - 1 + tabLinks.length) % tabLinks.length
                        break
                    case "Home":
                        nextIndex = 0
                        break
                    case "End":
                        nextIndex = tabLinks.length - 1
                        break
                    case " ":
                        nextIndex = index
                        break
                    default:
                        return
                }
                event.preventDefault()
                if (nextIndex === undefined) {
                    return
                }
                this.showTab(nextIndex, container)
                tabLinks[nextIndex]?.focus()
            })
        })
        this.showTab(0, container)
    }

    /**
     * Show the tab at the given index and hide all others.
     */
    showTab(index: number, container?: HTMLElement): void {
        if (index < 0 || index >= this.tabs.length) {
            return
        }
        const tabContainer = container || this.findContainer()
        if (!tabContainer) {
            return
        }
        const targetId = this.tabId(index, this.tabs[index])

        tabContainer
            .querySelectorAll<HTMLElement>(".fw-tabs-nav .fw-tab-link")
            .forEach((tabLink, tabIndex) => {
                const active = tabIndex === index
                tabLink.classList.toggle("fw-current-tab", active)
                const link = tabLink.querySelector<HTMLElement>("a")
                if (link) {
                    link.setAttribute("aria-selected", String(active))
                    link.tabIndex = active ? 0 : -1
                }
            })

        tabContainer
            .querySelectorAll<HTMLElement>(".fw-tab-content")
            .forEach(contentEl => {
                const active = contentEl.id === targetId
                contentEl.style.display = active ? "" : "none"
                contentEl.setAttribute("aria-hidden", String(!active))
            })

        if (this.options.onShow) {
            this.options.onShow(index)
        }
    }

    private tabId(index: number, tab: DialogTab): string {
        return tab.id || `dialog-tab-${index}`
    }

    private findContainer(): HTMLElement | null {
        const {containerId} = this.options
        if (containerId) {
            return document.getElementById(containerId)
        }
        return document.querySelector(".fw-tabs-nav")?.closest("div") || null
    }
}
