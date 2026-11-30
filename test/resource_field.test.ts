import {jest} from "@jest/globals"
import {ResourceField, ResourceValue} from "../src/resource_field.js"
import {activateWithKeyboard, flushAsync} from "./helpers.js"

const hostile = '<img src=x onerror="alert(1)"> "quoted"'

const createField = (
    options: Partial<ConstructorParameters<typeof ResourceField>[0]> = {}
) => {
    const dom = document.createElement("div")
    document.body.appendChild(dom)
    const field = new ResourceField({dom, ...options})
    return {dom, field}
}

describe("ResourceField", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders escaped resource metadata and safe URLs", () => {
        const {dom} = createField({
            value: {
                id: "one",
                title: hostile,
                metadata: hostile,
                url: "javascript:alert(1)",
                imageUrl: "data:text/html,<script>alert(1)</script>"
            }
        })
        expect(dom.querySelector("img")).toBeNull()
        expect(dom.querySelector("a")).toBeNull()
        expect(dom.querySelector(".fw-resource-title")?.textContent).toBe(
            hostile
        )
        expect(dom.querySelector(".fw-resource-meta")?.textContent).toBe(
            hostile
        )
    })

    test("host picker cancellation keeps the field empty and usable", async () => {
        const onChange = jest.fn()
        const {dom, field} = createField({
            onChoose: async () => null,
            onChange
        })
        activateWithKeyboard(
            dom.querySelector<HTMLButtonElement>(
                "[data-resource-action='choose']"
            )!
        )
        await flushAsync()
        expect(field.getValue()).toBeNull()
        expect(onChange).toHaveBeenLastCalledWith(null)
        expect(dom.querySelector("[aria-busy='true']")).toBeNull()
        expect(
            dom.querySelector<HTMLButtonElement>(
                "[data-resource-action='choose']"
            )?.disabled
        ).toBe(false)
    })

    test("prevents duplicate picks and accepts a chosen value", async () => {
        let resolve!: (value: ResourceValue) => void
        const onChoose = jest.fn(
            () =>
                new Promise<ResourceValue>(next => {
                    resolve = next
                })
        )
        const {dom, field} = createField({onChoose})
        const button = dom.querySelector<HTMLButtonElement>(
            "[data-resource-action='choose']"
        )!
        button.click()
        button.click()
        expect(onChoose).toHaveBeenCalledTimes(1)
        expect(dom.querySelector("[aria-busy='true']")).not.toBeNull()
        resolve({id: "two", title: "Chosen resource"})
        await flushAsync()
        expect(field.getValue()).toEqual({id: "two", title: "Chosen resource"})
        expect(document.activeElement).toBe(
            dom.querySelector("[data-resource-action='choose']")
        )
    })

    test("shows safe picker errors and permits retry", async () => {
        const onChoose = jest
            .fn<() => Promise<ResourceValue>>()
            .mockRejectedValueOnce(new Error(hostile))
            .mockResolvedValueOnce({id: "ok", title: "Recovered"})
        const {dom, field} = createField({onChoose})
        const choose = () =>
            dom.querySelector<HTMLButtonElement>(
                "[data-resource-action='choose']"
            )!
        choose().click()
        await flushAsync()
        expect(dom.querySelector("[role='alert']")?.textContent).toBe(
            "Unable to load resource"
        )
        expect(dom.textContent).not.toContain(hostile)
        choose().click()
        await flushAsync()
        expect(field.getValue()?.title).toBe("Recovered")
    })

    test("validation, clear, disabled state and destroy are explicit", async () => {
        const onChange = jest.fn()
        const {dom, field} = createField({
            value: {id: "bad", title: "Invalid"},
            validate: () => "Host validation failed",
            onChange
        })
        expect(dom.querySelector("[role='alert']")?.textContent).toBe(
            "Host validation failed"
        )
        field.setDisabled(true)
        expect(
            dom.querySelector<HTMLButtonElement>(
                "[data-resource-action='remove']"
            )?.disabled
        ).toBe(true)
        field.setDisabled(false)
        activateWithKeyboard(
            dom.querySelector<HTMLButtonElement>(
                "[data-resource-action='remove']"
            )!
        )
        expect(field.getValue()).toBeNull()
        expect(onChange).toHaveBeenLastCalledWith(null)
        expect(document.activeElement).toBe(
            dom.querySelector(".fw-resource-field")
        )
        field.destroy()
        await flushAsync()
        expect(dom.children).toHaveLength(0)
    })
})
