import {jest} from "@jest/globals"

import {Dialog} from "../src/dialog.js"
import {NavigationDrawer} from "../src/navigation_drawer.js"
import {dispatchKeyboard, pressTab} from "./helpers.js"

const installMatchMedia = () => {
    const original = Object.getOwnPropertyDescriptor(window, "matchMedia")
    const listeners = new Set<(event: MediaQueryListEvent) => void>()
    let matches = false
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: jest.fn((query: string) => {
            const media = {
                get matches() {
                    return matches
                },
                media: query,
                onchange: null,
                addEventListener: (
                    _type: string,
                    listener: (event: MediaQueryListEvent) => void
                ) => listeners.add(listener),
                removeEventListener: (
                    _type: string,
                    listener: (event: MediaQueryListEvent) => void
                ) => listeners.delete(listener),
                addListener: (listener: (event: MediaQueryListEvent) => void) =>
                    listeners.add(listener),
                removeListener: (
                    listener: (event: MediaQueryListEvent) => void
                ) => listeners.delete(listener),
                dispatchEvent: () => true
            }
            return media as unknown as MediaQueryList
        })
    })
    return {
        setMatches(value: boolean) {
            matches = value
            const event = {
                matches,
                media: "(max-width: 900px)"
            } as MediaQueryListEvent
            listeners.forEach(listener => listener(event))
        },
        restore() {
            if (original) {
                Object.defineProperty(window, "matchMedia", original)
            } else {
                delete (window as unknown as {matchMedia?: unknown}).matchMedia
            }
        }
    }
}

const createdDrawers: NavigationDrawer[] = []

const createDrawer = (
    options: Partial<ConstructorParameters<typeof NavigationDrawer>[0]> = {}
) => {
    const trigger = document.createElement("button")
    trigger.textContent = "Open navigation"
    document.body.append(trigger)
    trigger.focus()
    const page = document.createElement("div")
    page.setAttribute("aria-hidden", "false")
    const outside = document.createElement("button")
    outside.textContent = "Outside"
    page.append(outside)
    document.body.append(page)
    const content = document.createElement("div")
    const first = document.createElement("button")
    first.textContent = "First destination"
    const input = document.createElement("input")
    input.setAttribute("aria-label", "Destination search")
    content.append(first, input)
    const footer = document.createElement("div")
    const last = document.createElement("button")
    last.textContent = "Last destination"
    footer.append(last)
    const drawer = new NavigationDrawer({
        header: "Navigation",
        content,
        footer,
        modal: true,
        ...options
    })
    createdDrawers.push(drawer)
    return {drawer, trigger, page, outside, first, input, last}
}

describe("NavigationDrawer", () => {
    let dialogs: Dialog[]
    let media: ReturnType<typeof installMatchMedia>

    beforeEach(() => {
        document.body.innerHTML = ""
        createdDrawers.length = 0
        dialogs = []
        media = installMatchMedia()
    })

    afterEach(() => {
        dialogs.reverse().forEach(dialog => dialog.close())
        createdDrawers.reverse().forEach(drawer => drawer.destroy())
        media.restore()
        document.body.innerHTML = ""
    })

    test("exposes stable elements and open/close state across reopen", () => {
        const onOpenChange = jest.fn()
        const {drawer} = createDrawer({id: "navigation", onOpenChange})
        const element = drawer.element
        const panel = drawer.panelElement
        expect(element.hidden).toBe(true)
        expect(element.parentElement).toBe(document.body)
        expect(panel.getAttribute("role")).toBe("dialog")
        expect(panel.getAttribute("aria-labelledby")).toBe("navigation-title")
        expect(document.getElementById("navigation-title")?.textContent).toBe(
            "Navigation"
        )
        expect(drawer.closeButton.getAttribute("aria-label")).toBe("Close")
        expect(drawer.isOpen()).toBe(false)

        drawer.open()
        expect(drawer.isOpen()).toBe(true)
        expect(element.hidden).toBe(false)
        expect(drawer.panelElement.getAttribute("aria-modal")).toBe("true")
        drawer.setOpen(true)
        expect(onOpenChange).toHaveBeenCalledTimes(1)
        expect(onOpenChange).toHaveBeenLastCalledWith({open: true, modal: true})
        drawer.close()
        expect(drawer.isOpen()).toBe(false)
        expect(element.hidden).toBe(true)
        drawer.open()
        expect(drawer.element).toBe(element)
        expect(drawer.panelElement).toBe(panel)
        expect(drawer.element.hidden).toBe(false)
    })

    test("renders a full-screen panel when asked for", () => {
        const {drawer} = createDrawer({fullScreen: true})
        expect(drawer.element.dataset.fullScreen).toBe("true")
    })

    test("renders a bottom sheet when asked for", () => {
        const {drawer} = createDrawer({layout: "bottom"})
        expect(drawer.element.dataset.panelLayout).toBe("bottom")
        // The responsive layout keeps its own attribute.
        expect(["overlay", "side"]).toContain(drawer.element.dataset.layout)
    })

    test("exposes a back button", () => {
        const {drawer} = createDrawer()
        expect(drawer.backButton.getAttribute("aria-label")).toBe("Back")
        expect(drawer.backButton.hidden).toBe(true)
    })

    test("moves focus into a modal drawer, contains Tab and restores the trigger", () => {
        const {drawer, trigger, page, last} = createDrawer()
        drawer.open()
        expect(document.activeElement).toBe(drawer.closeButton)
        expect(page.hasAttribute("inert")).toBe(true)
        expect(page.getAttribute("aria-hidden")).toBe("true")
        expect(drawer.element.hasAttribute("inert")).toBe(false)
        expect(drawer.element.hasAttribute("aria-hidden")).toBe(false)

        last.focus()
        expect(pressTab().defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(drawer.closeButton)
        expect(pressTab(undefined, true).defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(last)

        drawer.close()
        expect(document.activeElement).toBe(trigger)
        expect(page.hasAttribute("inert")).toBe(false)
        expect(page.getAttribute("aria-hidden")).toBe("false")
        expect(drawer.panelElement.hasAttribute("aria-modal")).toBe(false)
    })

    test("supports a nested layout container while hiding the rest of the page", () => {
        const container = document.createElement("div")
        const sibling = document.createElement("button")
        sibling.textContent = "Layout sibling"
        container.append(sibling)
        document.body.append(container)
        const {drawer, page} = createDrawer({container})
        drawer.open()
        expect(container.hasAttribute("inert")).toBe(false)
        expect(drawer.element.hasAttribute("inert")).toBe(false)
        expect(sibling.hasAttribute("inert")).toBe(true)
        expect(sibling.getAttribute("aria-hidden")).toBe("true")
        expect(page.hasAttribute("inert")).toBe(true)
        drawer.close()
        expect(sibling.hasAttribute("inert")).toBe(false)
        expect(sibling.hasAttribute("aria-hidden")).toBe(false)
        expect(page.hasAttribute("inert")).toBe(false)
    })

    test("honors custom initial focus and disabled focus restoration", () => {
        const {drawer, trigger, input} = createDrawer({initialFocus: "input"})
        drawer.open()
        expect(document.activeElement).toBe(input)
        drawer.close()
        expect(document.activeElement).toBe(trigger)

        const second = createDrawer({restoreFocus: false})
        second.drawer.open()
        second.drawer.close()
        expect(document.activeElement).not.toBe(second.trigger)
    })

    test("does not trap focus or hide the background in non-modal mode", () => {
        const {drawer, page, outside} = createDrawer({modal: false})
        drawer.open()
        expect(drawer.isModal()).toBe(false)
        expect(drawer.panelElement.hasAttribute("aria-modal")).toBe(false)
        expect(page.hasAttribute("inert")).toBe(false)
        expect(page.getAttribute("aria-hidden")).toBe("false")
        expect(drawer.element.dataset.modal).toBe("false")
        outside.focus()
        expect(document.activeElement).toBe(outside)
        expect(pressTab().defaultPrevented).toBe(false)
        drawer.setModalBehavior(true)
        expect(drawer.isModal()).toBe(true)
        expect(page.hasAttribute("inert")).toBe(true)
        expect(drawer.panelElement.getAttribute("aria-modal")).toBe("true")
        drawer.setModalBehavior(false)
        expect(page.hasAttribute("inert")).toBe(false)
        expect(page.getAttribute("aria-hidden")).toBe("false")
    })

    test("applies Escape and backdrop close policies only when blocking", () => {
        const {drawer} = createDrawer({
            closeOnEscape: false,
            closeOnBackdrop: false
        })
        drawer.open()
        dispatchKeyboard(document.activeElement!, "Escape")
        drawer.element
            .querySelector<HTMLElement>(".fw-navigation-drawer-backdrop")!
            .dispatchEvent(new MouseEvent("click", {bubbles: true}))
        expect(drawer.isOpen()).toBe(true)
        drawer.closeButton.click()
        expect(drawer.isOpen()).toBe(false)

        const enabled = createDrawer()
        enabled.drawer.open()
        dispatchKeyboard(document.activeElement!, "Escape")
        expect(enabled.drawer.isOpen()).toBe(false)
        enabled.drawer.open()
        enabled.drawer.element
            .querySelector<HTMLElement>(".fw-navigation-drawer-backdrop")!
            .dispatchEvent(new MouseEvent("click", {bubbles: true}))
        expect(enabled.drawer.isOpen()).toBe(false)

        const nonModal = createDrawer({modal: false})
        nonModal.drawer.open()
        nonModal.drawer.element
            .querySelector<HTMLElement>(".fw-navigation-drawer-backdrop")!
            .dispatchEvent(new MouseEvent("click", {bubbles: true}))
        expect(nonModal.drawer.isOpen()).toBe(true)
        dispatchKeyboard(document.activeElement!, "Escape")
        expect(nonModal.drawer.isOpen()).toBe(false)
    })

    test("keeps the drawer open when Escape closes a nested real Dialog", () => {
        const {drawer, trigger} = createDrawer()
        drawer.open()
        const dialog = new Dialog({
            title: "Nested dialog",
            body: '<button id="nested-action">Nested action</button>',
            buttons: [{type: "close"}]
        })
        dialogs.push(dialog)
        dialog.open()
        expect(drawer.element.hasAttribute("inert")).toBe(true)
        expect(drawer.element.getAttribute("aria-hidden")).toBe("true")
        expect(
            document.querySelector(".fw-dialog")?.hasAttribute("inert")
        ).toBe(false)
        dispatchKeyboard(document.activeElement!, "Escape")
        expect(document.querySelector(".fw-dialog")).toBeNull()
        expect(drawer.isOpen()).toBe(true)
        expect(drawer.element.hasAttribute("inert")).toBe(false)
        expect(document.activeElement).toBe(drawer.closeButton)
        expect(document.body.hasAttribute("inert")).toBe(false)

        dispatchKeyboard(document.activeElement!, "Escape")
        expect(drawer.isOpen()).toBe(false)
        expect(document.activeElement).toBe(trigger)
    })

    test("supports nested modal drawers without hiding either panel", () => {
        const {drawer: outer} = createDrawer()
        const {drawer: inner} = createDrawer()
        outer.open()
        outer.closeButton.focus()
        inner.open()
        expect(outer.element.hasAttribute("inert")).toBe(true)
        expect(outer.element.getAttribute("aria-hidden")).toBe("true")
        expect(inner.element.hasAttribute("inert")).toBe(false)
        dispatchKeyboard(document.activeElement!, "Escape")
        expect(inner.isOpen()).toBe(false)
        expect(outer.isOpen()).toBe(true)
        expect(document.activeElement).toBe(outer.closeButton)
        expect(document.body.hasAttribute("inert")).toBe(false)
    })

    test("defers a lower drawer modality change until a nested dialog closes", () => {
        const {drawer, page} = createDrawer()
        drawer.open()
        const dialog = new Dialog({
            title: "Temporary modal",
            body: "<p>Close this dialog to release the drawer.</p>",
            buttons: [{type: "close"}]
        })
        dialogs.push(dialog)
        dialog.open()
        drawer.setModalBehavior(false)
        expect(page.hasAttribute("inert")).toBe(true)
        expect(drawer.panelElement.hasAttribute("aria-modal")).toBe(false)
        dispatchKeyboard(document.activeElement!, "Escape")
        expect(document.querySelector(".fw-dialog")).toBeNull()
        expect(drawer.isOpen()).toBe(true)
        expect(drawer.isModal()).toBe(false)
        expect(drawer.element.hasAttribute("inert")).toBe(false)
        expect(page.hasAttribute("inert")).toBe(false)
        expect(document.activeElement).toBe(drawer.closeButton)
    })

    test("resynchronizes deferred modality when a nested dialog does not restore focus", () => {
        const {drawer, page, outside} = createDrawer()
        drawer.open()
        const dialog = new Dialog({
            title: "Temporary modal",
            body: "<p>Close this dialog to release the drawer.</p>",
            buttons: [{type: "close"}],
            restoreActiveElement: false
        })
        dialogs.push(dialog)
        dialog.open()
        drawer.setModalBehavior(false)
        expect(page.hasAttribute("inert")).toBe(true)
        dialog.close()
        expect(document.querySelector(".fw-dialog")).toBeNull()
        expect(drawer.isOpen()).toBe(true)
        expect(drawer.isModal()).toBe(false)
        expect(drawer.element.hasAttribute("inert")).toBe(false)
        expect(page.hasAttribute("inert")).toBe(false)
        outside.focus()
        expect(document.activeElement).toBe(outside)
    })

    test("supports initialOpen and validates the breakpoint", () => {
        const {drawer, trigger} = createDrawer({initialOpen: true})
        expect(drawer.isOpen()).toBe(true)
        expect(document.activeElement).toBe(drawer.closeButton)
        drawer.close()
        expect(document.activeElement).toBe(trigger)
        expect(() => createDrawer({breakpoint: -1})).toThrow(
            "breakpoint must be a non-negative number"
        )
    })

    test("auto modality responds to the breakpoint and restores background state", () => {
        const {drawer, page} = createDrawer({modal: "auto", breakpoint: 900})
        expect(drawer.element.dataset.layout).toBe("side")
        drawer.open()
        expect(drawer.isModal()).toBe(false)
        expect(drawer.element.dataset.modal).toBe("false")
        expect(page.hasAttribute("inert")).toBe(false)

        media.setMatches(true)
        expect(drawer.element.dataset.layout).toBe("overlay")
        expect(drawer.element.dataset.modal).toBe("true")
        expect(drawer.panelElement.getAttribute("aria-modal")).toBe("true")
        expect(page.hasAttribute("inert")).toBe(true)
        expect(page.getAttribute("aria-hidden")).toBe("true")

        media.setMatches(false)
        expect(drawer.element.dataset.layout).toBe("side")
        expect(drawer.isModal()).toBe(false)
        expect(page.hasAttribute("inert")).toBe(false)
        expect(page.getAttribute("aria-hidden")).toBe("false")
        expect(drawer.panelElement.hasAttribute("aria-modal")).toBe(false)
    })

    test("uses an aria-label instead of a dangling title reference without a header", () => {
        const {drawer} = createDrawer({header: "", label: "Site menu"})
        expect(drawer.panelElement.getAttribute("aria-label")).toBe("Site menu")
        expect(drawer.panelElement.hasAttribute("aria-labelledby")).toBe(false)
    })

    test("escapes hostile header text and loads its stylesheet", () => {
        const hostile = '"><img src=x onerror="alert(1)">'
        const {drawer} = createDrawer({header: hostile})
        expect(drawer.element.querySelector("img")).toBeNull()
        expect(drawer.panelElement.getAttribute("aria-labelledby")).toBeTruthy()
        expect(
            document.getElementById(
                drawer.panelElement.getAttribute("aria-labelledby")!
            )?.textContent
        ).toBe(hostile)
        expect(
            document.head.querySelector(
                'link[href="css/fwtoolkit/navigation_drawer.css"]'
            )
        ).not.toBeNull()
    })

    test("destroy closes, restores focus, removes DOM and is idempotent", () => {
        const onOpenChange = jest.fn()
        const {drawer, trigger} = createDrawer({onOpenChange})
        const element = drawer.element
        drawer.open()
        drawer.destroy()
        expect(drawer.isOpen()).toBe(false)
        expect(document.activeElement).toBe(trigger)
        expect(element.isConnected).toBe(false)
        expect(onOpenChange).toHaveBeenLastCalledWith({
            open: false,
            modal: true
        })
        drawer.destroy()
        drawer.open()
        dispatchKeyboard(document.activeElement!, "Escape")
        expect(onOpenChange).toHaveBeenCalledTimes(2)
    })
})
