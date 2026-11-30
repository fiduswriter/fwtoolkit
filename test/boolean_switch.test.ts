import {jest} from "@jest/globals"
import {BooleanSwitch} from "../src/boolean_switch.js"
import {activateWithKeyboard, focus} from "./helpers.js"

describe("BooleanSwitch", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    afterEach(() => {
        jest.restoreAllMocks()
    })

    test("renders one real checkbox with label, description and visible state", () => {
        const field = new BooleanSwitch({
            label: "Track changes",
            description: "Show edits made by collaborators.",
            checked: true
        })
        document.body.appendChild(field.element)

        expect(
            field.element.querySelectorAll('input[type="checkbox"]').length
        ).toBe(1)
        expect(field.element.querySelectorAll("[role='switch']").length).toBe(1)
        expect(field.input.labels?.[0]?.textContent).toContain("Track changes")
        expect(field.input.getAttribute("aria-describedby")).toBe(
            field.element.querySelector(".fw-boolean-switch-description")?.id
        )
        expect(field.input.getAttribute("aria-checked")).toBe("true")
        expect(
            field.element.querySelector(".fw-boolean-switch-state")?.textContent
        ).toBe("On")
        expect(
            document.head.querySelector(
                'link[href="css/fwtoolkit/boolean_switch.css"]'
            )
        ).not.toBeNull()
    })

    test("native mouse and keyboard activation emit change callbacks", () => {
        const onChange = jest.fn()
        const field = new BooleanSwitch({label: "Notifications", onChange})
        document.body.appendChild(field.element)

        field.input.click()
        expect(field.checked).toBe(true)
        expect(onChange).toHaveBeenLastCalledWith(true)
        expect(
            field.element.querySelector(".fw-boolean-switch-state")?.textContent
        ).toBe("On")

        focus(field.input)
        activateWithKeyboard(field.input, " ")
        expect(field.checked).toBe(false)
        expect(onChange).toHaveBeenLastCalledWith(false)
    })

    test("clicking the visible label toggles the backing checkbox", () => {
        const field = new BooleanSwitch({label: "Enabled"})
        document.body.appendChild(field.element)
        ;(field.element.querySelector("label") as HTMLLabelElement).click()
        expect(field.checked).toBe(true)
    })

    test("checked setter and setChecked update state without emitting change", () => {
        const onChange = jest.fn()
        const field = new BooleanSwitch({onChange})
        field.checked = true
        expect(field.input.checked).toBe(true)
        field.setChecked(false)
        expect(field.checked).toBe(false)
        expect(field.input.getAttribute("aria-checked")).toBe("false")
        expect(
            field.element.querySelector(".fw-boolean-switch-state")?.textContent
        ).toBe("Off")
        expect(onChange).not.toHaveBeenCalled()
    })

    test("disabled state is enforced by the native checkbox", () => {
        const onChange = jest.fn()
        const field = new BooleanSwitch({disabled: true, onChange})
        document.body.appendChild(field.element)
        expect(field.input.disabled).toBe(true)
        expect(field.element.getAttribute("aria-disabled")).toBe("true")
        field.input.click()
        expect(field.checked).toBe(false)
        expect(onChange).not.toHaveBeenCalled()

        field.setDisabled(false)
        expect(field.input.disabled).toBe(false)
        field.input.click()
        expect(field.checked).toBe(true)
        expect(onChange).toHaveBeenCalledWith(true)
    })

    test("custom on and off labels remain text, not markup", () => {
        const field = new BooleanSwitch({
            checked: true,
            onLabel: "<b>Active</b>",
            offLabel: "<i>Inactive</i>"
        })
        expect(
            field.element.querySelector(".fw-boolean-switch-state")?.textContent
        ).toBe("<b>Active</b>")
        expect(field.element.querySelector("b")).toBeNull()
        field.setChecked(false)
        expect(
            field.element.querySelector(".fw-boolean-switch-state")?.textContent
        ).toBe("<i>Inactive</i>")
        expect(field.element.querySelector("i")).toBeNull()
    })

    test("repeated initialization has unique ids and destroy removes listeners", () => {
        const onChange = jest.fn()
        const first = new BooleanSwitch({onChange})
        const second = new BooleanSwitch()
        document.body.append(first.element, second.element)
        expect(first.input.id).not.toBe(second.input.id)
        first.destroy()
        first.destroy()
        expect(first.element.isConnected).toBe(false)
        first.input.click()
        expect(onChange).not.toHaveBeenCalled()
        expect(second.element.isConnected).toBe(true)
        second.destroy()
    })
})
