import {jest} from "@jest/globals"
import {
    ImagePreviewField,
    ImagePreviewValue
} from "../src/image_preview_field.js"
import {activateWithKeyboard, flushAsync} from "./helpers.js"

const hostile = '<img src=x onerror="alert(1)"> "quoted"'

const createField = (
    options: Partial<ConstructorParameters<typeof ImagePreviewField>[0]> = {}
) => {
    const dom = document.createElement("div")
    document.body.appendChild(dom)
    const field = new ImagePreviewField({dom, ...options})
    return {dom, field}
}

describe("ImagePreviewField", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders escaped metadata and rejects executable image URLs", () => {
        const {dom} = createField({
            value: {
                id: "one",
                url: "javascript:alert(1)",
                title: hostile,
                alt: hostile,
                width: 640,
                height: 480
            }
        })
        expect(dom.querySelector("img")).toBeNull()
        expect(dom.querySelector(".fw-image-preview-title")?.textContent).toBe(
            hostile
        )
        expect(dom.querySelector("textarea")?.value).toBe(hostile)
        expect(dom.querySelector(".fw-image-preview-meta")?.textContent).toBe(
            "640 × 480"
        )
        expect(dom.querySelector("[role='alert']")?.textContent).toContain(
            "could not be loaded"
        )
    })

    test("alt text updates emit host-owned values", () => {
        const onChange = jest.fn()
        const {dom, field} = createField({
            value: {
                id: "one",
                url: "https://example.com/image.png",
                alt: "Old"
            },
            onChange
        })
        const alt = dom.querySelector<HTMLTextAreaElement>("[data-image-alt]")!
        alt.value = "Updated description"
        alt.dispatchEvent(new Event("input", {bubbles: true}))
        expect(field.getValue()?.alt).toBe("Updated description")
        expect(onChange).toHaveBeenLastCalledWith(
            expect.objectContaining({alt: "Updated description"})
        )
        expect(dom.querySelector("img")?.alt).toBe("Updated description")
        expect(
            dom
                .querySelector("[data-image-action='remove']")
                ?.getAttribute("aria-label")
        ).toBe("Remove: Updated description")
    })

    test("image failures show a safe fallback and notify the host", () => {
        const onPreviewError = jest.fn()
        const {dom} = createField({
            value: {
                id: "one",
                url: "https://example.com/missing.png",
                alt: "Missing"
            },
            onPreviewError
        })
        dom.querySelector("[data-image-preview]")?.dispatchEvent(
            new Event("error")
        )
        expect(dom.querySelector("[data-image-preview]")).toBeNull()
        expect(dom.querySelector(".fw-image-preview-fallback")).not.toBeNull()
        expect(onPreviewError).toHaveBeenCalledWith(
            expect.objectContaining({id: "one"})
        )
    })

    test("ignores stale image errors after replacement or teardown", () => {
        const onPreviewError = jest.fn()
        const {dom, field} = createField({
            value: {
                id: "old",
                url: "https://example.com/old.png",
                alt: "Old"
            },
            onPreviewError
        })
        const oldImage = dom.querySelector<HTMLImageElement>(
            "[data-image-preview]"
        )!
        field.setValue({
            id: "new",
            url: "https://example.com/new.png",
            alt: "New"
        })
        const newImage = dom.querySelector("[data-image-preview]")
        oldImage.dispatchEvent(new Event("error"))
        expect(onPreviewError).not.toHaveBeenCalled()
        expect(dom.querySelector("[data-image-preview]")).toBe(newImage)
        expect(dom.querySelector(".fw-image-preview-fallback")).toBeNull()

        field.destroy()
        newImage?.dispatchEvent(new Event("error"))
        expect(onPreviewError).not.toHaveBeenCalled()
        expect(dom.children).toHaveLength(0)
    })

    test("picker cancellation and errors leave explicit states", async () => {
        const onChoose = jest
            .fn<() => Promise<ImagePreviewValue>>()
            .mockRejectedValueOnce(new Error(hostile))
            .mockResolvedValueOnce({
                id: "two",
                url: "https://example.com/recovered.png",
                alt: "Recovered"
            })
        const {dom, field} = createField({onChoose})
        const choose = () =>
            dom.querySelector<HTMLButtonElement>(
                "[data-image-action='choose']"
            )!
        choose().click()
        await flushAsync()
        expect(dom.querySelector("[role='alert']")?.textContent).toBe(
            "Unable to load image"
        )
        expect(dom.textContent).not.toContain(hostile)
        choose().click()
        await flushAsync()
        expect(field.getValue()?.id).toBe("two")
        expect(dom.querySelector("[role='alert']")).toBeNull()
        expect(document.activeElement).toBe(choose())
    })

    test("duplicate picks are blocked and removal is keyboard operable", async () => {
        let resolve!: (value: ImagePreviewValue) => void
        const onChoose = jest.fn(
            () =>
                new Promise<ImagePreviewValue>(next => {
                    resolve = next
                })
        )
        const {dom, field} = createField({onChoose})
        const choose = dom.querySelector<HTMLButtonElement>(
            "[data-image-action='choose']"
        )!
        choose.click()
        choose.click()
        expect(onChoose).toHaveBeenCalledTimes(1)
        resolve({id: "two", url: "https://example.com/image.png", alt: "Image"})
        await flushAsync()
        activateWithKeyboard(
            dom.querySelector<HTMLButtonElement>(
                "[data-image-action='remove']"
            )!
        )
        expect(field.getValue()).toBeNull()
        expect(document.activeElement).toBe(
            dom.querySelector("[data-image-action='choose']")
        )
        field.destroy()
        expect(dom.children).toHaveLength(0)
    })
})
