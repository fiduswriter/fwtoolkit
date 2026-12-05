import {jest} from "@jest/globals"

import {Dialog} from "../src/dialog.js"
import {
    activateWithKeyboard,
    dispatchKeyboard,
    focus,
    pressTab
} from "./helpers.js"

const createButton = (parent: HTMLElement, text: string): HTMLButtonElement => {
    const button = document.createElement("button")
    button.textContent = text
    parent.appendChild(button)
    return button
}

describe("Dialog focus lifecycle", () => {
    let dialogs: Dialog[]

    const createDialog = (options: ConstructorParameters<typeof Dialog>[0]) => {
        const dialog = new Dialog(options)
        dialogs.push(dialog)
        return dialog
    }

    beforeEach(() => {
        jest.useFakeTimers()
        document.body.innerHTML = ""
        dialogs = []
    })

    afterEach(() => {
        dialogs.reverse().forEach(dialog => dialog.close())
        jest.clearAllTimers()
        jest.useRealTimers()
        document.body.innerHTML = ""
    })

    test("moves focus inside and restores it after closing", () => {
        const invoker = createButton(document.body, "Open")
        focus(invoker)
        const dialog = createDialog({
            title: "Example",
            body: '<input id="dialog-input" type="text" />',
            buttons: [{type: "cancel"}]
        })

        dialog.open()
        expect(document.activeElement).toBe(
            dialog.dialogEl.querySelector("#dialog-input")
        )
        expect(dialog.dialogEl.getAttribute("aria-modal")).toBe("true")

        dialog.close()
        expect(document.querySelector(".fw-dialog")).toBeNull()
        expect(document.activeElement).toBe(invoker)
    })

    test("contains Tab and redirects focus with dynamically added controls", () => {
        const dialog = createDialog({
            title: "Dynamic controls",
            body: '<input id="dialog-input" type="text" />',
            buttons: [{type: "cancel"}]
        })
        dialog.open()
        const added = createButton(
            dialog.dialogEl.querySelector(".fw-dialog-buttonset")!,
            "Added"
        )
        focus(added)

        expect(pressTab().defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(
            dialog.dialogEl.querySelector(".fw-dialog-titlebar-close")
        )

        const outside = createButton(document.body, "Outside")
        focus(outside)
        expect(dialog.dialogEl.contains(document.activeElement)).toBe(true)
    })

    test("uses the dialog itself when there are no focusable controls", () => {
        const dialog = createDialog({
            title: "Information",
            body: "<p>No actions are available.</p>",
            canClose: false,
            buttons: []
        })
        dialog.open()

        expect(document.activeElement).toBe(dialog.dialogEl)
        expect(pressTab().defaultPrevented).toBe(true)
    })

    test("only the top dialog responds to Escape", () => {
        const invoker = createButton(document.body, "Open")
        focus(invoker)
        const parent = createDialog({
            title: "Parent",
            body: '<input id="parent-input" type="text" />',
            buttons: [{type: "cancel"}]
        })
        parent.open()
        const parentButton = createButton(parent.dialogEl, "Open child")
        let child: Dialog
        parentButton.addEventListener("click", () => {
            child = createDialog({
                title: "Child",
                body: '<input id="child-input" type="text" />',
                buttons: [{type: "cancel"}]
            })
            child.open()
        })
        focus(parentButton)
        activateWithKeyboard(parentButton)

        expect(parent.dialogEl.hasAttribute("inert")).toBe(true)
        dispatchKeyboard(document.activeElement!, "Escape")
        expect(document.querySelectorAll(".fw-dialog")).toHaveLength(1)
        expect(document.activeElement).toBe(parentButton)
        expect(parent.dialogEl.hasAttribute("inert")).toBe(false)

        dispatchKeyboard(document.activeElement!, "Escape")
        expect(document.querySelector(".fw-dialog")).toBeNull()
        expect(document.activeElement).toBe(invoker)
    })

    test("can be closed and reopened without stale focus state", () => {
        const invoker = createButton(document.body, "Open")
        focus(invoker)
        const dialog = createDialog({
            title: "Reusable",
            body: '<input id="reusable-input" type="text" />',
            buttons: [{type: "close"}]
        })

        dialog.open()
        const firstElement = dialog.dialogEl
        dialog.close()
        dialog.open()

        expect(dialog.dialogEl).not.toBe(firstElement)
        expect(document.activeElement).toBe(
            dialog.dialogEl.querySelector("#reusable-input")
        )
        dialog.close()
        expect(document.activeElement).toBe(invoker)
    })

    test("refreshes focusable controls after replacing buttons", () => {
        const dialog = createDialog({
            title: "Buttons",
            body: '<input id="button-input" type="text" />',
            buttons: []
        })
        dialog.open()
        dialog.setButtons([{text: "Submit", click: () => dialog.close()}])
        dialog.refreshButtons()
        const submit = dialog.dialogEl.querySelector<HTMLButtonElement>(
            ".fw-dialog-buttonset button"
        )!
        focus(submit)

        expect(pressTab().defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(
            dialog.dialogEl.querySelector(".fw-dialog-titlebar-close")
        )
    })

    test("assigns a unique accessible title to each open dialog", () => {
        const first = createDialog({title: "First", buttons: [{type: "close"}]})
        const second = createDialog({
            title: "Second",
            buttons: [{type: "close"}]
        })
        first.open()
        second.open()

        const firstLabel = first.dialogEl.getAttribute("aria-labelledby")!
        const secondLabel = second.dialogEl.getAttribute("aria-labelledby")!
        expect(firstLabel).not.toBe(secondLabel)
        expect(document.getElementById(firstLabel)?.textContent).toBe("First")
        expect(document.getElementById(secondLabel)?.textContent).toBe("Second")
    })

    test("honors a custom initial focus selector", () => {
        const dialog = createDialog({
            title: "Initial focus",
            body: '<input id="first" type="text" /><button id="preferred">Preferred</button>',
            initialFocus: "#preferred",
            buttons: [{type: "close"}]
        })
        dialog.open()

        expect(document.activeElement).toBe(
            dialog.dialogEl.querySelector("#preferred")
        )
    })

    test("does not restore the invoker when restoration is disabled", () => {
        const dialog = createDialog({
            title: "No restoration",
            body: '<input id="retained-input" type="text" />',
            restoreActiveElement: false,
            buttons: [{type: "close"}]
        })
        dialog.open()
        dialog.close()

        expect(document.activeElement).toBe(document.body)
    })

    test("removes its keyboard handling on close", () => {
        const dialog = createDialog({
            title: "Cleanup",
            body: "<p>Close this dialog.</p>",
            buttons: [{type: "close"}]
        })
        dialog.open()
        dialog.close()
        const outside = createButton(document.body, "Outside")
        focus(outside)

        expect(pressTab().defaultPrevented).toBe(false)
        expect(dispatchKeyboard(outside, "Escape").defaultPrevented).toBe(false)
    })
})

describe("Dialog buttons at the top", () => {
    let dialogs: Dialog[]

    const createDialog = (options: ConstructorParameters<typeof Dialog>[0]) => {
        const dialog = new Dialog(options)
        dialogs.push(dialog)
        return dialog
    }

    beforeEach(() => {
        jest.useFakeTimers()
        document.body.innerHTML = ""
        dialogs = []
    })

    afterEach(() => {
        dialogs.reverse().forEach(dialog => dialog.close())
        jest.clearAllTimers()
        jest.useRealTimers()
        document.body.innerHTML = ""
    })

    test("renders the button pane inside the title bar", () => {
        const dialog = createDialog({
            title: "Tab dialog",
            body: "<p>Content</p>",
            buttonsTop: true,
            buttons: [{type: "cancel"}, {text: "Confirm"}]
        })
        dialog.open()

        expect(
            dialog.dialogEl.classList.contains("fw-dialog-buttons-top")
        ).toBe(true)
        expect(
            dialog.dialogEl.querySelector(
                ".fw-dialog-titlebar .fw-dialog-buttonpane.fw-dialog-buttonpane-top"
            )
        ).not.toBeNull()
        expect(
            dialog.dialogEl.querySelector(".fw-dialog > .fw-dialog-buttonpane")
        ).toBeNull()
    })

    test("keeps the bottom button pane by default", () => {
        const dialog = createDialog({
            title: "Regular dialog",
            body: "<p>Content</p>",
            buttons: [{type: "cancel"}]
        })
        dialog.open()

        expect(
            dialog.dialogEl.classList.contains("fw-dialog-buttons-top")
        ).toBe(false)
        expect(
            dialog.dialogEl.querySelector(".fw-dialog > .fw-dialog-buttonpane")
        ).not.toBeNull()
    })

    test("dispatches clicks from buttons in the title bar", () => {
        const clicks: string[] = []
        const dialog = createDialog({
            title: "Tab dialog",
            body: "<p>Content</p>",
            buttonsTop: true,
            buttons: [
                {type: "cancel"},
                {
                    text: "Confirm",
                    click: () => {
                        clicks.push("confirm")
                    }
                }
            ]
        })
        dialog.open()
        const buttons = dialog.dialogEl.querySelectorAll(
            ".fw-dialog-buttonpane-top button"
        )
        ;(buttons[1] as HTMLButtonElement).click()

        expect(clicks).toEqual(["confirm"])
    })

    test("renders disabled buttons as non-interactive", () => {
        const clicks: string[] = []
        const dialog = createDialog({
            title: "Tab dialog",
            body: "<p>Content</p>",
            buttonsTop: true,
            buttons: [
                {
                    id: "confirm-button",
                    text: "Confirm",
                    disabled: true,
                    click: () => {
                        clicks.push("confirm")
                    }
                }
            ]
        })
        dialog.open()
        const confirm = dialog.dialogEl.querySelector(
            "#confirm-button"
        ) as HTMLButtonElement

        expect(confirm.disabled).toBe(true)
        expect(confirm.classList.contains("fw-disabled")).toBe(true)
        confirm.click()
        expect(clicks).toEqual([])
    })

    test("refreshButtons updates the disabled state", () => {
        const dialog = createDialog({
            title: "Tab dialog",
            body: "<p>Content</p>",
            buttonsTop: true,
            buttons: [{id: "confirm-button", text: "Confirm", disabled: true}]
        })
        dialog.open()

        dialog.buttons[0].disabled = false
        dialog.refreshButtons()

        expect(
            (
                dialog.dialogEl.querySelector(
                    "#confirm-button"
                ) as HTMLButtonElement
            ).disabled
        ).toBe(false)
    })

    test("does not start a drag from the title bar buttons", () => {
        const dialog = createDialog({
            title: "Tab dialog",
            body: "<p>Content</p>",
            buttonsTop: true,
            buttons: [{text: "Confirm"}]
        })
        dialog.open()
        dialog.dialogEl.style.top = "100px"
        dialog.dialogEl.style.left = "100px"

        const button = dialog.dialogEl.querySelector(
            ".fw-dialog-buttonpane-top button"
        ) as HTMLButtonElement
        button.dispatchEvent(
            new MouseEvent("mousedown", {
                bubbles: true,
                clientX: 120,
                clientY: 120
            })
        )
        dialog.dialogEl.dispatchEvent(
            new MouseEvent("mousemove", {
                bubbles: true,
                clientX: 300,
                clientY: 300
            })
        )

        expect(dialog.dragging).toBe(false)
        expect(dialog.dialogEl.style.left).toBe("100px")
    })
})
