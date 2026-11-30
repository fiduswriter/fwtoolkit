import {jest} from "@jest/globals"
import {AttachmentList, AttachmentItem} from "../src/attachment_list.js"
import {activateWithKeyboard} from "./helpers.js"

const hostile = '<img src=x onerror="alert(1)"> "quoted"'

const createList = (
    options: Partial<ConstructorParameters<typeof AttachmentList>[0]> = {}
) => {
    const dom = document.createElement("div")
    document.body.appendChild(dom)
    const list = new AttachmentList({
        dom,
        items: [
            {
                id: "one",
                name: hostile,
                type: "text/plain",
                size: 2048,
                url: "https://example.com/file"
            }
        ],
        ...options
    })
    return {dom, list}
}

describe("AttachmentList", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders escaped names, metadata and safe links", () => {
        const {dom} = createList()
        expect(dom.querySelector("img")).toBeNull()
        expect(dom.querySelector(".fw-attachment-name")?.textContent).toBe(
            hostile
        )
        expect(dom.querySelector(".fw-attachment-meta")?.textContent).toContain(
            "2.0 KB"
        )
        expect(
            dom.querySelector(".fw-attachment-name")?.getAttribute("href")
        ).toBe("https://example.com/file")
    })

    test("does not render executable URLs", () => {
        const {dom} = createList({
            items: [{id: "one", name: "bad", url: "javascript:alert(1)"}]
        })
        expect(dom.querySelector("a")).toBeNull()
        expect(dom.querySelector(".fw-attachment-name")?.textContent).toBe(
            "bad"
        )
    })

    test("removes by keyboard and reports host callbacks", () => {
        const onChange = jest.fn()
        const onRemove = jest.fn()
        const {dom, list} = createList({onChange, onRemove})
        const remove = dom.querySelector<HTMLButtonElement>(
            ".fw-attachment-remove"
        )!
        activateWithKeyboard(remove)
        expect(list.getValue()).toEqual([])
        expect(onChange).toHaveBeenCalledWith([])
        expect(onRemove).toHaveBeenCalledWith(
            expect.objectContaining({id: "one", name: hostile})
        )
        expect(dom.querySelector('[role="status"]')?.textContent).toContain(
            "Removed"
        )
        expect(dom.querySelector(".fw-attachment-empty")).not.toBeNull()
        expect(document.activeElement).toBe(
            dom.querySelector(".fw-attachment-list")
        )
    })

    test("focuses the nearest surviving remove control after removal", () => {
        const {dom} = createList({
            items: [
                {id: "one", name: "One"},
                {id: "two", name: "Two"},
                {id: "three", name: "Three"}
            ]
        })
        const middle = dom.querySelector<HTMLButtonElement>(
            '[data-attachment-remove="two"]'
        )!
        activateWithKeyboard(middle)
        expect(document.activeElement).toBe(
            dom.querySelector('[data-attachment-remove="three"]')
        )
    })

    test("host open callback receives a copy without following the URL", () => {
        const onOpen = jest.fn()
        const {dom} = createList({onOpen})
        const event = new MouseEvent("click", {bubbles: true, cancelable: true})
        dom.querySelector(".fw-attachment-name")?.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(true)
        expect(onOpen).toHaveBeenCalledWith(
            expect.objectContaining({id: "one"})
        )
    })

    test("disabled state blocks removal and repeated updates replace items", () => {
        const {dom, list} = createList({disabled: true})
        const remove = dom.querySelector<HTMLButtonElement>(
            ".fw-attachment-remove"
        )!
        expect(remove.disabled).toBe(true)
        remove.click()
        expect(list.getValue()).toHaveLength(1)
        const next: AttachmentItem[] = [{id: "two", name: "Second"}]
        list.setItems(next)
        list.setItems(next)
        expect(dom.querySelectorAll(".fw-attachment-item")).toHaveLength(1)
        expect(dom.textContent).toContain("Second")
        list.destroy()
        expect(dom.children).toHaveLength(0)
    })
})
