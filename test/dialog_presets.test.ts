import {jest} from "@jest/globals"

import {ActionDialog, ActionSubmitResult} from "../src/action_dialog.js"
import {ConfirmActionDialog} from "../src/confirm_action_dialog.js"
import {Dialog} from "../src/dialog.js"
import {EditableListDialog} from "../src/editable_list_dialog.js"
import {PromptDialog} from "../src/prompt_dialog.js"
import {
    activateWithKeyboard,
    dispatchKeyboard,
    focus,
    pressTab
} from "./helpers.js"

const deferred = <T>() => {
    let resolve!: (value: T) => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<T>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise
        reject = rejectPromise
    })
    return {promise, resolve, reject}
}

const flushPromises = async (): Promise<void> => {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
}

const buttons = (dialog: Dialog): HTMLButtonElement[] =>
    Array.from(
        dialog.dialogEl.querySelectorAll<HTMLButtonElement>(
            ".fw-dialog-buttonset button"
        )
    )

const input = (dialog: Dialog): HTMLInputElement =>
    dialog.dialogEl.querySelector<HTMLInputElement>(".fw-dialog-preset-input")!

describe("dialog presets", () => {
    const components: Array<{destroy: () => void}> = []
    const track = <T extends {destroy: () => void}>(component: T): T => {
        components.push(component)
        return component
    }

    beforeEach(() => {
        jest.useFakeTimers()
        document.body.innerHTML = ""
        components.length = 0
    })

    afterEach(() => {
        components.reverse().forEach(component => component.destroy())
        jest.clearAllTimers()
        jest.useRealTimers()
        document.body.innerHTML = ""
    })

    describe("PromptDialog", () => {
        test("renders escaped content, submits by keyboard and restores focus", async () => {
            const invoker = document.createElement("button")
            document.body.appendChild(invoker)
            focus(invoker)
            const hostile = '<img src=x onerror="alert(1)"> & "quoted"'
            const validate = jest.fn((value: string) =>
                value.length > 2 ? false : "Too short"
            )
            const prompt = track(
                new PromptDialog({
                    title: hostile,
                    label: hostile,
                    description: hostile,
                    detail: hostile,
                    value: "  hello  ",
                    placeholder: hostile,
                    itemCount: 3,
                    validate
                })
            )

            const result = prompt.init()
            expect(prompt.init()).toBe(result)
            expect(document.querySelectorAll(".fw-dialog")).toHaveLength(1)
            expect(
                document.querySelector(".fw-dialog-title")?.textContent
            ).toBe(hostile)
            expect(document.querySelector(".fw-dialog img")).toBeNull()
            expect(input(prompt.dialog!).value).toBe("  hello  ")
            expect(document.activeElement).toBe(input(prompt.dialog!))
            expect(
                document.querySelector(".fw-dialog-preset-count")?.textContent
            ).toBe("3 items selected")
            expect(
                document.querySelector(
                    'link[href="css/fwtoolkit/dialog_presets.css"]'
                )
            ).not.toBeNull()

            activateWithKeyboard(input(prompt.dialog!), "Enter")
            await expect(result).resolves.toEqual({
                status: "submitted",
                value: "hello"
            })
            expect(validate).toHaveBeenCalledWith("hello")
            expect(document.querySelector(".fw-dialog")).toBeNull()
            expect(document.activeElement).toBe(invoker)
        })

        test("keeps invalid input open, escapes validation errors and supports reopen", async () => {
            const prompt = track(
                new PromptDialog({
                    required: true,
                    value: "initial",
                    validate: value =>
                        value === "bad"
                            ? '<script>alert("bad")</script>'
                            : false
                })
            )
            const first = prompt.init()
            input(prompt.dialog!).value = "   "
            buttons(prompt.dialog!)[1].click()
            expect(document.activeElement).toBe(input(prompt.dialog!))
            expect(input(prompt.dialog!).getAttribute("aria-invalid")).toBe(
                "true"
            )
            expect(
                document.querySelector(".fw-form-field-error")?.textContent
            ).toBe("This field is required.")
            expect(document.querySelector(".fw-dialog script")).toBeNull()

            input(prompt.dialog!).value = "bad"
            buttons(prompt.dialog!)[1].click()
            expect(
                document.querySelector(".fw-form-field-error")?.textContent
            ).toBe('<script>alert("bad")</script>')
            expect(document.querySelector(".fw-dialog script")).toBeNull()
            input(prompt.dialog!).value = "good"
            input(prompt.dialog!).dispatchEvent(
                new Event("input", {bubbles: true})
            )
            expect(input(prompt.dialog!).hasAttribute("aria-invalid")).toBe(
                false
            )
            buttons(prompt.dialog!)[1].click()
            expect(prompt.dialog).toBeNull()
            await expect(first).resolves.toEqual({
                status: "submitted",
                value: "good"
            })

            const oldDialog = prompt.dialog
            const second = prompt.init()
            expect(prompt.init()).toBe(second)
            expect(input(prompt.dialog!).value).toBe("initial")
            expect(document.querySelector(".fw-form-field-error")?.hidden).toBe(
                true
            )
            expect(oldDialog).toBeNull()
            prompt.cancel()
            await expect(second).resolves.toEqual({
                status: "cancelled",
                reason: "cancel"
            })
        })

        test("settles cancel, title close, Escape and external close exactly once", async () => {
            const prompt = track(new PromptDialog())
            const cancelled = prompt.init()
            buttons(prompt.dialog!)[0].click()
            await expect(cancelled).resolves.toEqual({
                status: "cancelled",
                reason: "cancel"
            })

            const titleClosed = prompt.init()
            prompt
                .dialog!.dialogEl.querySelector<HTMLButtonElement>(
                    ".fw-dialog-titlebar-close"
                )!
                .click()
            await expect(titleClosed).resolves.toEqual({
                status: "cancelled",
                reason: "close"
            })

            const escaped = prompt.init()
            dispatchKeyboard(document.activeElement!, "Escape")
            await expect(escaped).resolves.toEqual({
                status: "cancelled",
                reason: "close"
            })

            const external = prompt.init()
            prompt.close()
            prompt.destroy()
            await expect(external).resolves.toEqual({
                status: "cancelled",
                reason: "close"
            })
            expect(document.querySelector(".fw-dialog")).toBeNull()
        })

        test("handles thrown validators, maximum length and untrimmed values", async () => {
            const throwing = track(
                new PromptDialog({
                    validate: () => {
                        throw new Error("bad")
                    }
                })
            )
            const failed = throwing.init()
            buttons(throwing.dialog!)[1].click()
            expect(
                document.querySelector(".fw-form-field-error")?.textContent
            ).toBe("Please enter a valid value.")
            throwing.cancel()
            await failed

            const raw = track(
                new PromptDialog({trim: false, maxLength: 3, value: "abcd"})
            )
            const result = raw.init()
            buttons(raw.dialog!)[1].click()
            expect(
                document.querySelector(".fw-form-field-error")?.textContent
            ).toBe("Use no more than 3 characters.")
            input(raw.dialog!).value = "ab "
            buttons(raw.dialog!)[1].click()
            await expect(result).resolves.toEqual({
                status: "submitted",
                value: "ab "
            })
        })
    })

    describe("ConfirmActionDialog", () => {
        test("uses destructive wording, escaped details and keyboard confirmation", async () => {
            const invoker = document.createElement("button")
            document.body.appendChild(invoker)
            focus(invoker)
            const confirm = track(
                new ConfirmActionDialog({
                    destructive: true,
                    itemCount: 1,
                    itemName: "chapter",
                    detail: '<img src=x onerror="alert(1)">'
                })
            )
            const result = confirm.init()
            expect(confirm.init()).toBe(result)
            expect(
                document.querySelector(".fw-dialog-title")?.textContent
            ).toBe("Confirm deletion")
            expect(
                document.querySelector(".fw-dialog-preset-count")?.textContent
            ).toBe("1 chapter selected")
            expect(
                document.querySelector(".fw-dialog-preset-warning")?.textContent
            ).toBe("This action cannot be undone.")
            expect(document.querySelector(".fw-dialog img")).toBeNull()
            expect(document.activeElement).toBe(buttons(confirm.dialog!)[0])
            expect(buttons(confirm.dialog!)[1].textContent?.trim()).toBe(
                "Delete permanently"
            )

            activateWithKeyboard(buttons(confirm.dialog!)[1], "Enter")
            await expect(result).resolves.toEqual({
                confirmed: true,
                reason: "submit"
            })
            expect(document.activeElement).toBe(invoker)
        })

        test("distinguishes cancel and dismissal and can reopen", async () => {
            const confirm = track(
                new ConfirmActionDialog({irreversible: true, itemCount: 2})
            )
            const cancelled = confirm.init()
            expect(
                document.querySelector(".fw-dialog-preset-count")?.textContent
            ).toBe("2 items selected")
            activateWithKeyboard(buttons(confirm.dialog!)[0], " ")
            await expect(cancelled).resolves.toEqual({
                confirmed: false,
                reason: "cancel"
            })

            const closed = confirm.init()
            confirm.dialog!.backdropEl.click()
            await expect(closed).resolves.toEqual({
                confirmed: false,
                reason: "close"
            })
            const reopened = confirm.init()
            confirm.close()
            await expect(reopened).resolves.toEqual({
                confirmed: false,
                reason: "close"
            })
        })

        test("escapes customized titles, messages and button labels", async () => {
            const hostile = '"><img src=x onerror="alert(1)">'
            const confirm = track(
                new ConfirmActionDialog({
                    title: hostile,
                    message: hostile,
                    confirmText: hostile,
                    irreversibleWarning: hostile
                })
            )
            const result = confirm.init()
            expect(
                document.querySelector(".fw-dialog-title")?.textContent
            ).toBe(hostile)
            expect(
                document.querySelector(".fw-dialog-preset-message")?.textContent
            ).toBe(hostile)
            expect(buttons(confirm.dialog!)[1].textContent?.trim()).toBe(
                hostile
            )
            expect(document.querySelector(".fw-dialog img")).toBeNull()
            confirm.cancel()
            await result
        })
    })

    describe("ActionDialog", () => {
        type Payload = {name: string}

        const adapter = () => {
            const element = document.createElement("div")
            const field = document.createElement("input")
            field.id = "action-name"
            field.type = "text"
            field.value = "Ada"
            element.appendChild(field)
            return {element, field, read: () => ({name: field.value})}
        }

        test("reads adapter payloads, prevents duplicate submits and owns busy state", async () => {
            const invoker = document.createElement("button")
            document.body.appendChild(invoker)
            focus(invoker)
            const fields = adapter()
            const pending = deferred<ActionSubmitResult<Payload>>()
            const onSubmit = jest.fn((_values: Payload) => pending.promise)
            const cleanup = jest.fn()
            const action = track(
                new ActionDialog<Payload>({
                    fields: {...fields, cleanup},
                    onSubmit,
                    busyText: "Working…"
                })
            )
            const result = action.init()
            expect(action.init()).toBe(result)
            expect(document.activeElement).toBe(fields.field)
            const dialog = action.dialog!
            const submit = buttons(dialog)[1]
            submit.click()
            expect(onSubmit).toHaveBeenCalledTimes(1)
            expect(onSubmit).toHaveBeenCalledWith({name: "Ada"})
            expect(fields.field.disabled).toBe(true)
            expect(submit.disabled).toBe(true)
            expect(submit.textContent).toBe("Working…")
            expect(
                dialog.dialogEl
                    .querySelector(".fw-action-dialog-fields")
                    ?.getAttribute("aria-busy")
            ).toBe("true")
            void dialog.buttons[1].click!()
            void dialog.buttons[1].click!()
            expect(onSubmit).toHaveBeenCalledTimes(1)

            pending.resolve({ok: true, value: {name: "saved"}})
            await expect(result).resolves.toEqual({
                status: "submitted",
                value: {name: "saved"}
            })
            expect(cleanup).toHaveBeenCalledTimes(1)
            expect(document.querySelector(".fw-dialog")).toBeNull()
            expect(document.activeElement).toBe(invoker)
        })

        test("presents field errors, focuses the first invalid field and permits retry", async () => {
            const fields = adapter()
            const hostile = '<img src=x onerror="alert(1)">'
            const onSubmit = jest
                .fn<(_values: Payload) => ActionSubmitResult<Payload>>()
                .mockReturnValueOnce({
                    ok: false,
                    errors: [
                        {fieldId: "action-name", message: hostile},
                        {fieldId: "missing", message: "Not available"}
                    ]
                })
                .mockReturnValueOnce({ok: true, value: {name: "fixed"}})
            const action = track(new ActionDialog<Payload>({fields, onSubmit}))
            const result = action.init()
            buttons(action.dialog!)[1].click()
            await flushPromises()
            expect(document.activeElement).toBe(fields.field)
            expect(fields.field.getAttribute("aria-invalid")).toBe("true")
            expect(fields.field.getAttribute("aria-describedby")).toContain(
                "item-1"
            )
            expect(
                document.querySelector(".fw-form-error-list a")?.textContent
            ).toBe(hostile)
            expect(document.querySelector(".fw-dialog img")).toBeNull()
            expect(
                document
                    .querySelectorAll(".fw-form-error-list li")[1]
                    .querySelector("a")
            ).toBeNull()
            expect(fields.field.disabled).toBe(false)
            expect(buttons(action.dialog!)[1].textContent).toBe("Save")

            fields.field.value = "fixed"
            fields.field.dispatchEvent(new Event("input", {bubbles: true}))
            expect(
                document
                    .querySelector(".fw-form-error-summary")
                    ?.hasAttribute("hidden")
            ).toBe(true)
            expect(fields.field.hasAttribute("aria-invalid")).toBe(false)
            buttons(action.dialog!)[1].click()
            await expect(result).resolves.toEqual({
                status: "submitted",
                value: {name: "fixed"}
            })
            expect(onSubmit).toHaveBeenCalledTimes(2)
        })

        test("shows thrown errors safely and restores originally disabled controls", async () => {
            const element = document.createElement("div")
            const enabled = document.createElement("input")
            const disabled = document.createElement("input")
            disabled.disabled = true
            element.append(enabled, disabled)
            const onSubmit = jest
                .fn<() => ActionSubmitResult<string>>()
                .mockImplementationOnce(() => {
                    throw new Error("<script>alert(1)</script>")
                })
                .mockReturnValueOnce({ok: true, value: "done"})
            const action = track(
                new ActionDialog<string>({
                    render: body => body.appendChild(element),
                    read: () => "value",
                    onSubmit
                })
            )
            const result = action.init()
            buttons(action.dialog!)[1].click()
            await flushPromises()
            expect(
                document.querySelector(".fw-inline-status-message")?.textContent
            ).toBe("<script>alert(1)</script>")
            expect(document.querySelector(".fw-dialog script")).toBeNull()
            expect(enabled.disabled).toBe(false)
            expect(disabled.disabled).toBe(true)
            activateWithKeyboard(enabled, "Enter")
            await expect(result).resolves.toEqual({
                status: "submitted",
                value: "done"
            })
        })

        test("supports host render cleanup, form submission and custom busy handling", async () => {
            const cleanup = jest.fn()
            const setDisabled = jest.fn()
            const action = track(
                new ActionDialog<{title: string}>({
                    description: "<b>Trusted-looking but still text</b>",
                    render: body => {
                        const form = document.createElement("form")
                        form.innerHTML = '<input name="title" value="Hello" />'
                        body.appendChild(form)
                        return cleanup
                    },
                    read: body => ({
                        title: body.querySelector<HTMLInputElement>("input")!
                            .value
                    }),
                    setDisabled,
                    onSubmit: async values => ({ok: true, value: values})
                })
            )
            const result = action.init()
            expect(
                document.querySelector(".fw-dialog-preset-description b")
            ).toBeNull()
            const form = action.dialog!.dialogEl.querySelector("form")!
            form.dispatchEvent(
                new Event("submit", {bubbles: true, cancelable: true})
            )
            await expect(result).resolves.toEqual({
                status: "submitted",
                value: {title: "Hello"}
            })
            expect(setDisabled).toHaveBeenNthCalledWith(
                1,
                expect.any(HTMLElement),
                true
            )
            expect(setDisabled).toHaveBeenNthCalledWith(
                2,
                expect.any(HTMLElement),
                false
            )
            expect(cleanup).toHaveBeenCalledTimes(1)
        })

        test("cancel settles during busy work and late completion cannot close a reopened session", async () => {
            const first = deferred<ActionSubmitResult<string>>()
            const onSubmit = jest
                .fn<(_value: string) => Promise<ActionSubmitResult<string>>>()
                .mockReturnValueOnce(first.promise)
                .mockResolvedValueOnce({ok: true, value: "second"})
            const cleanup = jest.fn()
            const action = track(
                new ActionDialog<string>({
                    fields: {
                        element: document.createElement("input"),
                        read: () => "first",
                        cleanup
                    },
                    onSubmit
                })
            )
            const cancelled = action.init()
            buttons(action.dialog!)[1].click()
            expect(buttons(action.dialog!)[0].disabled).toBe(false)
            action.cancel()
            await expect(cancelled).resolves.toEqual({status: "cancelled"})
            expect(cleanup).toHaveBeenCalledTimes(1)

            const reopened = action.init()
            buttons(action.dialog!)[1].click()
            await expect(reopened).resolves.toEqual({
                status: "submitted",
                value: "second"
            })
            first.resolve({ok: true, value: "late"})
            await flushPromises()
            expect(document.querySelector(".fw-dialog")).toBeNull()
            expect(cleanup).toHaveBeenCalledTimes(2)
        })

        test("close and late rejection settle once without leaking an error", async () => {
            const pending = deferred<ActionSubmitResult<string>>()
            const action = track(
                new ActionDialog<string>({
                    render: () => {},
                    read: () => "value",
                    onSubmit: () => pending.promise
                })
            )
            const result = action.init()
            buttons(action.dialog!)[1].click()
            dispatchKeyboard(document.activeElement!, "Escape")
            await expect(result).resolves.toEqual({status: "closed"})
            pending.reject(new Error("late failure"))
            await flushPromises()
            expect(document.querySelector(".fw-dialog")).toBeNull()
        })

        test("reports read failures without submitting and cleans up on repeated reopen", async () => {
            const cleanup = jest.fn()
            const read = jest
                .fn<() => string>()
                .mockImplementationOnce(() => {
                    throw new Error("unreadable")
                })
                .mockReturnValue("ok")
            const onSubmit = jest.fn((_value: string) => ({
                ok: true as const,
                value: "saved"
            }))
            const action = track(
                new ActionDialog<string>({
                    render: body => {
                        body.innerHTML = '<input value="ok" />'
                        return cleanup
                    },
                    read,
                    onSubmit
                })
            )
            const first = action.init()
            buttons(action.dialog!)[1].click()
            await flushPromises()
            expect(onSubmit).not.toHaveBeenCalled()
            expect(
                document.querySelector(".fw-inline-status-message")?.textContent
            ).toBe("The form could not be read. Please try again.")
            action.close()
            await first
            const second = action.init()
            buttons(action.dialog!)[1].click()
            await expect(second).resolves.toEqual({
                status: "submitted",
                value: "saved"
            })
            expect(cleanup).toHaveBeenCalledTimes(2)
        })
    })

    describe("EditableListDialog", () => {
        test("adds, renames and removes with keyboard while preserving IDs", async () => {
            const list = track(
                new EditableListDialog({
                    initialItems: [{id: "chapter-1", label: "Alpha"}, "Beta"]
                })
            )
            const result = list.init()
            expect(list.init()).toBe(result)
            const dialog = list.dialog!
            let inputs = Array.from(
                dialog.dialogEl.querySelectorAll<HTMLInputElement>(
                    ".fw-editable-list-input"
                )
            )
            expect(inputs.map(field => field.value)).toEqual(["Alpha", "Beta"])
            inputs[0].value = "Renamed"
            inputs[0].dispatchEvent(new Event("input", {bubbles: true}))

            const add = dialog.dialogEl.querySelector<HTMLButtonElement>(
                ".fw-editable-list-add"
            )!
            activateWithKeyboard(add, "Enter")
            inputs = Array.from(
                dialog.dialogEl.querySelectorAll<HTMLInputElement>(
                    ".fw-editable-list-input"
                )
            )
            expect(document.activeElement).toBe(inputs[2])
            inputs[2].value = "Gamma"
            inputs[2].dispatchEvent(new Event("input", {bubbles: true}))
            const removeBeta =
                dialog.dialogEl.querySelectorAll<HTMLButtonElement>(
                    ".fw-editable-list-remove"
                )[1]
            activateWithKeyboard(removeBeta, " ")
            inputs = Array.from(
                dialog.dialogEl.querySelectorAll<HTMLInputElement>(
                    ".fw-editable-list-input"
                )
            )
            expect(inputs).toHaveLength(2)
            expect(document.activeElement).toBe(inputs[1])
            expect(pressTab().defaultPrevented).toBe(false)

            buttons(dialog)[1].click()
            const settled = await result
            expect(settled.status).toBe("submitted")
            if (settled.status === "submitted") {
                expect(settled.value[0]).toEqual({
                    id: "chapter-1",
                    label: "Renamed"
                })
                expect(typeof settled.value[1]).toBe("object")
                expect(settled.value[1]).toMatchObject({label: "Gamma"})
                expect((settled.value[1] as {id: string}).id).toMatch(
                    /^fw-editable-item-/
                )
            }
        })

        test("rejects empty and case-insensitive duplicate names, then links to invalid fields", async () => {
            const list = track(
                new EditableListDialog({initialItems: ["Alpha", "alpha"]})
            )
            const result = list.init()
            const dialog = list.dialog!
            const inputs = Array.from(
                dialog.dialogEl.querySelectorAll<HTMLInputElement>(
                    ".fw-editable-list-input"
                )
            )
            inputs[1].value = ""
            inputs[1].dispatchEvent(new Event("input", {bubbles: true}))
            inputs[1].value = "ALPHA"
            inputs[1].dispatchEvent(new Event("input", {bubbles: true}))
            buttons(dialog)[1].click()
            await flushPromises()
            expect(
                document.querySelectorAll(".fw-form-error-list li")
            ).toHaveLength(2)
            expect(
                document.querySelector(".fw-form-error-list")?.textContent
            ).toContain("Duplicate item: Alpha")
            expect(document.activeElement).toBe(inputs[0])
            expect(inputs[0].getAttribute("aria-invalid")).toBe("true")
            expect(inputs[1].getAttribute("aria-invalid")).toBe("true")
            expect(document.querySelector(".fw-dialog")).not.toBeNull()

            inputs[1].value = "Beta"
            inputs[1].dispatchEvent(new Event("input", {bubbles: true}))
            buttons(dialog)[1].click()
            await expect(result).resolves.toEqual({
                status: "submitted",
                value: ["Alpha", "Beta"]
            })
        })

        test("escapes initial labels, resets on reopen and aborts old list listeners", async () => {
            const hostile = '<img src=x onerror="alert(1)"> & "label"'
            const list = track(
                new EditableListDialog({initialItems: [hostile]})
            )
            const first = list.init()
            const oldBody = list.dialog!.dialogEl.querySelector(
                ".fw-action-dialog-fields"
            )!
            const oldAdd = oldBody.querySelector<HTMLButtonElement>(
                ".fw-editable-list-add"
            )!
            expect(oldBody.querySelector("img")).toBeNull()
            expect(
                oldBody.querySelector<HTMLInputElement>("input")?.value
            ).toBe(hostile)
            expect(
                oldBody
                    .querySelector(".fw-editable-list-remove")
                    ?.getAttribute("aria-label")
            ).toContain(hostile)
            list.cancel()
            await first
            expect(() => activateWithKeyboard(oldAdd, "Enter")).not.toThrow()
            expect(document.querySelector(".fw-dialog")).toBeNull()

            const second = list.init()
            expect(
                list.dialog!.dialogEl.querySelector<HTMLInputElement>(
                    ".fw-editable-list-input"
                )?.value
            ).toBe(hostile)
            list.close()
            await expect(second).resolves.toEqual({status: "closed"})
        })

        test("resets state synchronously when closed and immediately reopened", async () => {
            const list = track(
                new EditableListDialog({initialItems: ["Alpha"]})
            )
            const first = list.init()
            list.close()
            const second = list.init()
            const dialog = list.dialog!
            const firstInput = dialog.dialogEl.querySelector<HTMLInputElement>(
                ".fw-editable-list-input"
            )!
            expect(firstInput.value).toBe("Alpha")
            firstInput.value = "Beta"
            firstInput.dispatchEvent(new Event("input", {bubbles: true}))
            dialog.dialogEl
                .querySelector<HTMLButtonElement>(".fw-editable-list-add")!
                .click()
            const inputs = dialog.dialogEl.querySelectorAll<HTMLInputElement>(
                ".fw-editable-list-input"
            )
            inputs[1].value = "Gamma"
            inputs[1].dispatchEvent(new Event("input", {bubbles: true}))
            await expect(first).resolves.toEqual({status: "closed"})
            buttons(dialog)[1].click()
            await expect(second).resolves.toEqual({
                status: "submitted",
                value: ["Beta", "Gamma"]
            })
        })

        test("can save an empty list and runs custom validation", async () => {
            const validateItem = jest.fn((value: string) =>
                value === "blocked" ? "Blocked name" : false
            )
            const list = track(
                new EditableListDialog({
                    initialItems: ["blocked"],
                    validateItem
                })
            )
            const result = list.init()
            buttons(list.dialog!)[1].click()
            await flushPromises()
            expect(
                document.querySelector(".fw-form-error-list")?.textContent
            ).toBe("Blocked name")
            const remove =
                list.dialog!.dialogEl.querySelector<HTMLButtonElement>(
                    ".fw-editable-list-remove"
                )!
            remove.click()
            expect(
                list.dialog!.dialogEl.querySelector(".fw-editable-list-empty")
                    ?.textContent
            ).toBe("No items yet.")
            buttons(list.dialog!)[1].click()
            await expect(result).resolves.toEqual({
                status: "submitted",
                value: []
            })
            expect(validateItem).toHaveBeenCalledWith("blocked", 0)
        })
    })
})
