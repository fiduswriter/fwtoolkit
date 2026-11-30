import {escapeText} from "./basic.js"
import {ContentMenu} from "./content_menu.js"
import type {
    ContentMenuActionItem,
    ContentMenuHeaderItem,
    ContentMenuItem,
    ContentMenuSeparatorItem
} from "./content_menu.js"
import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"
import {normalizeIconName} from "./action_toolbar.js"

export interface ApplicationMenuItem {
    id: string
    title: string
    tooltip?: string
    icon?: string
    disabled?: boolean
    selected?: boolean
    separatorBefore?: boolean
    group?: string
    onSelect: () => void
}

export type ApplicationMenuItems =
    readonly ApplicationMenuItem[] | (() => readonly ApplicationMenuItem[])

export interface ApplicationMenuControllerOptions {
    items?: ApplicationMenuItems
    page?: unknown
    onOpen?: (trigger: HTMLElement) => void
    onClose?: (trigger: HTMLElement) => void
}

interface AttributeState {
    expanded: string | null
    hasPopup: string | null
    controls: string | null
}

interface TriggerRegistration {
    trigger: HTMLElement
    items: ApplicationMenuItems
    menuId: string
    attributes: AttributeState
    controller: AbortController
}

interface MenuSession {
    trigger: HTMLElement
    registration: TriggerRegistration
    menu: ContentMenu
    items: readonly ApplicationMenuItem[]
    itemByContentIndex: Map<number, ApplicationMenuItem>
    controller: AbortController
}

let nextMenuId = 0

const copyItem = (item: ApplicationMenuItem): ApplicationMenuItem => ({...item})

const validateItems = (items: readonly ApplicationMenuItem[]): void => {
    const ids = new Set<string>()
    items.forEach(item => {
        if (
            !item ||
            typeof item.id !== "string" ||
            item.id.length === 0 ||
            ids.has(item.id)
        ) {
            throw new TypeError(
                "Application menu items require unique, non-empty string IDs."
            )
        }
        if (
            typeof item.title !== "string" ||
            item.title.trim().length === 0 ||
            typeof item.onSelect !== "function"
        ) {
            throw new TypeError(
                `Application menu item "${item.id}" requires a title and callback.`
            )
        }
        ids.add(item.id)
    })
}

/** ContentMenu inserts titles into HTML and tooltips into quoted attributes. */
const menuText = (value: string): string => escapeText(value)
const menuTooltip = (value: string): string =>
    escapeText(value).replace(/'/g, "&#39;")

const isTriggerDisabled = (trigger: HTMLElement): boolean =>
    (trigger instanceof HTMLButtonElement && trigger.disabled) ||
    trigger.getAttribute("aria-disabled") === "true"

/** A lifecycle and accessibility controller around the existing ContentMenu. */
export class ApplicationMenuController {
    private readonly options: ApplicationMenuControllerOptions
    private readonly registrations = new Map<HTMLElement, TriggerRegistration>()
    private session: MenuSession | null = null
    private destroyed = false

    constructor(options: ApplicationMenuControllerOptions = {}) {
        ensureCSS(staticUrl("css/fwtoolkit/application_menu_controller.css"))
        this.options = options
    }

    get activeTrigger(): HTMLElement | null {
        return this.session?.trigger ?? null
    }

    get isOpen(): boolean {
        return this.session !== null
    }

    attach(trigger: HTMLElement, items?: ApplicationMenuItems): void {
        if (this.destroyed) {
            return
        }
        const existing = this.registrations.get(trigger)
        if (existing) {
            existing.items = items ?? this.options.items ?? []
            return
        }
        const registration: TriggerRegistration = {
            trigger,
            items: items ?? this.options.items ?? [],
            menuId: `fw-application-menu-${++nextMenuId}`,
            attributes: {
                expanded: trigger.getAttribute("aria-expanded"),
                hasPopup: trigger.getAttribute("aria-haspopup"),
                controls: trigger.getAttribute("aria-controls")
            },
            controller: new AbortController()
        }
        this.registrations.set(trigger, registration)
        trigger.setAttribute("aria-haspopup", "menu")
        trigger.setAttribute("aria-expanded", "false")
        trigger.setAttribute("aria-controls", registration.menuId)
        trigger.addEventListener(
            "click",
            event => {
                if (event.defaultPrevented || isTriggerDisabled(trigger)) {
                    return
                }
                event.preventDefault()
                this.toggle(trigger)
            },
            {signal: registration.controller.signal}
        )
        trigger.addEventListener(
            "keydown",
            event => {
                if (isTriggerDisabled(trigger)) {
                    return
                }
                if (event.key === "ArrowDown") {
                    event.preventDefault()
                    this.open(trigger)
                } else if (
                    !(trigger instanceof HTMLButtonElement) &&
                    (event.key === "Enter" || event.key === " ")
                ) {
                    event.preventDefault()
                    this.toggle(trigger)
                }
            },
            {signal: registration.controller.signal}
        )
    }

    detach(trigger: HTMLElement): void {
        const registration = this.registrations.get(trigger)
        if (!registration) {
            return
        }
        if (this.session?.registration === registration) {
            this.close(true)
        }
        registration.controller.abort()
        this.restoreAttributes(trigger, registration.attributes)
        this.registrations.delete(trigger)
    }

    setItems(trigger: HTMLElement, items: ApplicationMenuItems): void {
        const registration = this.registrations.get(trigger)
        if (!registration) {
            this.attach(trigger, items)
            return
        }
        registration.items = items
        if (this.session?.registration === registration) {
            this.close(true)
        }
    }

    open(trigger: HTMLElement): boolean {
        if (this.destroyed || isTriggerDisabled(trigger)) {
            return false
        }
        const registration = this.registrations.get(trigger)
        if (!registration) {
            return false
        }
        if (this.session?.trigger === trigger) {
            return true
        }
        if (this.session) {
            this.close(false)
        }

        const resolved =
            typeof registration.items === "function"
                ? registration.items()
                : registration.items
        validateItems(resolved)
        const items = resolved.map(copyItem)
        const {content, itemByContentIndex} = this.adaptItems(items)
        const rect = trigger.getBoundingClientRect()
        const menu = new ContentMenu({
            id: registration.menuId,
            classes: "fw-application-menu",
            page: this.options.page === undefined ? false : this.options.page,
            menu: {content},
            menuPos: {
                X: rect.left + window.pageXOffset || 0.01,
                Y: rect.bottom + window.pageYOffset + 4 || 0.01
            },
            onClose: () => {
                if (this.session?.menu === menu) {
                    this.close(true)
                }
            }
        })
        const session: MenuSession = {
            trigger,
            registration,
            menu,
            items,
            itemByContentIndex,
            controller: new AbortController()
        }
        this.session = session
        trigger.setAttribute("aria-expanded", "true")
        try {
            menu.open()
            // ContentMenu captures the active element. The controller owns the
            // invoker contract even when open() was called programmatically.
            menu.previouslyFocusedElement = trigger
            this.enhanceMenu(session)
            this.bindSession(session)
            this.options.onOpen?.(trigger)
            return this.session === session
        } catch (error) {
            this.session = null
            session.controller.abort()
            trigger.setAttribute("aria-expanded", "false")
            menu.dialogEl?.remove()
            menu.backdropEl?.remove()
            throw error
        }
    }

    toggle(trigger: HTMLElement): void {
        if (this.session?.trigger === trigger) {
            this.close(true)
        } else {
            this.open(trigger)
        }
    }

    close(restoreFocus: boolean | HTMLElement = true): void {
        const session = this.session
        if (!session) {
            return
        }
        this.session = null
        session.controller.abort()
        session.trigger.setAttribute("aria-expanded", "false")
        if (restoreFocus === false) {
            session.menu.previouslyFocusedElement = null
        }
        session.menu.close()
        // Also clean up if a host removed one of ContentMenu's two nodes.
        session.menu.dialogEl?.remove()
        session.menu.backdropEl?.remove()
        if (restoreFocus) {
            const target =
                restoreFocus === true ? session.trigger : restoreFocus
            if (target.isConnected && !isTriggerDisabled(target)) {
                target.focus({preventScroll: true})
            }
        }
        this.options.onClose?.(session.trigger)
    }

    getItemElement(id: string): HTMLElement | undefined {
        if (!this.session) {
            return undefined
        }
        return Array.from(
            this.session.menu.dialogEl.querySelectorAll<HTMLElement>(
                "li.fw-content-menu-item"
            )
        ).find(item => item.dataset.menuItemId === id)
    }

    getFocusedItemId(): string | undefined {
        const active = document.activeElement
        if (
            !(active instanceof HTMLElement) ||
            !this.session?.menu.dialogEl.contains(active)
        ) {
            return undefined
        }
        return active.closest<HTMLElement>("li.fw-content-menu-item")?.dataset
            .menuItemId
    }

    focusItem(id: string): boolean {
        const item = this.getItemElement(id)
        if (!item || item.classList.contains("fw-disabled")) {
            return false
        }
        item.focus({preventScroll: true})
        this.syncFocusedIndex(item)
        return true
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.close(true)
        this.registrations.forEach((registration, trigger) => {
            registration.controller.abort()
            this.restoreAttributes(trigger, registration.attributes)
        })
        this.registrations.clear()
    }

    private adaptItems(items: readonly ApplicationMenuItem[]): {
        content: ContentMenuItem[]
        itemByContentIndex: Map<number, ApplicationMenuItem>
    } {
        const content: ContentMenuItem[] = []
        const itemByContentIndex = new Map<number, ApplicationMenuItem>()
        let previousGroup: string | undefined
        items.forEach((item, index) => {
            if (item.group !== undefined && item.group !== previousGroup) {
                const header: ContentMenuHeaderItem = {
                    type: "header",
                    title: menuText(item.group)
                }
                content.push(header)
            }
            if (item.separatorBefore && index > 0) {
                const separator: ContentMenuSeparatorItem = {type: "separator"}
                content.push(separator)
            }
            itemByContentIndex.set(content.length, item)
            const action: ContentMenuActionItem = {
                type: "action",
                title: menuText(item.title),
                tooltip:
                    item.tooltip === undefined
                        ? undefined
                        : menuTooltip(item.tooltip),
                icon: normalizeIconName(item.icon),
                selected: item.selected,
                disabled: () => item.disabled === true,
                action: () => {
                    // Re-check at invocation time: ContentMenu's disabled
                    // predicate alone is not an authorization boundary.
                    if (this.destroyed || item.disabled) {
                        return
                    }
                    item.onSelect()
                }
            }
            content.push(action)
            previousGroup = item.group
        })
        if (items.length === 0) {
            content.push({
                type: "header",
                title: menuText(gettext("No actions available"))
            })
        }
        return {content, itemByContentIndex}
    }

    private enhanceMenu(session: MenuSession): void {
        const {menu, itemByContentIndex, trigger} = session
        menu.dialogEl.id = session.registration.menuId
        menu.dialogEl.removeAttribute("aria-describedby")
        menu.dialogEl
            .querySelector(".fw-content-menu-content")
            ?.removeAttribute("id")
        menu.dialogEl.classList.add("fw-application-menu")
        menu.dialogEl.setAttribute("role", "menu")
        menu.dialogEl.setAttribute(
            "aria-label",
            trigger.getAttribute("aria-label") ||
                trigger.textContent?.trim() ||
                gettext("Application menu")
        )
        menu.dialogEl
            .querySelectorAll(".fw-content-menu-list")
            .forEach(list => {
                list.setAttribute("role", "none")
            })
        menu.dialogEl
            .querySelectorAll<HTMLElement>("li:not(.fw-content-menu-item)")
            .forEach(item => item.setAttribute("role", "none"))
        menu.dialogEl
            .querySelectorAll<HTMLElement>(
                ".fw-content-menu-item-icon, .fw-content-menu-item-icon i"
            )
            .forEach(icon => icon.setAttribute("aria-hidden", "true"))
        menu.dialogEl
            .querySelectorAll<HTMLElement>("li.fw-content-menu-item")
            .forEach(itemElement => {
                const item = itemByContentIndex.get(
                    Number(itemElement.dataset.index)
                )
                if (item) {
                    itemElement.dataset.menuItemId = item.id
                }
                itemElement.setAttribute(
                    "role",
                    item?.selected === undefined
                        ? "menuitem"
                        : "menuitemcheckbox"
                )
                if (item?.selected !== undefined) {
                    itemElement.setAttribute(
                        "aria-checked",
                        String(item.selected)
                    )
                }
                if (item?.disabled) {
                    itemElement.setAttribute("aria-disabled", "true")
                }
            })
    }

    private bindSession(session: MenuSession): void {
        const {controller, menu, trigger} = session
        const {signal} = controller
        document.addEventListener(
            "pointerdown",
            event => {
                if (!this.session || this.session !== session) {
                    return
                }
                const target = event.target
                if (
                    target instanceof Node &&
                    (menu.dialogEl.contains(target) ||
                        menu.backdropEl.contains(target) ||
                        trigger.contains(target))
                ) {
                    return
                }
                this.close(true)
            },
            {capture: true, signal}
        )
        document.addEventListener(
            "keydown",
            event => {
                if (this.session !== session) {
                    return
                }
                if (event.key === "Escape") {
                    event.preventDefault()
                    event.stopImmediatePropagation()
                    this.close(true)
                }
            },
            {capture: true, signal}
        )
        menu.dialogEl.addEventListener(
            "focusin",
            event => {
                if (!(event.target instanceof HTMLElement)) {
                    return
                }
                const item = event.target.closest<HTMLElement>(
                    "li.fw-content-menu-item"
                )
                if (item) {
                    this.syncFocusedIndex(item)
                }
            },
            {signal}
        )
        menu.dialogEl.addEventListener(
            "keydown",
            event => {
                if (this.session !== session) {
                    return
                }
                const enabled = Array.from(
                    menu.dialogEl.querySelectorAll<HTMLElement>(
                        "li.fw-content-menu-item:not(.fw-disabled)"
                    )
                )
                if (
                    (event.key === "ArrowUp" ||
                        event.key === "ArrowDown" ||
                        event.key === "Home" ||
                        event.key === "End" ||
                        event.key === "Tab") &&
                    enabled.length === 0
                ) {
                    event.preventDefault()
                    event.stopImmediatePropagation()
                    if (event.key === "Tab") {
                        this.close(true)
                    }
                    return
                }
                if (
                    event.key === "ArrowUp" ||
                    event.key === "ArrowDown" ||
                    event.key === "Home" ||
                    event.key === "End"
                ) {
                    event.preventDefault()
                    event.stopImmediatePropagation()
                    const active = document.activeElement
                    const item =
                        active instanceof HTMLElement
                            ? active.closest<HTMLElement>(
                                  "li.fw-content-menu-item"
                              )
                            : null
                    const current = enabled.indexOf(item as HTMLElement)
                    let next: number
                    if (event.key === "Home") {
                        next = 0
                    } else if (event.key === "End") {
                        next = enabled.length - 1
                    } else {
                        const direction = event.key === "ArrowDown" ? 1 : -1
                        next =
                            current === -1
                                ? direction === 1
                                    ? 0
                                    : enabled.length - 1
                                : (current + direction + enabled.length) %
                                  enabled.length
                    }
                    enabled[next]?.focus()
                    return
                }
                if (event.key !== "Enter" && event.key !== " ") {
                    return
                }
                event.preventDefault()
                event.stopImmediatePropagation()
                const active = document.activeElement
                const item =
                    active instanceof HTMLElement
                        ? active.closest<HTMLElement>("li.fw-content-menu-item")
                        : null
                // Clicking the existing ContentMenu item preserves its rendering,
                // action adapter and close behavior while avoiding its raw-index
                // keyboard bug when headers or disabled items precede actions.
                item?.click()
            },
            {capture: true, signal}
        )
    }

    private syncFocusedIndex(item: HTMLElement): void {
        if (!this.session) {
            return
        }
        const enabled = Array.from(
            this.session.menu.dialogEl.querySelectorAll<HTMLElement>(
                "li.fw-content-menu-item:not(.fw-disabled)"
            )
        )
        const index = enabled.indexOf(item)
        if (index !== -1) {
            this.session.menu.focusedIndex = index
        }
    }

    private restoreAttributes(
        trigger: HTMLElement,
        attributes: AttributeState
    ): void {
        const restore = (name: string, value: string | null): void => {
            if (value === null) {
                trigger.removeAttribute(name)
            } else {
                trigger.setAttribute(name, value)
            }
        }
        restore("aria-expanded", attributes.expanded)
        restore("aria-haspopup", attributes.hasPopup)
        restore("aria-controls", attributes.controls)
    }
}
