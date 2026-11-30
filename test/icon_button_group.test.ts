import {jest} from "@jest/globals"

import {IconButtonGroup} from "../src/icon_button_group.js"
import type {IconButtonGroupItem} from "../src/icon_button_group.js"
import {dispatchKeyboard} from "./helpers.js"

const item = (
    id: string,
    overrides: Partial<IconButtonGroupItem> = {}
): IconButtonGroupItem => ({
    id,
    label: id,
    onActivate: () => {},
    ...overrides
})

describe("IconButtonGroup", () => {
    let group: IconButtonGroup | null

    beforeEach(() => {
        document.body.innerHTML = ""
        group = null
    })

    afterEach(() => {
        group?.destroy()
        document.body.innerHTML = ""
    })

    test("renders an accessible group of named native icon buttons", () => {
        group = new IconButtonGroup({
            label: "Text alignment",
            items: [
                item("left", {
                    label: "Align left",
                    icon: "align-left",
                    tooltip: "Align text to the left"
                }),
                item("center", {label: "Align center", icon: "align-center"})
            ]
        })
        document.body.appendChild(group.element)

        expect(group.element.getAttribute("role")).toBe("group")
        expect(group.element.getAttribute("aria-label")).toBe("Text alignment")
        const left = group.getItemElement("left")!
        expect(left.tagName).toBe("BUTTON")
        expect(left.type).toBe("button")
        expect(left.getAttribute("aria-label")).toBe("Align left")
        expect(left.title).toBe("Align text to the left")
        expect(left.textContent).toContain("Align left")
        expect(left.querySelector("i")?.getAttribute("aria-hidden")).toBe(
            "true"
        )
        expect(
            document.head.querySelector("link[href$='icon_button_group.css']")
        ).not.toBeNull()
    })

    test("keeps single selection exclusive and skips disabled callbacks", () => {
        const callback = jest.fn()
        group = new IconButtonGroup({
            label: "Alignment",
            selection: "single",
            items: [
                item("left", {label: "Left", selected: true}),
                item("center", {label: "Center", onActivate: callback}),
                item("right", {
                    label: "Right",
                    disabled: true,
                    onActivate: callback
                })
            ]
        })
        document.body.appendChild(group.element)
        const center = group.getItemElement("center")!
        const right = group.getItemElement("right")!

        center.click()
        expect(group.getSelectedIds()).toEqual(["center"])
        expect(group.getItemElement("left")?.getAttribute("aria-pressed")).toBe(
            "false"
        )
        expect(center.getAttribute("aria-pressed")).toBe("true")
        expect(callback).toHaveBeenCalledTimes(1)

        right.click()
        right.dispatchEvent(new MouseEvent("click", {bubbles: true}))
        expect(callback).toHaveBeenCalledTimes(1)
        expect(group.getSelectedIds()).toEqual(["center"])
        expect(group.setSelected("right", true)).toBe(true)
        expect(group.getSelectedIds()).toEqual(["right"])
    })

    test("toggles multiple selection and preserves button identity on updates", () => {
        group = new IconButtonGroup({
            label: "Formatting",
            selection: "multiple",
            items: [
                item("bold", {label: "Bold", icon: "bold"}),
                item("italic", {label: "Italic", icon: "italic"})
            ]
        })
        document.body.appendChild(group.element)
        const bold = group.getItemElement("bold")!
        bold.focus()
        bold.click()
        expect(group.getSelectedIds()).toEqual(["bold"])
        expect(bold.getAttribute("aria-pressed")).toBe("true")

        expect(group.update("italic", {selected: true})).toBe(true)
        expect(group.getSelectedIds()).toEqual(["bold", "italic"])
        bold.click()
        expect(group.getSelectedIds()).toEqual(["italic"])
        expect(group.getItemElement("bold")).toBe(bold)
        expect(document.activeElement).toBe(bold)
    })

    test("provides roving focus with arrows, Home and End", () => {
        group = new IconButtonGroup({
            label: "Formatting",
            rovingFocus: true,
            items: [
                item("bold", {label: "Bold"}),
                item("disabled", {label: "Disabled", disabled: true}),
                item("italic", {label: "Italic"}),
                item("underline", {label: "Underline"})
            ]
        })
        document.body.appendChild(group.element)
        const bold = group.getItemElement("bold")!
        const italic = group.getItemElement("italic")!
        const underline = group.getItemElement("underline")!

        expect(bold.tabIndex).toBe(0)
        expect(italic.tabIndex).toBe(-1)
        expect(group.getItemElement("disabled")?.tabIndex).toBe(-1)
        bold.focus()
        expect(dispatchKeyboard(bold, "ArrowRight").defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(italic)
        dispatchKeyboard(italic, "End")
        expect(document.activeElement).toBe(underline)
        dispatchKeyboard(underline, "Home")
        expect(document.activeElement).toBe(bold)
        dispatchKeyboard(bold, "ArrowLeft")
        expect(document.activeElement).toBe(underline)
    })

    test("keeps all enabled buttons tabbable when roving focus is off", () => {
        group = new IconButtonGroup({
            label: "Tools",
            items: [item("one"), item("two")]
        })
        document.body.appendChild(group.element)
        expect(group.getItemElement("one")?.tabIndex).toBe(0)
        expect(group.getItemElement("two")?.tabIndex).toBe(0)
        expect(
            dispatchKeyboard(group.getItemElement("one")!, "ArrowRight")
                .defaultPrevented
        ).toBe(false)
    })

    test("does not expose pressed state when selection is disabled", () => {
        group = new IconButtonGroup({
            label: "Actions",
            selection: "none",
            items: [item("one", {selected: true})]
        })
        document.body.appendChild(group.element)
        expect(group.getItemElement("one")?.hasAttribute("aria-pressed")).toBe(
            false
        )
        expect(group.getSelectedIds()).toEqual([])
        expect(group.setSelected("one", true)).toBe(false)
    })

    test("sanitizes hostile labels, tooltips and icon names without HTML injection", () => {
        group = new IconButtonGroup({
            label: "Host controlled",
            items: [
                item("hostile", {
                    label: '<img src=x onerror="window.__groupXss=1">',
                    tooltip: '" onmouseover="window.__groupXss=1',
                    icon: 'x"><img src=x onerror="window.__groupXss=1">'
                })
            ]
        })
        document.body.appendChild(group.element)
        const button = group.getItemElement("hostile")!

        expect(group.element.querySelector("img")).toBeNull()
        expect(button.textContent).toContain(
            '<img src=x onerror="window.__groupXss=1">'
        )
        expect(button.getAttribute("onmouseover")).toBeNull()
        expect(button.querySelector("i")?.hidden).toBe(true)
        expect(
            (window as Window & {__groupXss?: number}).__groupXss
        ).toBeUndefined()
    })

    test("supports text-only and empty groups and destroys cleanly", () => {
        const callback = jest.fn()
        group = new IconButtonGroup({
            label: "Tools",
            items: [
                item("text", {
                    label: "Visible text",
                    showLabel: true,
                    onActivate: callback
                })
            ]
        })
        document.body.appendChild(group.element)
        const text = group.getItemElement("text")!
        expect(
            text.classList.contains("fw-icon-button-group__button--text")
        ).toBe(true)
        expect(text.querySelector("i")?.hidden).toBe(true)

        group.setItems([])
        expect(group.element.children).toHaveLength(0)
        group.setItems([
            item("text", {label: "Visible text", onActivate: callback})
        ])
        const connected = group.getItemElement("text")!
        group.destroy()
        group.destroy()
        connected.click()
        expect(callback).not.toHaveBeenCalled()
        expect(group.element.isConnected).toBe(false)
    })

    test("rejects duplicate IDs and inaccessible labels", () => {
        expect(
            () =>
                new IconButtonGroup({
                    label: "Invalid",
                    items: [item("same"), item("same")]
                })
        ).toThrow(/unique/)
        expect(
            () =>
                new IconButtonGroup({
                    label: "Invalid",
                    items: [item("empty", {label: ""})]
                })
        ).toThrow(/label/)
    })
})
