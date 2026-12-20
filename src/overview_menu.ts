import {DiffDOM} from "diff-dom"
import {keyName} from "w3c-keyname"

import {escapeText, whenReady} from "./basic.js"
import {gettext} from "./settings.js"

export interface OverviewMenuDropdownOption {
    title: string
    action?: (overview: unknown) => void
    disabled?: boolean
    [key: string]: unknown
}

export interface OverviewMenuBaseItem {
    id?: string
    title?: string
    keys?: string
    action?: (overview: unknown) => void
    [key: string]: unknown
}

export interface OverviewMenuDropdownItem extends OverviewMenuBaseItem {
    type: "dropdown"
    open?: boolean
    selectedIndex?: number
    content: OverviewMenuDropdownOption[]
}

export interface OverviewMenuSelectActionDropdownItem extends OverviewMenuBaseItem {
    type: "select-action-dropdown"
    open?: boolean
    checked?: boolean
    content: OverviewMenuDropdownOption[]
    checkAction?: (overview: unknown) => void
    uncheckAction?: (overview: unknown) => void
}

export interface OverviewMenuTextItem extends OverviewMenuBaseItem {
    type: "text"
    action?: (overview: unknown) => void
}

export interface OverviewMenuButtonItem extends OverviewMenuBaseItem {
    type: "button"
    action?: (overview: unknown) => void
    icon?: string
}

export interface OverviewMenuSearchItem extends OverviewMenuBaseItem {
    type: "search"
    placeholder?: string
    icon?: string
    input?: (overview: unknown, value: string) => void
}

export type OverviewMenuItem =
    | OverviewMenuDropdownItem
    | OverviewMenuSelectActionDropdownItem
    | OverviewMenuTextItem
    | OverviewMenuButtonItem
    | OverviewMenuSearchItem

export interface OverviewMenuModel {
    content: OverviewMenuItem[]
}

const nextEnabledDropdownIndex = (
    content: OverviewMenuDropdownOption[],
    current: number,
    direction: -1 | 1
): number => {
    let index = current
    for (let step = 0; step < content.length; step++) {
        index += direction
        if (direction === 1 && index >= content.length) {
            index = 0
        }
        if (index < 0) {
            return -1
        }
        if (!content[index].disabled) {
            return index
        }
    }
    return -1
}

export class OverviewMenuView {
    overview: unknown
    model: OverviewMenuModel
    dd: DiffDOM
    openedMenu: number | false
    listeners: Record<string, (event: Event) => void>
    keyboardShortcuts: Map<string, OverviewMenuItem>
    menuEl: HTMLElement | null
    searchEl: HTMLElement | null

    constructor(overview: unknown, model: () => OverviewMenuModel) {
        this.overview = overview
        this.model = model()
        this.dd = new DiffDOM({
            valueDiffing: false
        })
        this.openedMenu = false
        this.listeners = {}
        this.keyboardShortcuts = new Map()
        this.menuEl = null
        this.searchEl = null
    }

    init(): void {
        whenReady().then(() => {
            this.addMissingIds(this.model)
            this.bindEvents()
            this.setupKeyboardShortcuts()
        })
    }

    addMissingIds(menu: {
        content: Array<{id?: string; type?: string; content?: unknown[]}>
    }): void {
        // Add missing ids to menu items that don't have an ID.
        menu.content.forEach(item => {
            if (!item.id) {
                item.id = Math.random().toString(36).substring(2)
            }
            if (item.type === "dropdown") {
                this.addMissingIds(
                    item as {
                        content: Array<{
                            id?: string
                            type?: string
                            content?: unknown[]
                        }>
                    }
                )
            }
        })
    }

    bindEvents(): void {
        this.menuEl = document.getElementById("fw-overview-menu")
        // Design 5: search items live in their own container below the
        // header, above the table. When the host page has no such
        // container, they stay inside the menu as before.
        this.searchEl = document.getElementById("fw-overview-search")
        this.listeners.onclick = event => this.onclick(event as MouseEvent)
        document.body.addEventListener("click", this.listeners.onclick)
        this.listeners.oninput = event => this.oninput(event as InputEvent)
        document.body.addEventListener("input", this.listeners.oninput)
        this.listeners.onKeydown = event =>
            this.onKeydown(event as KeyboardEvent)
        document.body.addEventListener("keydown", this.listeners.onKeydown)
        this.listeners.onFocus = event => this.onFocus(event as FocusEvent)
        document.body.addEventListener("focus", this.listeners.onFocus, true)
        this.update()
    }

    /** The items rendered inside the menu itself (everything but search). */
    mainItems(): OverviewMenuItem[] {
        if (!this.searchEl) {
            return this.model.content
        }
        return this.model.content.filter(item => item.type !== "search")
    }

    /** The search items, rendered above the table when possible. */
    searchItems(): OverviewMenuItem[] {
        if (!this.searchEl) {
            return []
        }
        return this.model.content.filter(item => item.type === "search")
    }

    setupKeyboardShortcuts(): void {
        // Map all keyboard shortcuts from the menu model
        this.model.content.forEach(menuItem => {
            if (menuItem.keys) {
                this.keyboardShortcuts.set(
                    menuItem.keys.toLowerCase(),
                    menuItem
                )
            }
        })
    }

    onKeydown(event: KeyboardEvent): void {
        let name = keyName(event)
        if (event.altKey) {
            name = "alt-" + name.toLowerCase()
            const menuItem = this.keyboardShortcuts.get(name)
            if (menuItem) {
                event.preventDefault()
                event.stopPropagation()
                event.stopImmediatePropagation()

                if (menuItem.type === "search") {
                    const inputEl = document.getElementById(
                        `${menuItem.id}-input`
                    )
                    if (inputEl) {
                        inputEl.focus()
                    }
                } else if (menuItem.type === "dropdown") {
                    // Toggle dropdown menu
                    // If the menu is already open, close it
                    if (
                        this.openedMenu === this.model.content.indexOf(menuItem)
                    ) {
                        ;(menuItem as OverviewMenuDropdownItem).open = false
                        this.openedMenu = false
                        this.update()
                    } else {
                        if (this.openedMenu !== false) {
                            ;(
                                this.model.content[
                                    this.openedMenu
                                ] as OverviewMenuDropdownItem
                            ).open = false
                        }
                        ;(menuItem as OverviewMenuDropdownItem).open = true
                        this.openedMenu = this.model.content.indexOf(menuItem)
                        const dropdownItem =
                            menuItem as OverviewMenuDropdownItem
                        if (
                            dropdownItem.selectedIndex === undefined ||
                            dropdownItem.content[dropdownItem.selectedIndex]
                                ?.disabled
                        ) {
                            dropdownItem.selectedIndex =
                                dropdownItem.content.findIndex(
                                    option => !option.disabled
                                )
                        }
                        this.update()
                        const firstDropdownItem =
                            this.menuEl!.querySelector(`.fw-selected`)
                        if (firstDropdownItem) {
                            ;(firstDropdownItem as HTMLElement).focus()
                        }
                    }
                } else if (menuItem.action) {
                    menuItem.action(this.overview)
                }
                return
            }
        }

        // Handle horizontal navigation between menu items
        if (name === "ArrowLeft" || name === "ArrowRight") {
            const menuItems = Array.from(
                this.menuEl!.querySelectorAll("#fw-overview-menu > li")
            )
            const focusedElement = document.activeElement
            const currentMenuItem = focusedElement?.closest("li")

            if (currentMenuItem) {
                event.preventDefault()
                const currentIndex = menuItems.indexOf(currentMenuItem)
                let newIndex: number

                if (name === "ArrowLeft") {
                    newIndex =
                        currentIndex > 0
                            ? currentIndex - 1
                            : menuItems.length - 1
                } else {
                    newIndex =
                        currentIndex < menuItems.length - 1
                            ? currentIndex + 1
                            : 0
                }

                const nextMenuItem = menuItems[newIndex].querySelector(
                    ".fw-dropdown-menu, .fw-text-menu, button, input"
                )
                if (nextMenuItem) {
                    ;(nextMenuItem as HTMLElement).focus()
                }
            }
            return
        }

        // Handle Enter and Space to open dropdown menus
        if (name === "Enter" || name === " ") {
            const focusedElement = document.activeElement
            if (focusedElement?.matches(".fw-dropdown-menu")) {
                event.preventDefault()
                const menuItem = this.findMenuItemFromElement(focusedElement)
                if (menuItem && menuItem.type === "dropdown") {
                    if (this.openedMenu !== false) {
                        ;(
                            this.model.content[
                                this.openedMenu
                            ] as OverviewMenuDropdownItem
                        ).open = false
                    }
                    ;(menuItem as OverviewMenuDropdownItem).open = true
                    this.openedMenu = this.model.content.indexOf(menuItem)
                    ;(menuItem as OverviewMenuDropdownItem).selectedIndex = (
                        menuItem as OverviewMenuDropdownItem
                    ).content.findIndex(option => !option.disabled)
                    this.update()

                    const firstDropdownItem =
                        this.menuEl!.querySelector(`.fw-selected`)
                    if (firstDropdownItem) {
                        ;(firstDropdownItem as HTMLElement).focus()
                    }
                }
                return
            }
        }

        if (this.openedMenu !== false) {
            const menuItem = this.model.content[this.openedMenu]

            if (menuItem.type === "dropdown") {
                const dropdownItem = menuItem as OverviewMenuDropdownItem
                if (name === "ArrowDown" || name === "ArrowUp") {
                    event.preventDefault()
                    event.stopPropagation()

                    const currentIndex = dropdownItem.selectedIndex ?? -1
                    const selectedIndex = nextEnabledDropdownIndex(
                        dropdownItem.content,
                        currentIndex,
                        name === "ArrowDown" ? 1 : -1
                    )
                    if (selectedIndex < 0) {
                        dropdownItem.open = false
                        this.openedMenu = false
                        delete dropdownItem.selectedIndex
                        this.update()
                        const dropdownButton = this.menuEl!.querySelector(
                            `#${menuItem.id}-button`
                        )
                        if (dropdownButton) {
                            ;(dropdownButton as HTMLElement).focus()
                        }
                        return
                    }

                    dropdownItem.selectedIndex = selectedIndex
                    this.update()
                    const selectedEl =
                        this.menuEl!.querySelector(`.fw-selected`)
                    if (selectedEl) {
                        ;(selectedEl as HTMLElement).focus()
                    }
                } else if (name === "Enter" || name === " ") {
                    event.preventDefault()
                    event.stopPropagation()

                    if (
                        dropdownItem.selectedIndex !== undefined &&
                        dropdownItem.content[dropdownItem.selectedIndex]
                    ) {
                        const selectedItem =
                            dropdownItem.content[dropdownItem.selectedIndex]
                        if (selectedItem.action && !selectedItem.disabled) {
                            selectedItem.action(this.overview)
                            dropdownItem.open = false
                            this.openedMenu = false
                            delete dropdownItem.selectedIndex
                            this.update()
                        }
                    }
                } else if (name === "Escape") {
                    event.preventDefault()
                    event.stopPropagation()

                    dropdownItem.open = false
                    this.openedMenu = false
                    delete dropdownItem.selectedIndex
                    this.update()
                    const dropdownButton = document.getElementById(
                        `${menuItem.id}-button`
                    )
                    if (dropdownButton) {
                        dropdownButton.focus()
                    }
                }
            }
        }
    }

    onFocus(event: FocusEvent): void {
        // Ignore if the focus event is triggered by JavaScript
        if (event.isTrusted === false) {
            return
        }
        const target = event.target as Element
        if (this.openedMenu !== false) {
            if (target.matches("#fw-overview-menu li .fw-pulldown-item")) {
                const menuItem = this.model.content[this.openedMenu]
                if (menuItem) {
                    const itemNumber = Array.from(
                        target.parentElement!.parentElement!.children
                    ).indexOf(target.parentElement as Element)
                    ;(menuItem as OverviewMenuDropdownItem).selectedIndex =
                        itemNumber
                    this.update()
                }
            } else {
                // Close dropdown menu if focus is outside of the dropdown
                const menuItem = this.model.content[this.openedMenu]
                if (menuItem) {
                    ;(menuItem as OverviewMenuDropdownItem).open = false
                    delete (menuItem as OverviewMenuDropdownItem).selectedIndex
                    this.openedMenu = false
                    this.update()
                }
            }
        }
    }

    findMenuItemFromElement(element: Element): OverviewMenuItem | null {
        const menuItem = element.closest("li")
        if (!menuItem) {
            return null
        }

        let menuNumber = 0
        let seekItem: Element | null = menuItem
        while (seekItem.previousElementSibling) {
            menuNumber++
            seekItem = seekItem.previousElementSibling
        }
        return this.mainItems()[menuNumber]
    }

    focusMenuItem(menuItem: OverviewMenuItem): void {
        const menuEl = this.menuEl!.querySelector(`#${menuItem.id}`)
        if (menuEl) {
            ;(menuEl as HTMLElement).focus()
        }
    }

    oninput(event: InputEvent): void {
        const target = event.target as Element
        const inSearchList = target.matches(
            "#fw-overview-search > li > .fw-button > input"
        )
        const inMenu =
            !inSearchList &&
            target.matches("#fw-overview-menu > li > .fw-button > input")
        if (inSearchList || inMenu) {
            // A text was entered in a top entry. we find which one.
            const items = inSearchList ? this.searchItems() : this.mainItems()
            let menuNumber = 0
            let seekItem: Element | null = target.closest("li")
            while (seekItem?.previousElementSibling) {
                menuNumber++
                seekItem = seekItem.previousElementSibling
            }
            const menuItem = items[menuNumber]
            if (menuItem?.type === "search" && menuItem.input) {
                menuItem.input(
                    this.overview,
                    (target as HTMLInputElement).value
                )
                ;(target as HTMLElement).focus()
            }
        }
    }

    onclick(event: MouseEvent): void | false | true {
        const target = event.target as Element
        if (
            target.matches("#fw-overview-menu li li, #fw-overview-menu li li *")
        ) {
            event.preventDefault()
            let itemNumber = 0
            let seekItem: Element | null = target.closest("li")
            while (seekItem?.previousElementSibling) {
                itemNumber++
                seekItem = seekItem.previousElementSibling
            }
            let menuNumber = 0
            seekItem = seekItem!.parentElement!.parentElement!.parentElement
            while (seekItem?.previousElementSibling) {
                menuNumber++
                seekItem = seekItem.previousElementSibling
            }
            const menuItem = this.mainItems()[menuNumber]
            // The DOM index can run past mainItems() when a search entry is
            // present; guard so a stray click cannot throw.
            if (menuItem && menuItem.type === "dropdown") {
                const option = menuItem.content[itemNumber]
                if (!option?.disabled && option?.action) {
                    option.action(this.overview)
                    menuItem.open = false
                    menuItem.title = option.title
                    this.openedMenu = false
                    this.update()
                }
            }
            return false
        } else if (
            target.matches(
                "#fw-overview-menu li .fw-select-action input[type=checkbox]"
            )
        ) {
            event.preventDefault()
            event.stopImmediatePropagation()
            event.stopPropagation()
            // A toolbar dropdown menu item was clicked. We just need to
            // find out which one
            let menuNumber = 0
            let seekItem: Element | null = target.closest("li")
            while (seekItem?.previousElementSibling) {
                menuNumber++
                seekItem = seekItem.previousElementSibling
            }
            const menuItem = this.mainItems()[
                menuNumber
            ] as OverviewMenuSelectActionDropdownItem

            if (menuItem.checked === true) {
                menuItem.checked = false
                if (menuItem.uncheckAction) {
                    menuItem.uncheckAction(this.overview)
                }
            } else {
                menuItem.checked = true
                if (menuItem.checkAction) {
                    menuItem.checkAction(this.overview)
                }
            }
            return true
        } else if (
            target.matches("#fw-overview-menu li, #fw-overview-menu li *")
        ) {
            // A toolbar dropdown menu item was clicked. We just need to
            // find out which one
            let menuNumber = 0
            let seekItem: Element | null = target.closest("li")
            while (seekItem?.previousElementSibling) {
                menuNumber++
                seekItem = seekItem.previousElementSibling
            }
            const menuItem = this.mainItems()[menuNumber]
            // if it is a dropdown menu, open it. Otherwise execute an
            // associated action.
            if (
                ["dropdown", "select-action-dropdown"].includes(
                    menuItem.type || ""
                )
            ) {
                event.preventDefault()
                if (this.openedMenu === menuNumber) {
                    ;(
                        this.model.content[
                            this.openedMenu
                        ] as OverviewMenuDropdownItem
                    ).open = false
                    this.openedMenu = false
                } else {
                    if (this.openedMenu !== false) {
                        ;(
                            this.model.content[
                                this.openedMenu
                            ] as OverviewMenuDropdownItem
                        ).open = false
                    }
                    ;(menuItem as OverviewMenuDropdownItem).open = true
                    this.openedMenu = menuNumber
                }
                this.update()
            } else if (menuItem.action) {
                event.preventDefault()
                menuItem.action(this.overview)
                this.announceForScreenReader(gettext("Action completed"))
                if (this.openedMenu !== false) {
                    ;(
                        this.model.content[
                            this.openedMenu
                        ] as OverviewMenuDropdownItem
                    ).open = false
                    this.openedMenu = false
                }
                this.update()
            }
            return false
        } else if (this.openedMenu !== false) {
            ;(
                this.model.content[this.openedMenu] as OverviewMenuDropdownItem
            ).open = false
            this.openedMenu = false
            this.update()
        }
    }

    update(): void {
        if (!this.menuEl) {
            // page has not yet been loaded. abort
            return
        }
        const diff = this.dd.diff(this.menuEl, this.getMenuHTML())
        this.dd.apply(this.menuEl, diff)
        this.menuEl = document.getElementById("fw-overview-menu")
        if (this.searchEl) {
            const searchDiff = this.dd.diff(
                this.searchEl,
                this.getSearchListHTML()
            )
            this.dd.apply(this.searchEl, searchDiff)
            this.searchEl = document.getElementById("fw-overview-search")
        }
    }

    getMenuHTML(): string {
        return `<ul id="fw-overview-menu">${this.mainItems()
            .map(
                menuItem =>
                    `<li class="fw-overview-menu-item${menuItem.id ? ` ${menuItem.id}` : ""} fw-${menuItem.type}">${this.getMenuItemHTML(
                        menuItem
                    )}</li>`
            )
            .join("")}</ul>`
    }

    getSearchListHTML(): string {
        return `<ul id="fw-overview-search">${this.searchItems()
            .map(
                menuItem =>
                    `<li class="fw-overview-menu-item${menuItem.id ? ` ${menuItem.id}` : ""} fw-${menuItem.type}">${this.getMenuItemHTML(
                        menuItem
                    )}</li>`
            )
            .join("")}</ul>`
    }

    // Underline access keys
    getAccessKeyHTML(title: string, accessKey: string | undefined): string {
        if (!accessKey) {
            return escapeText(title)
        }
        const index = title.toLowerCase().indexOf(accessKey.toLowerCase())
        if (index === -1) {
            return escapeText(title)
        }
        return `${escapeText(title.substring(0, index))}<span class="fw-access-key">${escapeText(
            title.charAt(index)
        )}</span>${escapeText(title.substring(index + 1))}`
    }

    getMenuItemHTML(menuItem: OverviewMenuItem): string {
        let returnValue: string
        switch (menuItem.type) {
            case "dropdown":
                returnValue = this.getDropdownHTML(menuItem)
                break
            case "select-action-dropdown":
                returnValue = this.getSelectionActionDropdownHTML(menuItem)
                break
            case "text":
                returnValue = this.getTextHTML(menuItem)
                break
            case "button":
                returnValue = this.getButtonHTML(menuItem)
                break
            case "search":
                returnValue = this.getSearchHTML(menuItem)
                break
            default:
                returnValue = ""
                break
        }
        return returnValue
    }

    getSelectionActionDropdownHTML(
        menuItem: OverviewMenuSelectActionDropdownItem
    ): string {
        return `
        <div class="fw-select-action fw-button fw-light fw-large">
            <input type="checkbox" ${menuItem.checked ? "checked" : ""}>
            <span class="fw-select-action-dropdown"><i class="fa-solid fa-caret-down"></i></span>
        </div>
        ${this.getDropdownListHTML(menuItem)}
        `
    }

    getDropdownHTML(menuItem: OverviewMenuDropdownItem): string {
        const accessKey = menuItem.keys?.split("-")[1]
        return `
        <div class="dropdown fw-dropdown-menu"
          role="button"
          aria-haspopup="true"
          aria-expanded="${menuItem.open ? "true" : "false"}"
          tabindex="0"
          id="${menuItem.id}-button">
            <label id="${menuItem.id}-label">
                ${this.getAccessKeyHTML(
                    menuItem.title
                        ? menuItem.title
                        : menuItem.content.length
                          ? menuItem.content[0].title
                          : "",
                    accessKey
                )}
            </label>
            <span class="dropdown" aria-hidden="true">
                <i class="fa-solid fa-caret-down"></i>
            </span>
        </div>
        ${this.getDropdownListHTML(menuItem)}
        `
    }

    getDropdownListHTML(
        menuItem:
            OverviewMenuDropdownItem | OverviewMenuSelectActionDropdownItem
    ): string {
        if (menuItem.open) {
            return `<div class="fw-pulldown fw-left"
                        role="menu"
                        style="display: block;"
                        aria-labelledby="${menuItem.id}-button"
                        >
                <ul role="presentation">${menuItem.content
                    .map((menuOption, index) =>
                        this.getDropdownOptionHTML(menuOption, index)
                    )
                    .join("")}</ul></div>`
        } else {
            return ""
        }
    }

    getDropdownOptionHTML(
        menuOption: OverviewMenuDropdownOption,
        index: number
    ): string {
        const menuItem = this.model.content[
            this.openedMenu as number
        ] as OverviewMenuDropdownItem
        const isSelected = menuItem.selectedIndex === index
        return `
      <li role="none">
          <span class="fw-pulldown-item${isSelected ? " fw-selected" : ""}${menuOption.disabled ? " fw-disabled" : ""}"
                role="menuitem" tabindex="${menuOption.disabled ? "-1" : "0"}"${menuOption.disabled ? ' aria-disabled="true"' : ""}>
              ${escapeText(menuOption.title)}
          </span>
      </li>
      `
    }

    getButtonHTML(menuItem: OverviewMenuButtonItem): string {
        return `
        <button class="fw-button fw-light fw-large"
                title="${menuItem.title}"
                tabindex="0"
                role="menuitem">
            ${menuItem.title}
            ${menuItem.icon ? `<i class="fa-solid fa-${menuItem.icon}" aria-hidden="true"></i>` : ""}
        </button>`
    }

    announceForScreenReader(message: string): void {
        const announcement = document.createElement("div")
        announcement.setAttribute("aria-live", "polite")
        announcement.classList.add("sr-only") // CSS to visually hide but keep available to screen readers
        announcement.textContent = message
        document.body.appendChild(announcement)
        setTimeout(() => announcement.remove(), 1000)
    }

    getTextHTML(menuItem: OverviewMenuTextItem): string {
        const accessKey = menuItem.keys?.split("-")[1]
        return `
        <button class="fw-text-menu"
            title="${menuItem.title}${menuItem.keys ? ` (${menuItem.keys})` : ""}"
              >
              ${this.getAccessKeyHTML(menuItem.title || "", accessKey)}
        </button>`
    }

    getSearchHTML(menuItem: OverviewMenuSearchItem): string {
        const accessKey = menuItem.keys?.split("-")[1]
        return `
        <div class="fw-button fw-light fw-large fw-disabled fw-search-field-container">
            <label for="${menuItem.id}-input" class="fw-search-label">
                ${this.getAccessKeyHTML(menuItem.title || "", accessKey)}
            </label>
            <input type="search"
                class="fw-search-field"
                id="${menuItem.id}-input"
                aria-description="${gettext("Type to search")}"
                placeholder="${menuItem.placeholder || ""}"
                aria-label="${menuItem.title}"
                >
            ${menuItem.icon ? `<i class="fa-solid fa-${menuItem.icon}" aria-hidden="true"></i>` : ""}
        </div>`
    }

    destroy(): void {
        // Remove all event listeners
        document.body.removeEventListener("click", this.listeners.onclick)
        document.body.removeEventListener("input", this.listeners.oninput)
        document.body.removeEventListener("keydown", this.listeners.onKeydown)
        document.body.removeEventListener("focus", this.listeners.onFocus)

        // Clear references
        this.listeners = {}
        this.keyboardShortcuts.clear()
        this.menuEl = null
        this.searchEl = null
        this.openedMenu = false
    }
}
