import {jest} from "@jest/globals"

import {
    RemoteOption,
    RemoteOptionsField,
    RemoteOptionsFieldOptions,
    RemoteOptionsLoader
} from "../src/remote_options_field.js"
import {dispatchKeyboard, focus, getLiveRegions} from "./helpers.js"

const hostile = '<img src=x onerror="alert(1)"> & "quoted"'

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
    await Promise.resolve()
}

describe("RemoteOptionsField", () => {
    const components: RemoteOptionsField[] = []

    const create = (
        options: Partial<
            Omit<RemoteOptionsFieldOptions, "dom" | "loadOptions">
        > & {loadOptions?: RemoteOptionsLoader} = {}
    ): RemoteOptionsField => {
        const dom = document.createElement("div")
        document.body.appendChild(dom)
        const component = new RemoteOptionsField({
            dom,
            loadOptions: async () => [],
            ...options
        })
        components.push(component)
        return component
    }

    const inputOf = (field: RemoteOptionsField): HTMLInputElement =>
        field.element.querySelector<HTMLInputElement>(
            ".fw-remote-options-field-input"
        )!
    const optionsOf = (field: RemoteOptionsField): HTMLElement[] =>
        Array.from(
            field.element.querySelectorAll<HTMLElement>(
                ".fw-remote-options-field-option"
            )
        )
    const typeQuery = (input: HTMLInputElement, query: string): void => {
        input.value = query
        input.dispatchEvent(new Event("input", {bubbles: true}))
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

    test("debounces, aborts superseded requests, and ignores stale responses", async () => {
        const requests: Array<{
            query: string
            signal: AbortSignal
            result: ReturnType<typeof deferred<RemoteOption[]>>
        }> = []
        const loadOptions = jest.fn<RemoteOptionsLoader>((query, signal) => {
            const result = deferred<RemoteOption[]>()
            requests.push({query, signal, result})
            return result.promise
        })
        const field = create({loadOptions, debounceMs: 100})
        const input = inputOf(field)
        focus(input)
        jest.advanceTimersByTime(99)
        expect(loadOptions).not.toHaveBeenCalled()
        jest.advanceTimersByTime(1)
        expect(requests[0].query).toBe("")

        typeQuery(input, "a")
        expect(requests[0].signal.aborted).toBe(true)
        jest.advanceTimersByTime(100)
        expect(requests[1].query).toBe("a")
        requests[0].result.resolve([{value: "stale", label: "Stale"}])
        await flushPromises()
        expect(optionsOf(field)).toHaveLength(0)

        requests[1].result.resolve([
            {value: '"><script>alert(1)</script>', label: hostile},
            {
                value: "safe",
                label: "Safe option",
                description: hostile
            }
        ])
        await flushPromises()
        expect(optionsOf(field)).toHaveLength(2)
        expect(field.element.querySelector("img, script")).toBeNull()
        expect(optionsOf(field)[0].textContent).toContain(hostile)
        expect(optionsOf(field)[1].textContent).toContain(hostile)
        expect(input.getAttribute("aria-expanded")).toBe("true")
        expect(input.getAttribute("aria-activedescendant")).toBe(
            optionsOf(field)[0].id
        )
        expect(
            field.element.querySelector<HTMLInputElement>(
                'input[type="hidden"]'
            )!.value
        ).toBe("")
    })

    test("ignores a superseded rejection without showing an error", async () => {
        const first = deferred<RemoteOption[]>()
        const second = deferred<RemoteOption[]>()
        const onError = jest.fn()
        const loadOptions = jest
            .fn<RemoteOptionsLoader>()
            .mockReturnValueOnce(first.promise)
            .mockReturnValueOnce(second.promise)
        const field = create({loadOptions, debounceMs: 0, onError})
        const input = inputOf(field)
        focus(input)
        typeQuery(input, "new")
        first.reject(new Error("stale failure"))
        await flushPromises()

        expect(onError).not.toHaveBeenCalled()
        expect(
            field.element
                .querySelector("[data-remote-popup]")!
                .getAttribute("data-state")
        ).toBe("loading")
        second.resolve([])
        await flushPromises()
        expect(
            field.element
                .querySelector("[data-remote-popup]")!
                .getAttribute("data-state")
        ).toBe("empty")
    })

    test("shows loading and empty states with accessible status", async () => {
        const result = deferred<RemoteOption[]>()
        const field = create({
            loadOptions: () => result.promise,
            debounceMs: 0
        })
        const input = inputOf(field)
        focus(input)
        expect(field.element.getAttribute("aria-busy")).toBe("true")
        expect(
            field.element.querySelector("[data-remote-state]")!.textContent
        ).toBe("Loading options…")
        result.resolve([])
        await flushPromises()

        expect(field.element.getAttribute("aria-busy")).toBe("false")
        expect(
            field.element.querySelector("[data-remote-state]")!.textContent
        ).toBe("No options found.")
        expect(
            field.element.querySelector<HTMLElement>(
                ".fw-remote-options-field-listbox"
            )!.hidden
        ).toBe(true)
        expect(getLiveRegions(field.element).at(-1)!.textContent).toBe(
            "No options found."
        )
    })

    test("shows a generic error and retries immediately", async () => {
        const loadOptions = jest
            .fn<RemoteOptionsLoader>()
            .mockRejectedValueOnce(new Error(hostile))
            .mockResolvedValueOnce([{value: "ok", label: "Recovered"}])
        const onError = jest.fn()
        const field = create({loadOptions, debounceMs: 0, onError})
        focus(inputOf(field))
        await flushPromises()

        expect(onError).toHaveBeenCalledWith(
            expect.objectContaining({message: hostile})
        )
        expect(field.element.textContent).not.toContain(hostile)
        expect(
            field.element.querySelector("[data-remote-state]")!.textContent
        ).toBe("Options could not be loaded.")
        const outside = document.createElement("button")
        document.body.appendChild(outside)
        focus(outside)
        expect(
            field.element.querySelector<HTMLElement>("[data-remote-popup]")!
                .hidden
        ).toBe(true)
        focus(inputOf(field))
        expect(
            field.element.querySelector<HTMLElement>("[data-remote-popup]")!
                .hidden
        ).toBe(false)
        const retry = field.element.querySelector<HTMLButtonElement>(
            "[data-remote-retry]"
        )!
        expect(retry.hidden).toBe(false)
        retry.click()
        expect(loadOptions).toHaveBeenCalledTimes(2)
        await flushPromises()
        expect(optionsOf(field)[0].textContent!.trim()).toBe("Recovered")
        expect(retry.hidden).toBe(true)
    })

    test("supports combobox navigation and host-controlled selection", async () => {
        const options: RemoteOption[] = [
            {value: "alpha", label: "Alpha"},
            {value: "beta", label: "Beta"},
            {value: "gamma", label: "Gamma"}
        ]
        const initial = {value: "beta", label: "Beta"}
        const onChange = jest.fn()
        const field = create({
            value: initial,
            loadOptions: async () => options,
            debounceMs: 0,
            onChange
        })
        const input = inputOf(field)
        focus(input)
        await flushPromises()
        expect(input.getAttribute("aria-activedescendant")).toBe(
            optionsOf(field)[1].id
        )

        dispatchKeyboard(input, "ArrowDown")
        expect(input.getAttribute("aria-activedescendant")).toBe(
            optionsOf(field)[2].id
        )
        dispatchKeyboard(input, "Home")
        expect(input.getAttribute("aria-activedescendant")).toBe(
            optionsOf(field)[0].id
        )
        dispatchKeyboard(input, "ArrowUp")
        expect(input.getAttribute("aria-activedescendant")).toBe(
            optionsOf(field)[2].id
        )
        dispatchKeyboard(input, "End")
        dispatchKeyboard(input, "Enter")
        expect(onChange).toHaveBeenCalledWith(options[2])
        expect(field.getValue()).toEqual(initial)
        expect(input.getAttribute("aria-expanded")).toBe("false")

        field.setValue(options[2])
        expect(input.value).toBe("Gamma")
        expect(
            field.element.querySelector<HTMLInputElement>(
                'input[type="hidden"]'
            )!.value
        ).toBe("gamma")
        typeQuery(input, "unfinished")
        dispatchKeyboard(input, "Escape")
        expect(input.value).toBe("Gamma")
        expect(input.getAttribute("aria-expanded")).toBe("false")
        await flushPromises()
        expect(optionsOf(field)).toHaveLength(0)
    })

    test("supports pointer selection, clearing, and hostile selected values", async () => {
        const selected = {value: '"><img src=x>', label: hostile}
        const onChange = jest.fn()
        const field = create({
            value: selected,
            loadOptions: async () => [
                {value: "one", label: "One"},
                {value: "two", label: "Two"}
            ],
            debounceMs: 0,
            onChange
        })
        const input = inputOf(field)
        expect(field.element.querySelector("img")).toBeNull()
        expect(input.value).toBe(hostile)
        expect(
            field.element.querySelector<HTMLInputElement>(
                'input[type="hidden"]'
            )!.value
        ).toBe(selected.value)
        focus(input)
        await flushPromises()
        optionsOf(field)[1].click()
        expect(onChange).toHaveBeenLastCalledWith({value: "two", label: "Two"})
        expect(field.getValue()).toEqual(selected)

        field.setValue({value: "two", label: "Two"})
        field.element
            .querySelector<HTMLButtonElement>("[data-remote-clear]")!
            .click()
        expect(onChange).toHaveBeenLastCalledWith(null)
        expect(field.getValue()).toEqual({value: "two", label: "Two"})
    })

    test("enforces minimum query length and disabled/busy states", async () => {
        const loadOptions = jest.fn<RemoteOptionsLoader>(async () => [])
        const field = create({
            loadOptions,
            debounceMs: 25,
            minQueryLength: 2
        })
        const input = inputOf(field)
        focus(input)
        typeQuery(input, "a")
        jest.advanceTimersByTime(25)
        expect(loadOptions).not.toHaveBeenCalled()
        typeQuery(input, "ab")
        jest.advanceTimersByTime(25)
        expect(loadOptions).toHaveBeenCalledWith("ab", expect.any(AbortSignal))

        field.setDisabled(true)
        expect(input.disabled).toBe(true)
        field.setDisabled(false)
        field.setBusy(true)
        expect(input.readOnly).toBe(true)
        expect(field.element.getAttribute("aria-busy")).toBe("true")
        const calls = loadOptions.mock.calls.length
        typeQuery(input, "blocked")
        jest.advanceTimersByTime(25)
        expect(loadOptions).toHaveBeenCalledTimes(calls)
    })

    test("busy and destroy invalidate in-flight work without DOM updates", async () => {
        const requests: Array<{
            signal: AbortSignal
            result: ReturnType<typeof deferred<RemoteOption[]>>
        }> = []
        const onError = jest.fn()
        const field = create({
            debounceMs: 0,
            onError,
            loadOptions: (_query, signal) => {
                const result = deferred<RemoteOption[]>()
                requests.push({signal, result})
                return result.promise
            }
        })
        const input = inputOf(field)
        focus(input)
        field.setBusy(true)
        const busyMarkup = field.element.innerHTML
        expect(requests[0].signal.aborted).toBe(true)
        requests[0].result.resolve([{value: "late", label: "Late"}])
        await flushPromises()
        expect(field.element.innerHTML).toBe(busyMarkup)
        expect(optionsOf(field)).toHaveLength(0)

        field.setBusy(false)
        typeQuery(input, "again")
        const element = field.element
        field.destroy()
        field.destroy()
        const destroyedMarkup = element.innerHTML
        expect(requests[1].signal.aborted).toBe(true)
        requests[1].result.reject(new Error("late failure"))
        await flushPromises()
        field.setValue({value: "later", label: "Later"})
        field.retry()
        field.focus()

        expect(element.isConnected).toBe(false)
        expect(element.innerHTML).toBe(destroyedMarkup)
        expect(onError).not.toHaveBeenCalled()
    })

    test("destroy cancels a pending debounce before the loader starts", () => {
        const loadOptions = jest.fn<RemoteOptionsLoader>(async () => [])
        const field = create({loadOptions, debounceMs: 100})
        field.focus()
        expect(loadOptions).not.toHaveBeenCalled()
        field.destroy()
        jest.advanceTimersByTime(100)

        expect(loadOptions).not.toHaveBeenCalled()
        expect(field.element.isConnected).toBe(false)
    })

    test("retries synchronous loader failures", async () => {
        const loadOptions = jest
            .fn<RemoteOptionsLoader>()
            .mockImplementationOnce(() => {
                throw new Error("sync failure")
            })
            .mockResolvedValueOnce([{value: "ok", label: "OK"}])
        const field = create({loadOptions, debounceMs: 0})
        field.focus()
        await flushPromises()
        expect(
            field.element
                .querySelector("[data-remote-popup]")!
                .getAttribute("data-state")
        ).toBe("error")
        field.retry()
        await flushPromises()
        expect(optionsOf(field)[0].textContent!.trim()).toBe("OK")
    })
})
