import {jest} from "@jest/globals"

import {CheckableList} from "../src/checkable_list.js"

describe("CheckableList", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders options with initial selection", () => {
        const dom = document.createElement("div")
        const list = new CheckableList({
            dom,
            options: [
                {id: 1, label: "One"},
                {id: 2, label: "Two"}
            ],
            initialValue: [1]
        })
        const items = dom.querySelectorAll(".fw-checkable-label")
        expect(items.length).toBe(2)
        expect(items[0].classList.contains("fw-checked")).toBe(true)
        expect(items[1].classList.contains("fw-checked")).toBe(false)
        expect(list.value).toEqual([1])
    })

    test("single selection switches value", () => {
        const dom = document.createElement("div")
        const list = new CheckableList({
            dom,
            options: [
                {id: 1, label: "One"},
                {id: 2, label: "Two"}
            ],
            initialValue: [1]
        })
        const items = dom.querySelectorAll(".fw-checkable-label")
        ;(items[1] as HTMLElement).click()
        expect(list.value).toEqual([2])
        expect(items[0].classList.contains("fw-checked")).toBe(false)
    })

    test("multiple selection accumulates values", () => {
        const dom = document.createElement("div")
        const list = new CheckableList({
            dom,
            options: [
                {id: 1, label: "One"},
                {id: 2, label: "Two"}
            ],
            multiple: true
        })
        const items = dom.querySelectorAll(".fw-checkable-label")
        ;(items[0] as HTMLElement).click()
        ;(items[1] as HTMLElement).click()
        expect(list.value).toEqual([1, 2])
    })
})

describe("CheckableList keyboard and assistive access", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders a labelled checkbox for every option", () => {
        const dom = document.createElement("div")
        new CheckableList({
            dom,
            options: [
                {id: 1, label: "One"},
                {id: 2, label: "Two"}
            ],
            initialValue: [2]
        })
        const inputs = dom.querySelectorAll<HTMLInputElement>(
            ".fw-checkable-input"
        )
        expect(inputs.length).toBe(2)
        expect(inputs[0].type).toBe("checkbox")
        expect(inputs[0].getAttribute("aria-label")).toBe("One")
        expect(inputs[1].checked).toBe(true)
    })

    test("toggles from the keyboard via the native checkbox change event", () => {
        const onChange = jest.fn()
        const dom = document.createElement("div")
        const list = new CheckableList({
            dom,
            options: [
                {id: 1, label: "One"},
                {id: 2, label: "Two"}
            ],
            multiple: true,
            onChange
        })
        const inputs = dom.querySelectorAll<HTMLInputElement>(
            ".fw-checkable-input"
        )
        inputs[0].checked = true
        inputs[0].dispatchEvent(new Event("change", {bubbles: true}))
        expect(list.value).toEqual([1])
        expect(onChange).toHaveBeenLastCalledWith([1])
        inputs[1].checked = true
        inputs[1].dispatchEvent(new Event("change", {bubbles: true}))
        expect(list.value).toEqual([1, 2])
    })

    test("single selection clears other checkboxes", () => {
        const dom = document.createElement("div")
        const list = new CheckableList({
            dom,
            options: [
                {id: 1, label: "One"},
                {id: 2, label: "Two"}
            ],
            initialValue: [1]
        })
        const inputs = dom.querySelectorAll<HTMLInputElement>(
            ".fw-checkable-input"
        )
        inputs[1].checked = true
        inputs[1].dispatchEvent(new Event("change", {bubbles: true}))
        expect(list.value).toEqual([2])
        expect(inputs[0].checked).toBe(false)
    })
})
