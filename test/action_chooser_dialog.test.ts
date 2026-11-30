import {jest} from "@jest/globals"
import {ActionChooserDialog} from "../src/action_chooser_dialog.js"
import {activateWithKeyboard, dispatchKeyboard, flushAsync} from "./helpers.js"

const choices = [
    {id: "new", label: "New document", description: "Start from a blank file"},
    {id: "open", label: "Open document"},
    {id: "template", label: "Template", disabled: true}
]

describe("ActionChooserDialog", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("keyboard selection resolves a copied choice and restores focus", async () => {
        const trigger = document.createElement("button")
        trigger.textContent = "Choose"
        document.body.appendChild(trigger)
        trigger.focus()
        const chooser = new ActionChooserDialog({title: "Create", choices})
        const resultPromise = chooser.init()
        const first = document.querySelector<HTMLButtonElement>(
            ".fw-action-chooser-choice"
        )!
        expect(document.activeElement).toBe(first)
        activateWithKeyboard(first)
        await expect(resultPromise).resolves.toEqual({
            status: "selected",
            choice: choices[0]
        })
        expect(document.querySelector(".fw-dialog")).toBeNull()
        expect(document.activeElement).toBe(trigger)
    })

    test("arrow keys skip disabled choices and Home/End move focus", async () => {
        const chooser = new ActionChooserDialog({choices})
        const resultPromise = chooser.init()
        const buttons = document.querySelectorAll<HTMLButtonElement>(
            ".fw-action-chooser-choice"
        )
        dispatchKeyboard(buttons[0], "ArrowDown")
        expect(document.activeElement).toBe(buttons[1])
        dispatchKeyboard(buttons[1], "ArrowDown")
        expect(document.activeElement).toBe(buttons[0])
        dispatchKeyboard(buttons[0], "End")
        expect(document.activeElement).toBe(buttons[1])
        dispatchKeyboard(buttons[1], "Home")
        expect(document.activeElement).toBe(buttons[0])
        chooser.cancel()
        await expect(resultPromise).resolves.toEqual({status: "cancelled"})
    })

    test("Escape, close and cancel settle and the dialog can reopen", async () => {
        const chooser = new ActionChooserDialog({choices})
        const first = chooser.init()
        dispatchKeyboard(document.activeElement!, "Escape")
        await expect(first).resolves.toEqual({status: "cancelled"})
        const second = chooser.init()
        ;(
            document.querySelector(
                ".fw-dialog-titlebar-close"
            ) as HTMLButtonElement
        ).click()
        await expect(second).resolves.toEqual({status: "cancelled"})
        const third = chooser.init()
        ;(
            document.querySelector(
                ".fw-dialog-buttonset button"
            ) as HTMLButtonElement
        ).click()
        await expect(third).resolves.toEqual({status: "cancelled"})
    })

    test("hostile labels and descriptions remain text", async () => {
        const hostile = '<img src=x onerror="alert(1)">'
        const chooser = new ActionChooserDialog({
            title: hostile,
            description: hostile,
            choices: [{id: "safe", label: hostile, description: hostile}]
        })
        const resultPromise = chooser.init()
        expect(document.querySelector("img")).toBeNull()
        expect(
            document.querySelector(".fw-action-chooser-label")?.textContent
        ).toBe(hostile)
        expect(document.querySelector(".fw-dialog-title")?.textContent).toBe(
            hostile
        )
        chooser.cancel()
        await resultPromise
    })

    test("empty and fully disabled lists do not focus unavailable actions", async () => {
        const empty = new ActionChooserDialog({choices: []})
        const emptyResult = empty.init()
        expect(document.querySelector(".fw-action-chooser-empty")?.hidden).toBe(
            false
        )
        expect(document.querySelector(".fw-action-chooser-choice")).toBeNull()
        empty.cancel()
        await emptyResult

        const disabled = new ActionChooserDialog({
            choices: [{id: "none", label: "Unavailable", disabled: true}]
        })
        const disabledResult = disabled.init()
        expect(
            document.querySelector<HTMLButtonElement>(
                ".fw-action-chooser-choice"
            )?.disabled
        ).toBe(true)
        expect(
            document.activeElement?.classList.contains(
                "fw-action-chooser-choice"
            )
        ).toBe(false)
        disabled.destroy()
        await expect(disabledResult).resolves.toEqual({status: "cancelled"})
        await flushAsync()
    })

    test("repeated init calls share one pending session", async () => {
        const onClose = jest.fn()
        const chooser = new ActionChooserDialog({choices})
        const first = chooser.init()
        const second = chooser.init()
        expect(second).toBe(first)
        expect(document.querySelectorAll(".fw-dialog")).toHaveLength(1)
        chooser.cancel()
        await first
        expect(onClose).not.toHaveBeenCalled()
    })
})
