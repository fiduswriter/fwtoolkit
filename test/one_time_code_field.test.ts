import {jest} from "@jest/globals"
import {OneTimeCodeField} from "../src/one_time_code_field.js"
import {dispatchKeyboard, flushAsync, focus} from "./helpers.js"

const flushMicrotasks = async (): Promise<void> => {
    for (let index = 0; index < 10; index += 1) {
        await Promise.resolve()
    }
}

const inputCode = (field: OneTimeCodeField, value: string): void => {
    field.input.value = value
    field.input.dispatchEvent(new Event("input", {bubbles: true}))
}

const pasteCode = (field: OneTimeCodeField, text: string): Event => {
    const event = new Event("paste", {bubbles: true, cancelable: true})
    Object.defineProperty(event, "clipboardData", {
        value: {getData: (type: string) => (type === "text" ? text : "")}
    })
    field.input.dispatchEvent(event)
    return event
}

describe("OneTimeCodeField", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
        jest.useRealTimers()
    })

    afterEach(() => {
        jest.useRealTimers()
        jest.restoreAllMocks()
    })

    test("renders one accessible numeric input with one-time-code autocomplete", () => {
        const field = new OneTimeCodeField({
            label: "Login code",
            description: "Found in your authenticator app.",
            length: 6
        })
        document.body.appendChild(field.element)

        expect(field.element.querySelectorAll("input").length).toBe(1)
        expect(field.input.type).toBe("text")
        expect(field.input.inputMode).toBe("numeric")
        expect(field.input.autocomplete).toBe("one-time-code")
        expect(field.input.maxLength).toBe(6)
        expect(field.input.pattern).toBe("[0-9]*")
        expect(field.input.labels?.[0]?.textContent).toBe("Login code")
        expect(field.input.getAttribute("aria-describedby")).toContain(
            field.element.querySelector(".fw-one-time-code-description")?.id
        )
        expect(
            document.head.querySelector(
                'link[href="css/fwtoolkit/one_time_code_field.css"]'
            )
        ).not.toBeNull()
    })

    test("sanitizes keyboard input, preserves leading zeroes and enforces length", () => {
        const onChange = jest.fn()
        const field = new OneTimeCodeField({length: 4, onChange})
        inputCode(field, "0a1b2")
        expect(field.value).toBe("012")
        expect(onChange).toHaveBeenLastCalledWith("012")
        expect(field.input.getAttribute("aria-invalid")).toBeNull()
    })

    test("allows digits and native Backspace/arrow navigation but blocks letters", () => {
        const field = new OneTimeCodeField()
        document.body.appendChild(field.element)
        field.input.value = "12"
        field.input.setSelectionRange(1, 1)
        focus(field.input)

        expect(dispatchKeyboard(field.input, "5").defaultPrevented).toBe(false)
        expect(dispatchKeyboard(field.input, "a").defaultPrevented).toBe(true)
        expect(
            dispatchKeyboard(field.input, "Backspace").defaultPrevented
        ).toBe(false)
        expect(
            dispatchKeyboard(field.input, "ArrowLeft").defaultPrevented
        ).toBe(false)
        expect(
            dispatchKeyboard(field.input, "ArrowRight").defaultPrevented
        ).toBe(false)
        expect(dispatchKeyboard(field.input, "Tab").defaultPrevented).toBe(
            false
        )
        expect(
            dispatchKeyboard(field.input, "a", {ctrlKey: true}).defaultPrevented
        ).toBe(false)
    })

    test("distributes pasted digits and ignores nonnumeric clipboard text", () => {
        const field = new OneTimeCodeField({length: 6})
        document.body.appendChild(field.element)
        field.input.value = "12"
        field.input.setSelectionRange(1, 1)
        const event = pasteCode(field, "3 4-5")
        expect(event.defaultPrevented).toBe(true)
        expect(field.value).toBe("13452")
        expect(field.input.selectionStart).toBe(4)

        field.input.setSelectionRange(0, 0)
        pasteCode(field, "abcdef")
        expect(field.value).toBe("13452")
    })

    test("paste replaces a selected range without exceeding the code length", async () => {
        const onComplete = jest.fn()
        const field = new OneTimeCodeField({length: 8, onComplete})
        document.body.appendChild(field.element)
        field.input.value = "123456"
        field.input.setSelectionRange(1, 3)
        pasteCode(field, "987654")
        expect(field.value).toBe("")
        await flushMicrotasks()
        expect(onComplete).toHaveBeenCalledTimes(1)
        expect(onComplete).toHaveBeenCalledWith("19876544")
    })

    test("Enter never submits a native form and completes only a full code", async () => {
        const onComplete = jest.fn()
        const onSubmit = jest.fn((event: Event) => event.preventDefault())
        const field = new OneTimeCodeField({length: 4, onComplete})
        const form = document.createElement("form")
        form.appendChild(field.element)
        document.body.appendChild(form)
        form.addEventListener("submit", onSubmit)
        field.input.value = "123"
        const partial = dispatchKeyboard(field.input, "Enter")
        expect(partial.defaultPrevented).toBe(true)
        expect(onComplete).not.toHaveBeenCalled()
        expect(onSubmit).not.toHaveBeenCalled()

        field.input.value = "1234"
        const complete = dispatchKeyboard(field.input, "Enter")
        expect(complete.defaultPrevented).toBe(true)
        expect(field.value).toBe("")
        await flushMicrotasks()
        expect(onComplete).toHaveBeenCalledTimes(1)
        expect(onComplete).toHaveBeenCalledWith("1234")
        expect(onSubmit).not.toHaveBeenCalled()
        field.destroy()
    })

    test("completion reports the code once and immediately clears all retained digits", async () => {
        const onComplete = jest.fn()
        const onChange = jest.fn()
        const log = jest.spyOn(console, "log").mockImplementation(() => {})
        const field = new OneTimeCodeField({length: 4, onComplete, onChange})
        inputCode(field, "0079")

        expect(field.value).toBe("")
        expect(field.input.disabled).toBe(true)
        await flushMicrotasks()
        expect(onComplete).toHaveBeenCalledTimes(1)
        expect(onComplete).toHaveBeenCalledWith("0079")
        expect(onChange).toHaveBeenLastCalledWith("0079")
        expect(field.value).toBe("")
        expect(field.input.disabled).toBe(false)
        expect(log).not.toHaveBeenCalled()
    })

    test("async completion keeps the field busy and converts failures to safe errors", async () => {
        let finish: () => void = () => {}
        const field = new OneTimeCodeField({
            length: 4,
            onComplete: () =>
                new Promise<void>(resolve => {
                    finish = resolve
                })
        })
        inputCode(field, "1234")
        expect(field.element.getAttribute("aria-busy")).toBe("true")
        await flushMicrotasks()
        finish()
        await flushAsync()
        expect(field.input.disabled).toBe(false)
        field.setError("")
        expect(field.input.hasAttribute("aria-invalid")).toBe(false)

        const failing = new OneTimeCodeField({
            length: 4,
            onComplete: () => {
                throw new Error("private verification detail")
            }
        })
        inputCode(failing, "5678")
        await flushMicrotasks()
        expect(
            failing.element.querySelector(".fw-one-time-code-error")
                ?.textContent
        ).toBe("The code could not be verified.")
        expect(failing.element.textContent).not.toContain(
            "private verification detail"
        )
        expect(failing.value).toBe("")
        expect(failing.input.disabled).toBe(false)
    })

    test("clear removes partial input and accessible errors", () => {
        const field = new OneTimeCodeField()
        inputCode(field, "123")
        field.setError("Incorrect code.")
        expect(field.input.getAttribute("aria-invalid")).toBe("true")
        field.clear()
        expect(field.value).toBe("")
        expect(field.input.hasAttribute("aria-invalid")).toBe(false)
        expect(
            field.element.querySelector(".fw-one-time-code-error")?.hidden
        ).toBe(true)
    })

    test("disabled and busy states disable input and resend controls", () => {
        const onResend = jest.fn()
        const field = new OneTimeCodeField({onResend, disabled: true})
        const button = field.element.querySelector(
            ".fw-one-time-code-resend-button"
        ) as HTMLButtonElement
        expect(field.input.disabled).toBe(true)
        expect(button.disabled).toBe(true)
        button.click()
        expect(onResend).not.toHaveBeenCalled()

        field.setDisabled(false)
        field.setBusy(true)
        expect(field.input.disabled).toBe(true)
        expect(button.disabled).toBe(true)
        expect(field.element.getAttribute("aria-busy")).toBe("true")
        field.setBusy(false)
        expect(field.input.disabled).toBe(false)
        expect(button.disabled).toBe(false)
    })

    test("resend clears partial input, awaits the callback and reports failures", async () => {
        let finish: () => void = () => {}
        const onResend = jest.fn(
            () =>
                new Promise<void>(resolve => {
                    finish = resolve
                })
        )
        const field = new OneTimeCodeField({onResend})
        inputCode(field, "123")
        const button = field.element.querySelector(
            ".fw-one-time-code-resend-button"
        ) as HTMLButtonElement
        button.click()
        expect(field.value).toBe("")
        expect(button.disabled).toBe(true)
        await flushMicrotasks()
        expect(onResend).toHaveBeenCalledTimes(1)
        finish()
        await flushMicrotasks()
        expect(button.disabled).toBe(false)

        const failing = new OneTimeCodeField({
            onResend: () => {
                throw new Error("private resend detail")
            }
        })
        ;(
            failing.element.querySelector(
                ".fw-one-time-code-resend-button"
            ) as HTMLButtonElement
        ).click()
        await flushMicrotasks()
        expect(
            failing.element.querySelector(".fw-one-time-code-error")
                ?.textContent
        ).toBe("Could not resend the code.")
        expect(failing.element.textContent).not.toContain(
            "private resend detail"
        )
    })

    test("resend countdown is keyboard accessible and cleans up its timer", async () => {
        jest.useFakeTimers()
        const onResend = jest.fn()
        const field = new OneTimeCodeField({onResend, resendAfter: 2})
        const button = field.element.querySelector(
            ".fw-one-time-code-resend-button"
        ) as HTMLButtonElement
        expect(button.textContent).toBe("Resend in 2 seconds")
        expect(button.disabled).toBe(true)
        jest.advanceTimersByTime(1000)
        expect(button.textContent).toBe("Resend in 1 seconds")
        jest.advanceTimersByTime(1000)
        expect(button.textContent).toBe("Resend code")
        expect(button.disabled).toBe(false)
        button.click()
        await flushMicrotasks()
        expect(onResend).toHaveBeenCalledTimes(1)
        expect(button.textContent).toBe("Resend in 2 seconds")
        field.destroy()
        expect(jest.getTimerCount()).toBe(0)
    })

    test("validates options and isolates repeated initialization", () => {
        expect(() => new OneTimeCodeField({length: 0})).toThrow(RangeError)
        expect(() => new OneTimeCodeField({length: 1.5})).toThrow(RangeError)
        expect(() => new OneTimeCodeField({resendAfter: -1})).toThrow(
            RangeError
        )
        const first = new OneTimeCodeField()
        const second = new OneTimeCodeField()
        expect(first.input.id).not.toBe(second.input.id)
        first.input.value = "123"
        expect(second.value).toBe("")
        first.destroy()
        first.destroy()
        expect(first.element.isConnected).toBe(false)
        expect(first.value).toBe("")
        second.destroy()
    })
})
