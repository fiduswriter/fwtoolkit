import {jest} from "@jest/globals"

import {
    TokenInput,
    TokenInputChange,
    TokenInputOptions,
    TokenInputToken
} from "../src/token_input.js"
import {dispatchKeyboard, focus, getLiveRegions} from "./helpers.js"

const hostile = '<img src=x onerror="alert(1)"> & "quoted"'

const paste = (input: HTMLInputElement, text: string): Event => {
    const event = new Event("paste", {bubbles: true, cancelable: true})
    Object.defineProperty(event, "clipboardData", {
        value: {getData: (type: string) => (type === "text/plain" ? text : "")}
    })
    input.dispatchEvent(event)
    return event
}

describe("TokenInput", () => {
    const components: TokenInput[] = []
    let nextId: number

    const create = (
        options: Partial<Omit<TokenInputOptions, "dom">> = {}
    ): TokenInput => {
        const dom = document.createElement("div")
        document.body.appendChild(dom)
        const component = new TokenInput({
            dom,
            value: [],
            createToken: label => ({id: `host-${++nextId}`, label}),
            ...options
        })
        components.push(component)
        return component
    }

    const inputOf = (component: TokenInput): HTMLInputElement =>
        component.element.querySelector<HTMLInputElement>(
            ".fw-token-input-input"
        )!
    const tokensOf = (component: TokenInput): HTMLElement[] =>
        Array.from(
            component.element.querySelectorAll<HTMLElement>(
                ".fw-token-input-token"
            )
        )

    beforeEach(() => {
        document.body.innerHTML = ""
        components.length = 0
        nextId = 0
    })

    afterEach(() => {
        components.reverse().forEach(component => component.destroy())
        document.body.innerHTML = ""
    })

    test("renders controlled IDs and escapes token, label, and attribute text", () => {
        const token = {id: 'id"><svg onload="alert(1)', label: hostile}
        const component = create({
            value: [token],
            label: hostile,
            placeholder: hostile
        })

        expect(inputOf(component).type).toBe("text")
        expect(inputOf(component).placeholder).toBe(hostile)
        expect(component.element.querySelector("img, svg")).toBeNull()
        expect(tokensOf(component)[0].dataset.tokenId).toBe(token.id)
        expect(tokensOf(component)[0].textContent).toContain(hostile)
        expect(
            component.element
                .querySelector<HTMLButtonElement>("[data-token-remove]")!
                .getAttribute("aria-label")
        ).toBe(`Remove ${hostile}`)
        expect(component.getValue()).toEqual([token])
        expect(component.getValue()[0]).not.toBe(token)
    })

    test("lets the host create IDs for Enter additions", () => {
        const onChange =
            jest.fn<
                (value: TokenInputToken[], change: TokenInputChange) => void
            >()
        const component = create({onChange})
        const input = inputOf(component)
        input.value = "  New topic  "
        dispatchKeyboard(input, "Enter")

        expect(component.getValue()).toEqual([
            {id: "host-1", label: "New topic"}
        ])
        expect(input.value).toBe("")
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(onChange.mock.calls[0][1]).toEqual({
            type: "add",
            added: [{id: "host-1", label: "New topic"}]
        })
        expect(getLiveRegions(component.element)).not.toHaveLength(0)
    })

    test("commits drafts on configured separator keys without inserting them", () => {
        const component = create({separators: [",", ";"]})
        const input = inputOf(component)
        input.value = "First"
        const comma = dispatchKeyboard(input, ",")
        expect(comma.defaultPrevented).toBe(true)
        expect(input.value).toBe("")
        expect(component.getValue().map(token => token.label)).toEqual([
            "First"
        ])

        input.value = "Second"
        dispatchKeyboard(input, ";")
        expect(component.getValue().map(token => token.label)).toEqual([
            "First",
            "Second"
        ])
        const emptySeparator = dispatchKeyboard(input, ",")
        expect(emptySeparator.defaultPrevented).toBe(true)
        expect(input.value).toBe("")
    })

    test("splits pasted lists, trims entries, and ignores case-insensitive duplicates", () => {
        const onChange = jest.fn()
        const onError = jest.fn()
        const component = create({
            value: [{id: "existing", label: "Alpha"}],
            separators: ["|", "\n"],
            onChange,
            onError
        })
        const event = paste(inputOf(component), " beta | gamma\nBeta || delta ")

        expect(event.defaultPrevented).toBe(true)
        expect(component.getValue().map(token => token.label)).toEqual([
            "Alpha",
            "beta",
            "gamma",
            "delta"
        ])
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(onChange.mock.calls[0][1].added).toHaveLength(3)
        expect(onError).toHaveBeenCalledWith(
            expect.objectContaining({code: "duplicate", labels: ["Beta"]})
        )
        expect(tokensOf(component)).toHaveLength(4)
    })

    test("rejects an entire over-limit batch without losing the pasted text", () => {
        const onChange = jest.fn()
        const onError = jest.fn()
        const component = create({
            value: [{id: "one", label: "One"}],
            maxTokens: 2,
            onChange,
            onError
        })
        const input = inputOf(component)
        paste(input, "Two, Three")

        expect(component.getValue()).toHaveLength(1)
        expect(input.value).toBe("Two, Three")
        expect(onChange).not.toHaveBeenCalled()
        expect(onError).toHaveBeenCalledWith(
            expect.objectContaining({code: "max-tokens"})
        )
        expect(
            component.element.querySelector('[role="alert"]')!.textContent
        ).toContain("maximum of 2")
    })

    test("removes tokens with Backspace, remove buttons, and clear", () => {
        const onChange = jest.fn()
        const component = create({
            value: [
                {id: "one", label: "One"},
                {id: "two", label: "Two"}
            ],
            onChange
        })
        const input = inputOf(component)
        dispatchKeyboard(input, "Backspace")
        expect(tokensOf(component)).toHaveLength(1)
        expect(tokensOf(component)[0].textContent).not.toContain("Two")
        expect(onChange.mock.calls[0][1]).toEqual({
            type: "remove",
            removed: {id: "two", label: "Two"}
        })

        focus(
            component.element.querySelector<HTMLButtonElement>(
                "[data-token-remove]"
            )!
        )
        component.element
            .querySelector<HTMLButtonElement>("[data-token-remove]")!
            .click()
        expect(tokensOf(component)).toHaveLength(0)
        expect(document.activeElement).toBe(input)
        component.setValue([{id: "three", label: "Three"}])
        component.clear()
        expect(component.getValue()).toEqual([])
        expect(tokensOf(component)).toHaveLength(0)
        expect(onChange.mock.calls.at(-1)?.[1]).toEqual({type: "clear"})
    })

    test("clear removes a draft even when no tokens exist", () => {
        const onChange = jest.fn()
        const component = create({onChange})
        inputOf(component).value = "Unsubmitted draft"
        component.clear()

        expect(inputOf(component).value).toBe("")
        expect(component.getValue()).toEqual([])
        expect(onChange).not.toHaveBeenCalled()
    })

    test("repeated setValue calls do not accumulate listeners", () => {
        const onChange = jest.fn()
        const component = create({onChange})
        for (let index = 0; index < 8; index++) {
            component.setValue([
                {id: `stable-${index}`, label: `Token ${index}`}
            ])
        }
        component.element
            .querySelector<HTMLButtonElement>("[data-token-remove]")!
            .click()

        expect(onChange).toHaveBeenCalledTimes(1)
        expect(component.getValue()).toEqual([])
        expect(tokensOf(component)).toHaveLength(0)
    })

    test("ignores empty input and reports duplicate, invalid, and zero-limit additions", () => {
        const onError = jest.fn()
        const component = create({maxTokens: 0, onError})
        const input = inputOf(component)
        dispatchKeyboard(input, "Enter")
        expect(onError).not.toHaveBeenCalled()
        input.value = "Anything"
        dispatchKeyboard(input, "Enter")
        expect(onError.mock.calls.at(-1)?.[0].code).toBe("max-tokens")

        const duplicate = create({
            value: [{id: "same", label: "Same"}],
            onError
        })
        inputOf(duplicate).value = " same "
        dispatchKeyboard(inputOf(duplicate), "Enter")
        expect(onError.mock.calls.at(-1)?.[0].code).toBe("duplicate")

        const invalid = create({
            createToken: () => {
                throw new Error("host failure")
            },
            onError
        })
        inputOf(invalid).value = "Invalid"
        dispatchKeyboard(inputOf(invalid), "Enter")
        expect(onError.mock.calls.at(-1)?.[0].code).toBe("invalid-token")
        expect(tokensOf(invalid)).toHaveLength(0)
    })

    test("disabled and busy states prevent user mutations", () => {
        const onChange = jest.fn()
        const component = create({
            value: [{id: "one", label: "One"}],
            disabled: true,
            onChange
        })
        const input = inputOf(component)
        expect(input.disabled).toBe(true)
        input.value = "Two"
        dispatchKeyboard(input, "Enter")
        paste(input, "Two, Three")
        dispatchKeyboard(input, "Backspace")
        expect(component.getValue()).toHaveLength(1)
        expect(onChange).not.toHaveBeenCalled()

        component.setDisabled(false)
        component.setBusy(true)
        expect(input.readOnly).toBe(true)
        expect(component.element.getAttribute("aria-busy")).toBe("true")
        expect(
            component.element.querySelector<HTMLButtonElement>(
                "[data-token-remove]"
            )!.disabled
        ).toBe(true)
        dispatchKeyboard(input, "Backspace")
        expect(component.getValue()).toHaveLength(1)
    })

    test("destroy is idempotent and ignores later host or user changes", () => {
        const onChange = jest.fn()
        const component = create({onChange})
        const input = inputOf(component)
        const element = component.element
        component.destroy()
        component.destroy()
        component.setValue([{id: "late", label: "Late"}])
        input.value = "Late"
        dispatchKeyboard(input, "Enter")
        component.clear()

        expect(element.isConnected).toBe(false)
        expect(element.querySelector(".fw-token-input-token")).toBeNull()
        expect(component.getValue()).toEqual([])
        expect(onChange).not.toHaveBeenCalled()
    })
})
