import {jest} from "@jest/globals"
import {FileInputField} from "../src/file_input_field.js"
import {flushAsync} from "./helpers.js"

const selectNativeFiles = (field: FileInputField, files: File[]): void => {
    Object.defineProperty(field.input, "files", {
        configurable: true,
        value: files
    })
    field.input.dispatchEvent(new Event("change", {bubbles: true}))
}

describe("FileInputField", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    afterEach(() => {
        jest.restoreAllMocks()
    })

    test("renders a labelled native input with accept, multiple and descriptions", () => {
        const field = new FileInputField({
            label: "Upload manuscript",
            description: "PDF files only.",
            accept: ".pdf,application/pdf",
            multiple: true,
            name: "manuscript"
        })
        document.body.appendChild(field.element)

        expect(field.input.type).toBe("file")
        expect(field.input.accept).toBe(".pdf,application/pdf")
        expect(field.input.multiple).toBe(true)
        expect(field.input.name).toBe("manuscript")
        expect(field.input.labels?.[0]?.textContent).toBe("Upload manuscript")
        expect(field.input.getAttribute("aria-describedby")).toContain(
            field.element.querySelector(".fw-file-input-description")?.id
        )
        expect(
            field.element.querySelector(".fw-file-input-empty")?.textContent
        ).toBe("No file selected")
        expect(
            document.head.querySelector(
                'link[href="css/fwtoolkit/file_input_field.css"]'
            )
        ).not.toBeNull()
    })

    test("shows selected names as text and never injects filename markup", () => {
        const onChange = jest.fn()
        const field = new FileInputField({multiple: true, onChange})
        const firstName = "<img src=x onerror=alert(1)>.txt"
        const files = [
            new File(["a"], firstName),
            new File(["b"], "notes & drafts.txt")
        ]
        selectNativeFiles(field, files)

        const names = Array.from(
            field.element.querySelectorAll(".fw-file-input-files li")
        ).map(item => item.textContent)
        expect(names).toEqual([firstName, "notes & drafts.txt"])
        expect(field.element.querySelector("img")).toBeNull()
        expect(field.getFiles()).toEqual(files)
        expect(onChange).toHaveBeenCalledWith(files, {valid: true, message: ""})
    })

    test("normalizes validation results and exposes an accessible error", () => {
        const field = new FileInputField({
            validate: files =>
                files[0]?.name.endsWith(".pdf")
                    ? true
                    : {valid: false, message: "Only <PDF> files are accepted."}
        })
        const file = new File(["x"], "manuscript.doc")
        selectNativeFiles(field, [file])

        const error = field.element.querySelector(".fw-file-input-error")
        expect(error?.textContent).toBe("Only <PDF> files are accepted.")
        expect(error?.hidden).toBe(false)
        expect(field.input.getAttribute("aria-invalid")).toBe("true")
        expect(field.input.getAttribute("aria-errormessage")).toBe(error?.id)
        expect(field.element.classList.contains("fw-invalid")).toBe(true)
        expect(
            field.element.querySelector(".fw-file-input-files")?.textContent
        ).toContain(file.name)
    })

    test.each([
        ["boolean", () => false as const, "Please select a valid file."],
        ["string", () => "A custom error", "A custom error"],
        [
            "object",
            () => ({valid: false, message: "Object error"}),
            "Object error"
        ]
    ])("supports %s validation failures", (_name, validate, message) => {
        const field = new FileInputField({validate})
        selectNativeFiles(field, [new File(["x"], "bad.txt")])
        expect(
            field.element.querySelector(".fw-file-input-error")?.textContent
        ).toBe(message)
    })

    test("contains thrown validation errors without exposing exception details", () => {
        const field = new FileInputField({
            validate: () => {
                throw new Error("secret validator detail")
            }
        })
        selectNativeFiles(field, [new File(["x"], "bad.txt")])
        expect(
            field.element.querySelector(".fw-file-input-error")?.textContent
        ).toBe("The selected files could not be validated.")
        expect(field.element.textContent).not.toContain(
            "secret validator detail"
        )
    })

    test("clear and reset restore programmatic and initial selections", () => {
        const initial = new File(["initial"], "initial.txt")
        const field = new FileInputField({initialFiles: [initial]})
        expect(field.getFiles()).toEqual([initial])

        field.setFiles([new File(["next"], "next.txt")])
        expect(field.getFiles()[0]?.name).toBe("next.txt")
        field.clear()
        expect(field.getFiles()).toEqual([])
        expect(field.input.value).toBe("")
        field.reset()
        expect(field.getFiles()).toEqual([initial])
    })

    test("clear and reset buttons notify with the new validated selection", () => {
        const onChange = jest.fn()
        const initial = new File(["initial"], "initial.txt")
        const field = new FileInputField({initialFiles: [initial], onChange})
        const clear = Array.from(field.element.querySelectorAll("button")).find(
            button => button.textContent === "Clear"
        ) as HTMLButtonElement
        clear.click()
        expect(onChange).toHaveBeenLastCalledWith([], {
            valid: true,
            message: ""
        })

        const reset = Array.from(field.element.querySelectorAll("button")).find(
            button => button.textContent === "Reset"
        ) as HTMLButtonElement
        reset.click()
        expect(onChange).toHaveBeenLastCalledWith([initial], {
            valid: true,
            message: ""
        })
    })

    test("limits host and native selections for a single-file field", () => {
        const field = new FileInputField()
        const first = new File(["1"], "one.txt")
        const second = new File(["2"], "two.txt")
        field.setFiles([first, second])
        expect(field.getFiles()).toEqual([first])
        selectNativeFiles(field, [first, second])
        expect(field.getFiles()).toEqual([first])
    })

    test("uses a host picker callback and supports asynchronous file delivery", async () => {
        let resolvePick: (files: File[]) => void = () => {}
        const onPick = jest.fn(
            () =>
                new Promise<File[]>(resolve => {
                    resolvePick = resolve
                })
        )
        const onChange = jest.fn()
        const field = new FileInputField({onPick, onChange})
        const nativeClick = jest.spyOn(field.input, "click")

        field.input.dispatchEvent(
            new MouseEvent("click", {bubbles: true, cancelable: true})
        )
        expect(onPick).toHaveBeenCalledTimes(1)
        expect(nativeClick).not.toHaveBeenCalled()
        expect(field.input.disabled).toBe(true)
        expect(field.element.getAttribute("aria-busy")).toBe("true")

        const file = new File(["host"], "host.txt")
        resolvePick([file])
        await flushAsync()
        expect(field.getFiles()).toEqual([file])
        expect(onChange).toHaveBeenCalledWith([file], {
            valid: true,
            message: ""
        })
        expect(field.input.disabled).toBe(false)
        expect(field.element.getAttribute("aria-busy")).toBe("false")
    })

    test("host cancellation leaves the current selection unchanged", async () => {
        const field = new FileInputField({onPick: () => undefined})
        const file = new File(["x"], "keep.txt")
        field.setFiles([file])
        field.input.dispatchEvent(
            new MouseEvent("click", {bubbles: true, cancelable: true})
        )
        await flushAsync()
        expect(field.getFiles()).toEqual([file])
    })

    test("host cancellation preserves validation for the unchanged selection", async () => {
        const field = new FileInputField({
            validate: () => ({
                valid: false,
                message: "Only PDF files are accepted."
            }),
            onPick: () => undefined
        })
        const file = new File(["x"], "invalid.txt")
        field.setFiles([file])
        field.input.dispatchEvent(
            new MouseEvent("click", {bubbles: true, cancelable: true})
        )
        await flushAsync()
        expect(field.getFiles()).toEqual([file])
        expect(
            field.element.querySelector(".fw-file-input-error")?.textContent
        ).toBe("Only PDF files are accepted.")
        expect(field.input.getAttribute("aria-invalid")).toBe("true")
    })

    test("host picker failures become safe validation errors", async () => {
        const field = new FileInputField({
            onPick: () => {
                throw new Error("private picker detail")
            }
        })
        field.input.dispatchEvent(
            new MouseEvent("click", {bubbles: true, cancelable: true})
        )
        await flushAsync()
        expect(
            field.element.querySelector(".fw-file-input-error")?.textContent
        ).toBe("The file picker could not be opened.")
        expect(field.element.textContent).not.toContain("private picker detail")
        expect(field.input.disabled).toBe(false)
    })

    test("disabled and busy states disable every interactive control", async () => {
        let resolvePick: (files: File[]) => void = () => {}
        const field = new FileInputField({
            initialFiles: [new File(["x"], "initial.txt")],
            onPick: () =>
                new Promise<File[]>(resolve => {
                    resolvePick = resolve
                })
        })
        field.setDisabled(true)
        expect(field.input.disabled).toBe(true)
        expect(
            Array.from(field.element.querySelectorAll("button")).every(
                button => button.disabled
            )
        ).toBe(true)
        field.input.dispatchEvent(
            new MouseEvent("click", {bubbles: true, cancelable: true})
        )
        expect(field.element.getAttribute("aria-busy")).toBe("false")

        field.setDisabled(false)
        field.setBusy(true)
        expect(field.element.classList.contains("fw-busy")).toBe(true)
        expect(field.input.disabled).toBe(true)
        field.setBusy(false)
        expect(field.input.disabled).toBe(false)
        resolvePick([])
        await flushAsync()
    })

    test("setError can present and clear host-provided errors", () => {
        const field = new FileInputField()
        field.setError("Server rejected this file.")
        expect(field.input.getAttribute("aria-invalid")).toBe("true")
        field.setError("")
        expect(field.input.hasAttribute("aria-invalid")).toBe(false)
        expect(
            field.element.querySelector(".fw-file-input-error")?.hidden
        ).toBe(true)
    })

    test("repeated initialization is isolated and destroy is idempotent", () => {
        const first = new FileInputField({label: "First"})
        const second = new FileInputField({label: "Second"})
        document.body.append(first.element, second.element)
        expect(first.input.id).not.toBe(second.input.id)
        first.setFiles([new File(["x"], "first.txt")])
        expect(second.getFiles()).toEqual([])

        first.destroy()
        first.destroy()
        expect(first.element.isConnected).toBe(false)
        expect(second.element.isConnected).toBe(true)
        expect(first.getFiles()).toEqual([])
        second.destroy()
    })
})
