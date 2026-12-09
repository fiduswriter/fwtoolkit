import {jest} from "@jest/globals"

import {FocusScope, getFocusableElements} from "../src/focus.js"
import {
    activateWithKeyboard,
    dispatchKeyboard,
    flushAsync,
    focus,
    pressTab
} from "./helpers.js"

const createButton = (parent: HTMLElement, text: string): HTMLButtonElement => {
    const button = document.createElement("button")
    button.textContent = text
    parent.appendChild(button)
    return button
}

describe("FocusScope", () => {
    let scopes: FocusScope[]

    const createScope = (
        element: HTMLElement,
        options: Omit<
            ConstructorParameters<typeof FocusScope>[0],
            "element"
        > = {}
    ): FocusScope => {
        const scope = new FocusScope({element, ...options})
        scopes.push(scope)
        return scope
    }

    beforeEach(() => {
        document.body.innerHTML = ""
        scopes = []
    })

    afterEach(() => {
        scopes.reverse().forEach(scope => scope.destroy())
        document.body.innerHTML = ""
    })

    test("filters disabled, hidden and negative-tabindex controls", () => {
        const root = document.createElement("div")
        const visible = createButton(root, "Visible")
        const disabled = createButton(root, "Disabled")
        disabled.disabled = true
        const hidden = createButton(root, "Hidden")
        hidden.hidden = true
        const negative = createButton(root, "Programmatic only")
        negative.tabIndex = -1
        const editor = document.createElement("div")
        editor.contentEditable = "true"
        editor.tabIndex = 0
        root.appendChild(editor)
        document.body.appendChild(root)

        expect(getFocusableElements(root)).toEqual([visible, editor])
    })

    test("focuses the requested target and restores the invoker", () => {
        const invoker = createButton(document.body, "Open")
        const root = document.createElement("div")
        const input = document.createElement("input")
        const submit = createButton(root, "Submit")
        root.append(input, submit)
        document.body.appendChild(root)
        focus(invoker)

        const scope = createScope(root, {initialFocus: input})
        scope.activate()

        expect(document.activeElement).toBe(input)
        scope.deactivate()
        expect(document.activeElement).toBe(invoker)
    })

    test("uses the root as a programmatic focus fallback", () => {
        const root = document.createElement("div")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})

        scope.activate()
        expect(root.tabIndex).toBe(-1)
        expect(document.activeElement).toBe(root)
        expect(pressTab().defaultPrevented).toBe(true)

        scope.deactivate()
        expect(root.hasAttribute("tabindex")).toBe(false)
    })

    test("wraps Tab and Shift-Tab in both directions", () => {
        const root = document.createElement("div")
        const first = createButton(root, "First")
        const last = createButton(root, "Last")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})
        scope.activate()
        focus(last)

        expect(pressTab().defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(first)
        expect(pressTab(root, true).defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(last)
    })

    test("recalculates the tab order after controls change", () => {
        const root = document.createElement("div")
        const first = createButton(root, "First")
        createButton(root, "Middle")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})
        scope.activate()

        const added = createButton(root, "Added later")
        first.remove()
        focus(added)
        expect(pressTab().defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(root.querySelector("button"))
    })

    test("redirects programmatic focus that leaves a modal scope", () => {
        const outside = createButton(document.body, "Outside")
        const root = document.createElement("div")
        const inside = createButton(root, "Inside")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})
        scope.activate()

        focus(outside)
        expect(document.activeElement).toBe(inside)
    })

    test("does not trap focus in a non-modal scope", () => {
        const outside = createButton(document.body, "Outside")
        const root = document.createElement("div")
        createButton(root, "Inside")
        document.body.appendChild(root)
        focus(outside)
        const scope = createScope(root)
        scope.activate()

        expect(pressTab().defaultPrevented).toBe(false)
        focus(outside)
        expect(document.activeElement).toBe(outside)
    })

    test("hides modal background content and restores its prior state", () => {
        const background = document.createElement("main")
        background.setAttribute("aria-hidden", "false")
        const alreadyInert = document.createElement("aside")
        alreadyInert.setAttribute("inert", "")
        background.append(alreadyInert)
        document.body.appendChild(background)
        const root = document.createElement("div")
        createButton(root, "Inside")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})

        scope.activate()
        expect(background.getAttribute("aria-hidden")).toBe("true")
        expect(background.hasAttribute("inert")).toBe(true)

        scope.deactivate()
        expect(background.getAttribute("aria-hidden")).toBe("false")
        expect(background.hasAttribute("inert")).toBe(false)
        expect(alreadyInert.hasAttribute("inert")).toBe(true)
    })

    test("releases the background when a modal element leaves the DOM", async () => {
        const background = document.createElement("main")
        document.body.appendChild(background)
        const root = document.createElement("div")
        createButton(root, "Inside")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})

        scope.activate()
        expect(background.hasAttribute("inert")).toBe(true)

        // An SPA re-rendering into a reused body clears the page content
        // without closing open dialogs. The disconnected scope must not keep
        // the freshly rendered page inert.
        root.remove()
        background.replaceChildren()
        const rerendered = document.createElement("section")
        createButton(rerendered, "New page")
        document.body.appendChild(rerendered)
        await flushAsync()

        expect(background.hasAttribute("inert")).toBe(false)
        expect(background.hasAttribute("aria-hidden")).toBe(false)
        expect(rerendered.hasAttribute("inert")).toBe(false)
    })

    test("keeps only the nested top scope interactive", async () => {
        const invoker = createButton(document.body, "Open")
        const parent = document.createElement("div")
        const parentButton = createButton(parent, "Parent")
        document.body.appendChild(parent)
        const parentScope = createScope(parent, {modal: true})
        focus(invoker)
        parentScope.activate()

        const child = document.createElement("div")
        const childButton = createButton(child, "Child")
        document.body.appendChild(child)
        await flushAsync()
        expect(child.hasAttribute("inert")).toBe(true)
        const childScope = createScope(child, {modal: true})
        childScope.activate()

        expect(child.hasAttribute("inert")).toBe(false)
        expect(document.activeElement).toBe(childButton)
        expect(parent.hasAttribute("inert")).toBe(true)
        expect(pressTab(childButton).defaultPrevented).toBe(true)
        childScope.deactivate()
        expect(parent.hasAttribute("inert")).toBe(false)
        expect(document.activeElement).toBe(parentButton)

        parentScope.deactivate()
        expect(document.activeElement).toBe(invoker)
    })

    test("isolates siblings when a nested scope lives inside its parent", () => {
        const invoker = createButton(document.body, "Open")
        const parent = document.createElement("div")
        const parentButton = createButton(parent, "Parent")
        document.body.appendChild(parent)
        const parentScope = createScope(parent, {modal: true})
        focus(invoker)
        parentScope.activate()

        const child = document.createElement("div")
        const childButton = createButton(child, "Child")
        parent.appendChild(child)
        const childScope = createScope(child, {modal: true})
        childScope.activate()

        expect(parent.hasAttribute("inert")).toBe(false)
        expect(parentButton.hasAttribute("inert")).toBe(true)
        expect(childButton.closest("[inert]")).toBeNull()

        childScope.deactivate()
        expect(parentButton.hasAttribute("inert")).toBe(false)
        expect(document.activeElement).toBe(parentButton)
        parentScope.deactivate()
        expect(document.activeElement).toBe(invoker)
    })

    test("allows host-provided portal elements outside the scope", async () => {
        const background = document.createElement("main")
        document.body.appendChild(background)
        const root = document.createElement("div")
        createButton(root, "Inside")
        document.body.appendChild(root)
        const scope = createScope(root, {
            modal: true,
            getPortals: () =>
                document.querySelector<HTMLElement>("#portal")
                    ? [document.querySelector<HTMLElement>("#portal")!]
                    : []
        })
        scope.activate()

        const portal = document.createElement("div")
        portal.id = "portal"
        document.body.appendChild(portal)
        await flushAsync()

        expect(background.hasAttribute("inert")).toBe(true)
        expect(portal.hasAttribute("inert")).toBe(false)
    })

    test("leaves a host-owned modal layer interactive over a modal scope", async () => {
        // The Nextcloud file picker / WordPress media library append a modal
        // straight to <body>. They are not part of any FocusScope, so the
        // modal-background sweep used to mark them inert and no row inside
        // them could be clicked.
        const background = document.createElement("main")
        document.body.appendChild(background)
        const root = document.createElement("div")
        createButton(root, "Inside")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})
        scope.activate()

        const hostModal = document.createElement("div")
        hostModal.setAttribute("role", "dialog")
        hostModal.setAttribute("aria-modal", "true")
        const hostButton = createButton(hostModal, "Pick")
        document.body.appendChild(hostModal)
        await flushAsync()

        expect(background.hasAttribute("inert")).toBe(true)
        expect(hostModal.hasAttribute("inert")).toBe(false)
        expect(hostButton.closest("[inert]")).toBeNull()
    })

    test("leaves a wrapper element that contains a foreign modal interactive", async () => {
        // Nextcloud's file picker appends a bare <div> wrapper to <body> and
        // nests the role="dialog" modal inside it, so the *wrapper* is what the
        // sweep sees; exempting it keeps the picker clickable.
        const root = document.createElement("div")
        createButton(root, "Inside")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})
        scope.activate()

        const wrapper = document.createElement("div")
        const hostModal = document.createElement("div")
        hostModal.setAttribute("role", "dialog")
        hostModal.setAttribute("aria-modal", "true")
        const hostButton = createButton(hostModal, "Pick")
        wrapper.appendChild(hostModal)
        document.body.appendChild(wrapper)
        await flushAsync()

        expect(wrapper.hasAttribute("inert")).toBe(false)
        expect(hostButton.closest("[inert]")).toBeNull()
    })

    test("does not steal focus that moves into a foreign modal layer", () => {
        // The Nextcloud file picker is a modal outside our FocusScope. Once it
        // is no longer inert the user clicks into it; the trap in onFocusIn must
        // not yank focus back to our dialog, or the host picker cannot work.
        const root = document.createElement("div")
        createButton(root, "Inside")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})
        scope.activate()

        const hostModal = document.createElement("div")
        hostModal.setAttribute("role", "dialog")
        hostModal.setAttribute("aria-modal", "true")
        const hostButton = createButton(hostModal, "Pick")
        document.body.appendChild(hostModal)

        focus(hostButton)
        expect(document.activeElement).toBe(hostButton)
    })

    test("protect/unprotect keep an unregistered layer interactive", async () => {
        const background = document.createElement("main")
        document.body.appendChild(background)
        const root = document.createElement("div")
        createButton(root, "Inside")
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})
        scope.activate()

        const layer = document.createElement("div")
        document.body.appendChild(layer)
        await flushAsync()
        expect(layer.hasAttribute("inert")).toBe(true)

        FocusScope.protect(layer)
        expect(layer.hasAttribute("inert")).toBe(false)

        FocusScope.unprotect(layer)
        expect(layer.hasAttribute("inert")).toBe(true)
    })

    test("supports keyboard activation and repeated lifecycle calls", () => {
        const invoker = createButton(document.body, "Open")
        const root = document.createElement("div")
        const action = createButton(root, "Action")
        const clicks = jest.fn()
        action.addEventListener("click", clicks)
        document.body.appendChild(root)
        const scope = createScope(root, {modal: true})
        focus(invoker)

        scope.activate()
        scope.activate()
        activateWithKeyboard(action)
        expect(clicks).toHaveBeenCalledTimes(1)
        scope.deactivate()
        scope.deactivate()
        expect(document.activeElement).toBe(invoker)

        focus(action)
        expect(dispatchKeyboard(action, "Tab").defaultPrevented).toBe(false)
    })

    test("can disable focus restoration", () => {
        const invoker = createButton(document.body, "Open")
        const root = document.createElement("div")
        const inside = createButton(root, "Inside")
        document.body.appendChild(root)
        focus(invoker)
        const scope = createScope(root, {modal: true, restoreFocus: false})

        scope.activate()
        scope.deactivate()
        expect(document.activeElement).toBe(inside)
    })
})

describe("FocusScope modal sweep with in-modal portal triggers", () => {
    let scopes: FocusScope[]

    const createScope = (
        element: HTMLElement,
        options: Omit<
            ConstructorParameters<typeof FocusScope>[0],
            "element"
        > = {}
    ): FocusScope => {
        const scope = new FocusScope({element, ...options})
        scopes.push(scope)
        return scope
    }

    beforeEach(() => {
        document.body.innerHTML = ""
        scopes = []
    })

    afterEach(() => {
        scopes.reverse().forEach(scope => scope.destroy())
        document.body.innerHTML = ""
    })

    test("does not inert modal content around a portal trigger inside the root", async () => {
        // Dialogs with InfoRow tooltips carry `.fw-wtooltip` triggers inside
        // the modal. The sweep must not recurse into the modal root just
        // because a protected portal trigger lives there.
        const root = document.createElement("div")
        root.innerHTML = `<table><tbody>
            <tr id="row-with-tooltip"><td><h4 class="fw-wtooltip">Label<span class="fw-tooltip" role="tooltip">Help</span></h4></td></tr>
            <tr id="plain-row"><td>Field</td></tr>
        </tbody></table>`
        document.body.appendChild(root)
        const trigger = root.querySelector(".fw-wtooltip") as HTMLElement
        const scope = createScope(root, {
            modal: true,
            getPortals: () => [trigger]
        })
        scope.activate()

        // A late mutation (a form adding rows after open) re-triggers the
        // sweep via the shared MutationObserver.
        const tbody = root.querySelector("tbody")!
        const lateRow = document.createElement("tr")
        lateRow.id = "late-row"
        lateRow.innerHTML = "<td>Late field</td>"
        tbody.appendChild(lateRow)
        await flushAsync()

        expect(
            document.getElementById("plain-row")!.hasAttribute("inert")
        ).toBe(false)
        expect(lateRow.hasAttribute("inert")).toBe(false)
        expect(root.hasAttribute("inert")).toBe(false)
    })

    test("protects a tooltip text portaled to document.body", async () => {
        const root = document.createElement("div")
        createButton(root, "Inside")
        document.body.appendChild(root)
        const tooltip = document.createElement("span")
        tooltip.className = "fw-tooltip"
        document.body.appendChild(tooltip)
        const scope = createScope(root, {
            modal: true,
            getPortals: () => [tooltip]
        })
        scope.activate()
        await flushAsync()

        expect(tooltip.hasAttribute("inert")).toBe(false)
    })
})
