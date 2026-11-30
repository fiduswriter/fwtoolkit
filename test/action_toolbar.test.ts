import {jest} from "@jest/globals"

import {ActionToolbar} from "../src/action_toolbar.js"
import type {ToolbarAction} from "../src/action_toolbar.js"
import {dispatchKeyboard} from "./helpers.js"

const action = (
    id: string,
    overrides: Partial<ToolbarAction> = {}
): ToolbarAction => ({
    id,
    label: id,
    onActivate: () => {},
    ...overrides
})

describe("ActionToolbar", () => {
    let toolbar: ActionToolbar | null

    beforeEach(() => {
        document.body.innerHTML = ""
        toolbar = null
    })

    afterEach(() => {
        toolbar?.destroy()
        document.body.innerHTML = ""
    })

    test("renders grouped native buttons, separators and pressed state", () => {
        toolbar = new ActionToolbar({
            label: "Document actions",
            actions: [
                action("bold", {
                    label: "Bold",
                    icon: "bold",
                    pressed: true,
                    group: "Text style"
                }),
                action("italic", {
                    label: "Italic",
                    icon: "italic",
                    group: "Text style",
                    separatorBefore: true
                }),
                action("insert", {
                    label: "Insert link",
                    icon: "link",
                    group: "Insert"
                })
            ]
        })
        document.body.appendChild(toolbar.element)

        expect(toolbar.element.getAttribute("role")).toBe("toolbar")
        expect(toolbar.element.getAttribute("aria-label")).toBe(
            "Document actions"
        )
        expect(toolbar.element.getAttribute("aria-orientation")).toBe(
            "horizontal"
        )
        expect(toolbar.element.querySelectorAll("[role='group']")).toHaveLength(
            2
        )
        expect(
            toolbar.element.querySelectorAll("[role='separator']")
        ).toHaveLength(1)
        expect(toolbar.element.querySelectorAll("button")).toHaveLength(3)
        expect(
            toolbar.getActionElement("bold")?.getAttribute("aria-pressed")
        ).toBe("true")
        expect(
            toolbar.getActionElement("insert")?.hasAttribute("aria-pressed")
        ).toBe(false)
        expect(
            toolbar
                .getActionElement("bold")
                ?.querySelector("i")
                ?.getAttribute("aria-hidden")
        ).toBe("true")
        expect(
            document.head.querySelector("link[href$='action_toolbar.css']")
        ).not.toBeNull()
    })

    test("reuses DOM identity and focus for actions that remain visible", () => {
        toolbar = new ActionToolbar({
            actions: [action("one"), action("two"), action("three")]
        })
        document.body.appendChild(toolbar.element)
        const two = toolbar.getActionElement("two")!
        two.focus()

        toolbar.setActions([action("three"), action("two"), action("one")])

        expect(toolbar.getActionElement("two")).toBe(two)
        expect(document.activeElement).toBe(two)
        expect(
            Array.from(toolbar.element.querySelectorAll("button")).map(
                button => button.dataset.actionId
            )
        ).toEqual(["three", "two", "one"])
    })

    test("updates state and callbacks in place without running stale actions", () => {
        const oldCallback = jest.fn()
        const newCallback = jest.fn()
        toolbar = new ActionToolbar({
            actions: [action("save", {onActivate: oldCallback})]
        })
        document.body.appendChild(toolbar.element)
        const button = toolbar.getActionElement("save")!

        expect(
            toolbar.update("save", {
                label: "Save now",
                pressed: true,
                onActivate: newCallback
            })
        ).toBe(true)
        expect(toolbar.getActionElement("save")).toBe(button)
        expect(button.textContent).toContain("Save now")
        expect(button.getAttribute("aria-pressed")).toBe("true")
        button.click()
        expect(oldCallback).not.toHaveBeenCalled()
        expect(newCallback).toHaveBeenCalledTimes(1)
        expect(toolbar.update("missing", {disabled: true})).toBe(false)
    })

    test("never executes disabled actions, including synthetic clicks", () => {
        const callback = jest.fn()
        toolbar = new ActionToolbar({
            actions: [
                action("disabled", {disabled: true, onActivate: callback})
            ]
        })
        document.body.appendChild(toolbar.element)
        const button = toolbar.getActionElement("disabled")!

        button.click()
        button.dispatchEvent(new MouseEvent("click", {bubbles: true}))
        expect(callback).not.toHaveBeenCalled()

        toolbar.update("disabled", {disabled: false})
        button.click()
        expect(callback).toHaveBeenCalledTimes(1)
    })

    test("supports arrow, Home and End keyboard navigation", () => {
        toolbar = new ActionToolbar({
            actions: [
                action("one"),
                action("skip", {disabled: true}),
                action("two"),
                action("three")
            ]
        })
        document.body.appendChild(toolbar.element)
        const one = toolbar.getActionElement("one")!
        const two = toolbar.getActionElement("two")!
        const three = toolbar.getActionElement("three")!
        one.focus()

        expect(dispatchKeyboard(one, "ArrowRight").defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(two)
        dispatchKeyboard(two, "End")
        expect(document.activeElement).toBe(three)
        dispatchKeyboard(three, "Home")
        expect(document.activeElement).toBe(one)
        dispatchKeyboard(one, "ArrowLeft")
        expect(document.activeElement).toBe(three)
    })

    test("treats labels, tooltips, groups and icon names as inert data", () => {
        toolbar = new ActionToolbar({
            actions: [
                action("hostile", {
                    label: '<img src=x onerror="window.__toolbarXss=1">',
                    tooltip: '" onmouseover="window.__toolbarXss=1',
                    group: "<script>window.__toolbarXss=1</script>",
                    icon: 'x"><img src=x onerror="window.__toolbarXss=1">'
                })
            ]
        })
        document.body.appendChild(toolbar.element)
        const button = toolbar.getActionElement("hostile")!

        expect(toolbar.element.querySelector("img, script")).toBeNull()
        expect(button.textContent).toContain(
            '<img src=x onerror="window.__toolbarXss=1">'
        )
        expect(button.getAttribute("onmouseover")).toBeNull()
        expect(button.title).toContain('" onmouseover="')
        expect(button.querySelector("i")?.hidden).toBe(true)
        expect(
            (window as Window & {__toolbarXss?: number}).__toolbarXss
        ).toBeUndefined()
    })

    test("renders an empty toolbar and destroys idempotently", () => {
        const callback = jest.fn()
        toolbar = new ActionToolbar({
            actions: [action("one", {onActivate: callback})]
        })
        document.body.appendChild(toolbar.element)
        const button = toolbar.getActionElement("one")!
        toolbar.setActions([])
        expect(toolbar.element.children).toHaveLength(0)

        toolbar.setActions([action("one", {onActivate: callback})])
        const connectedButton = toolbar.getActionElement("one")!
        toolbar.destroy()
        toolbar.destroy()
        connectedButton.click()
        expect(callback).not.toHaveBeenCalled()
        expect(toolbar.element.isConnected).toBe(false)
        expect(toolbar.update("one", {label: "late"})).toBe(false)
        expect(button.isConnected).toBe(false)
    })

    test("rejects duplicate or inaccessible action definitions", () => {
        expect(
            () =>
                new ActionToolbar({
                    actions: [action("same"), action("same")]
                })
        ).toThrow(/unique/)
        expect(
            () =>
                new ActionToolbar({
                    actions: [action("empty", {label: "   "})]
                })
        ).toThrow(/label/)
    })
})
