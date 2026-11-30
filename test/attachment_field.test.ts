import {jest} from "@jest/globals"
import {AttachmentField} from "../src/attachment_field.js"
import {activateWithKeyboard, flushAsync} from "./helpers.js"

const createField = (
    options: Partial<ConstructorParameters<typeof AttachmentField>[0]> = {}
) => {
    const dom = document.createElement("div")
    document.body.appendChild(dom)
    const field = new AttachmentField({dom, ...options})
    return {dom, field}
}

const click = (element: Element | null): void => {
    element?.dispatchEvent(
        new MouseEvent("click", {bubbles: true, cancelable: true})
    )
}

describe("AttachmentField", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("adds validated files and existing attachments through one value", async () => {
        const onChange = jest.fn()
        const onFileAdded = jest.fn()
        const onPick = jest.fn(async () => [file])
        const file = new File(["hello"], "notes.txt", {type: "text/plain"})
        const {field} = createField({
            items: [{id: "remote", name: "Existing"}],
            onPick,
            onChange,
            onFileAdded
        })
        const input = field.dom.querySelector<HTMLInputElement>(
            ".fw-file-input-native"
        )!
        expect(input.disabled).toBe(false)
        expect(input.isConnected).toBe(true)
        input.dispatchEvent(
            new MouseEvent("click", {bubbles: true, cancelable: true})
        )
        await flushAsync()
        expect(onPick).toHaveBeenCalledTimes(1)
        expect(field.getValue()).toEqual([
            {id: "remote", name: "Existing"},
            {
                id: "file-1",
                name: "notes.txt",
                size: 5,
                type: "text/plain"
            }
        ])
        expect(onFileAdded).toHaveBeenCalledWith(file, {
            id: "file-1",
            name: "notes.txt",
            size: 5,
            type: "text/plain"
        })
        expect(onChange).toHaveBeenLastCalledWith(field.getValue())
    })

    test("rejects invalid files without replacing existing attachments", async () => {
        const onChange = jest.fn()
        const {dom, field} = createField({
            items: [{id: "kept", name: "Kept"}],
            multiple: true,
            onPick: () => [
                new File(["x"], "bad.exe", {type: "application/x-msdownload"})
            ],
            validate: files =>
                files.every(file => file.type === "text/plain") ||
                "Only plain text is accepted",
            onChange
        })
        click(dom.querySelector(".fw-file-input-native"))
        await flushAsync()
        expect(field.getValue()).toEqual([{id: "kept", name: "Kept"}])
        expect(dom.querySelector("[role='alert']")).toBeNull()
        expect(dom.querySelector(".fw-file-input-error")?.textContent).toBe(
            "Only plain text is accepted"
        )
        expect(onChange).toHaveBeenLastCalledWith([{id: "kept", name: "Kept"}])
    })

    test("maps host attachment metadata and escapes hostile names", async () => {
        const hostile = '<img src=x onerror="alert(1)">'
        const {dom, field} = createField({
            onPick: () => [new File(["x"], hostile)],
            toAttachment: file => ({
                id: "host-id",
                name: file.name,
                type: "text/plain",
                url: "javascript:alert(1)"
            })
        })
        click(dom.querySelector(".fw-file-input-native"))
        await flushAsync()
        expect(field.getValue()[0]).toMatchObject({
            id: "host-id",
            name: hostile,
            type: "text/plain",
            url: "javascript:alert(1)"
        })
        expect(dom.querySelector("img")).toBeNull()
        expect(dom.querySelector(".fw-attachment-name")?.textContent).toBe(
            hostile
        )
    })

    test("removes items with a keyboard and keeps host values synchronized", () => {
        const onChange = jest.fn()
        const onRemove = jest.fn()
        const {dom, field} = createField({
            items: [
                {id: "a", name: "First"},
                {id: "b", name: "Second"}
            ],
            onRemove,
            onChange
        })
        activateWithKeyboard(
            dom.querySelector<HTMLButtonElement>(
                "[data-attachment-remove='a']"
            )!
        )
        expect(field.getValue()).toEqual([{id: "b", name: "Second"}])
        expect(onRemove).toHaveBeenCalledWith({id: "a", name: "First"})
        expect(onChange).toHaveBeenLastCalledWith([{id: "b", name: "Second"}])
    })

    test("setItems retains matching File objects and updates without notifying", async () => {
        const onChange = jest.fn()
        const file = new File(["x"], "x.txt", {type: "text/plain"})
        const {field} = createField({onPick: () => [file], onChange})
        field.dom
            .querySelector(".fw-file-input-native")
            ?.dispatchEvent(
                new MouseEvent("click", {bubbles: true, cancelable: true})
            )
        await flushAsync()
        onChange.mockClear()
        field.setItems([{id: "renamed", name: "Renamed"}])
        expect(field.getValue()).toEqual([{id: "renamed", name: "Renamed"}])
        expect(onChange).not.toHaveBeenCalled()
    })

    test("disabled state blocks both controls and destroy removes owned DOM", () => {
        const {dom, field} = createField({
            disabled: true,
            items: [{id: "a", name: "First"}]
        })
        expect(
            field.dom.querySelector<HTMLInputElement>("input")?.disabled
        ).toBe(true)
        expect(
            field.dom.querySelector<HTMLButtonElement>(
                "[data-attachment-remove]"
            )?.disabled
        ).toBe(true)
        field.destroy()
        expect(dom.children).toHaveLength(0)
    })
})
