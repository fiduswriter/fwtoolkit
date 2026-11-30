import {jest} from "@jest/globals"

import {ApplicationMenuController} from "../src/application_menu_controller.js"
import type {ApplicationMenuItem} from "../src/application_menu_controller.js"
import {dispatchKeyboard} from "./helpers.js"

const item = (
    id: string,
    overrides: Partial<ApplicationMenuItem> = {}
): ApplicationMenuItem => ({
    id,
    title: id,
    onSelect: () => {},
    ...overrides
})

describe("ApplicationMenuController", () => {
    let controller: ApplicationMenuController | null
    let trigger: HTMLButtonElement

    beforeEach(() => {
        document.body.innerHTML = ""
        controller = null
        trigger = document.createElement("button")
        trigger.type = "button"
        trigger.textContent = "Actions"
        document.body.appendChild(trigger)
    })

    afterEach(() => {
        controller?.destroy()
        document.body.innerHTML = ""
    })

    test("composes ContentMenu and manages trigger and item ARIA state", () => {
        const callback = jest.fn()
        controller = new ApplicationMenuController({
            items: [
                item("heading", {group: "File", separatorBefore: true}),
                item("save", {
                    title: "Save",
                    separatorBefore: true,
                    selected: false,
                    tooltip: "Save document",
                    onSelect: callback
                }),
                item("print", {title: "Print"})
            ]
        })
        controller.attach(trigger)
        expect(trigger.getAttribute("aria-haspopup")).toBe("menu")
        expect(trigger.getAttribute("aria-expanded")).toBe("false")
        expect(trigger.getAttribute("aria-controls")).toBeTruthy()

        expect(controller.open(trigger)).toBe(true)
        expect(controller.isOpen).toBe(true)
        expect(controller.activeTrigger).toBe(trigger)
        expect(trigger.getAttribute("aria-expanded")).toBe("true")
        const dialog = document.querySelector<HTMLElement>(".fw-content-menu")!
        const content = document.querySelector<HTMLElement>(
            ".fw-content-menu-content"
        )!
        expect(dialog.getAttribute("role")).toBe("menu")
        expect(
            document.getElementById(trigger.getAttribute("aria-controls")!)
        ).toBe(dialog)
        expect(dialog.querySelector("ul")?.getAttribute("role")).toBe("none")
        expect(
            dialog
                .querySelector("li:not(.fw-content-menu-item)")
                ?.getAttribute("role")
        ).toBe("none")
        expect(
            content.querySelector(".fw-content-menu-item-header")?.textContent
        ).toBe("File")
        expect(
            content.querySelector(".fw-content-menu-item-divider")
        ).not.toBeNull()
        const save = controller.getItemElement("save")!
        expect(save.getAttribute("role")).toBe("menuitemcheckbox")
        expect(save.getAttribute("aria-checked")).toBe("false")
        expect(save.title).toBe("Save document")
        expect(save.dataset.menuItemId).toBe("save")
        save.click()
        expect(callback).toHaveBeenCalledTimes(1)
        expect(controller.isOpen).toBe(false)
        expect(trigger.getAttribute("aria-expanded")).toBe("false")
        expect(document.querySelector(".fw-content-menu")).toBeNull()
        expect(document.querySelector(".fw-overlay")).toBeNull()
        expect(
            document.head.querySelector(
                "link[href$='application_menu_controller.css']"
            )
        ).not.toBeNull()
    })

    test("sanitizes hostile strings and validates icon names before rendering", () => {
        controller = new ApplicationMenuController({
            items: [
                item("first", {
                    group: '<img src=x onerror="window.__menuGroupXss=1">',
                    title: '<img src=x onerror="window.__menuXss=1">',
                    tooltip: "' onmouseover=\"window.__menuXss=1",
                    icon: 'x"><img src=x onerror="window.__menuXss=1">'
                }),
                item("safe", {title: "Safe", icon: "check"})
            ]
        })
        controller.attach(trigger)
        controller.open(trigger)
        const menu = document.querySelector<HTMLElement>(".fw-content-menu")!
        const first = controller.getItemElement("first")!

        expect(menu.querySelector("img")).toBeNull()
        expect(first.textContent).toContain(
            '<img src=x onerror="window.__menuXss=1">'
        )
        expect(first.getAttribute("onmouseover")).toBeNull()
        expect(first.querySelector("i")).toBeNull()
        expect(
            controller.getItemElement("safe")?.querySelector("i.fa-check")
        ).not.toBeNull()
        expect(
            menu.querySelector(".fw-content-menu-item-header")?.textContent
        ).toContain("<img src=x")
        expect(
            (window as Window & {__menuXss?: number}).__menuXss
        ).toBeUndefined()
    })

    test("closes on outside pointer down and Escape and restores focus", () => {
        const outside = document.createElement("button")
        document.body.appendChild(outside)
        controller = new ApplicationMenuController({items: [item("save")]})
        controller.attach(trigger)

        trigger.focus()
        trigger.click()
        expect(controller.getItemElement("save")).not.toBeUndefined()
        outside.dispatchEvent(new MouseEvent("pointerdown", {bubbles: true}))
        expect(controller.isOpen).toBe(false)
        expect(document.activeElement).toBe(trigger)

        trigger.click()
        dispatchKeyboard(
            document.querySelector<HTMLElement>(".fw-content-menu")!,
            "Escape"
        )
        expect(controller.isOpen).toBe(false)
        expect(document.activeElement).toBe(trigger)

        trigger.click()
        controller.close(false)
        expect(document.activeElement).not.toBe(trigger)
        outside.focus()
        trigger.click()
        controller.close(outside)
        expect(document.activeElement).toBe(outside)
    })

    test("supports reopening and switching between triggers without stale DOM", () => {
        const second = document.createElement("button")
        second.textContent = "Second"
        document.body.appendChild(second)
        const callback = jest.fn()
        controller = new ApplicationMenuController({
            items: [item("save", {title: "Save", onSelect: callback})]
        })
        controller.attach(trigger)
        controller.attach(second)

        trigger.click()
        const firstDialog = document.querySelector(".fw-content-menu")
        trigger.click()
        trigger.click()
        expect(document.querySelector(".fw-content-menu")).not.toBe(firstDialog)
        expect(document.querySelectorAll(".fw-content-menu")).toHaveLength(1)
        expect(document.querySelectorAll(".fw-overlay")).toHaveLength(1)

        second.click()
        expect(controller.activeTrigger).toBe(second)
        expect(trigger.getAttribute("aria-expanded")).toBe("false")
        expect(second.getAttribute("aria-expanded")).toBe("true")
        dispatchKeyboard(
            document.querySelector<HTMLElement>(".fw-content-menu")!,
            "Enter"
        )
        expect(callback).toHaveBeenCalledTimes(1)
        expect(document.activeElement).toBe(second)
        expect(document.querySelectorAll(".fw-content-menu")).toHaveLength(0)
    })

    test("activates the focused item despite headers and disabled raw indices", () => {
        const first = jest.fn()
        const second = jest.fn()
        controller = new ApplicationMenuController({
            items: [
                item("disabled", {
                    title: "Disabled",
                    disabled: true,
                    onSelect: first
                }),
                item("one", {
                    title: "One",
                    group: "Group",
                    separatorBefore: true,
                    onSelect: first
                }),
                item("two", {title: "Two", onSelect: second})
            ]
        })
        controller.attach(trigger)
        controller.open(trigger)
        const one = controller.getItemElement("one")!
        const two = controller.getItemElement("two")!
        one.focus()
        expect(controller.getFocusedItemId()).toBe("one")
        dispatchKeyboard(one, "ArrowUp")
        expect(document.activeElement).toBe(two)
        dispatchKeyboard(two, "Home")
        expect(document.activeElement).toBe(one)
        dispatchKeyboard(one, "ArrowUp")
        expect(document.activeElement).toBe(two)
        dispatchKeyboard(two, "End")
        expect(document.activeElement).toBe(two)
        dispatchKeyboard(two, "ArrowDown")
        expect(document.activeElement).toBe(one)
        dispatchKeyboard(one, "ArrowDown")
        expect(document.activeElement).toBe(two)
        expect(controller.getFocusedItemId()).toBe("two")
        dispatchKeyboard(two, "Enter")
        expect(second).toHaveBeenCalledTimes(1)
        expect(first).not.toHaveBeenCalled()
        expect(controller.isOpen).toBe(false)
    })

    test("never runs disabled items or disabled triggers", () => {
        const callback = jest.fn()
        controller = new ApplicationMenuController({
            items: [item("disabled", {disabled: true, onSelect: callback})]
        })
        controller.attach(trigger)
        trigger.click()
        controller.getItemElement("disabled")!.click()
        dispatchKeyboard(controller.getItemElement("disabled")!, "Enter")
        expect(callback).not.toHaveBeenCalled()
        expect(controller.focusItem("disabled")).toBe(false)

        controller.close()
        trigger.disabled = true
        trigger.click()
        expect(controller.open(trigger)).toBe(false)
        trigger.disabled = false
        trigger.setAttribute("aria-disabled", "true")
        trigger.click()
        expect(controller.isOpen).toBe(false)
    })

    test("supports dynamic items, separators and an empty-menu message", () => {
        const callback = jest.fn()
        const provider = jest.fn(() => [
            item("first"),
            item("second", {separatorBefore: true, onSelect: callback})
        ])
        controller = new ApplicationMenuController({items: provider})
        controller.attach(trigger)
        trigger.click()
        expect(provider).toHaveBeenCalledTimes(1)
        expect(controller.getItemElement("second")).not.toBeUndefined()
        expect(
            document.querySelector(".fw-content-menu-item-divider")
        ).not.toBeNull()
        controller.close()
        controller.setItems(trigger, [])
        trigger.click()
        expect(provider).toHaveBeenCalledTimes(1)
        expect(controller.isOpen).toBe(true)
        expect(
            document.querySelector(".fw-content-menu-item-header")?.textContent
        ).toBe("No actions available")
        expect(controller.getItemElement("missing")).toBeUndefined()
        expect(controller.focusItem("missing")).toBe(false)
        dispatchKeyboard(
            document.querySelector<HTMLElement>(".fw-content-menu")!,
            "Tab"
        )
        expect(controller.isOpen).toBe(false)
        expect(document.activeElement).toBe(trigger)
    })

    test("opens with keyboard and honors callbacks", () => {
        const onOpen = jest.fn()
        const onClose = jest.fn()
        controller = new ApplicationMenuController({
            items: [item("save")],
            onOpen,
            onClose
        })
        controller.attach(trigger)
        trigger.focus()
        dispatchKeyboard(trigger, "ArrowDown")
        expect(onOpen).toHaveBeenCalledWith(trigger)
        expect(controller.focusItem("save")).toBe(true)
        dispatchKeyboard(controller.getItemElement("save")!, " ")
        expect(onClose).toHaveBeenCalledWith(trigger)
    })

    test("detaches listeners, restores original attributes and destroys while open", () => {
        trigger.setAttribute("aria-expanded", "original")
        trigger.setAttribute("aria-haspopup", "listbox")
        trigger.setAttribute("aria-controls", "existing")
        controller = new ApplicationMenuController({items: [item("save")]})
        controller.attach(trigger)
        trigger.click()
        expect(controller.isOpen).toBe(true)
        controller.destroy()
        controller.destroy()
        expect(controller.isOpen).toBe(false)
        expect(document.querySelector(".fw-content-menu")).toBeNull()
        expect(document.querySelector(".fw-overlay")).toBeNull()
        expect(trigger.getAttribute("aria-expanded")).toBe("original")
        expect(trigger.getAttribute("aria-haspopup")).toBe("listbox")
        expect(trigger.getAttribute("aria-controls")).toBe("existing")
        trigger.click()
        expect(controller.isOpen).toBe(false)
    })

    test("cleans up when an onOpen callback destroys the controller", () => {
        const instance: ApplicationMenuController =
            new ApplicationMenuController({
                items: [item("save")],
                onOpen: () => instance.destroy()
            })
        controller = instance
        instance.attach(trigger)
        expect(instance.open(trigger)).toBe(false)
        expect(instance.isOpen).toBe(false)
        expect(document.querySelector(".fw-content-menu")).toBeNull()
        expect(document.querySelector(".fw-overlay")).toBeNull()
    })

    test("rejects invalid models and ignores unattached or destroyed triggers", () => {
        controller = new ApplicationMenuController()
        expect(controller.open(trigger)).toBe(false)
        expect(controller.open(document.createElement("button"))).toBe(false)
        controller.attach(trigger, [item("same"), item("same")])
        expect(() => controller?.open(trigger)).toThrow(/unique/)
        controller.setItems(trigger, [
            item("invalid", {onSelect: undefined as unknown as () => void})
        ])
        expect(() => controller?.open(trigger)).toThrow(/title and callback/)
        controller.destroy()
        expect(controller.open(trigger)).toBe(false)
    })
})
