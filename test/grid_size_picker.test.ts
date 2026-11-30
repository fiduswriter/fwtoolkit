import {jest} from "@jest/globals"

import {
    GridSize,
    GridSizePicker,
    GridSizePickerOptions
} from "../src/grid_size_picker.js"
import {
    activateWithKeyboard,
    dispatchKeyboard,
    focus,
    getLiveRegions
} from "./helpers.js"

const hostile = '<img src=x onerror="alert(1)"> & "quoted"'

describe("GridSizePicker", () => {
    const components: GridSizePicker[] = []

    const create = (
        options: Partial<Omit<GridSizePickerOptions, "dom">> = {}
    ): GridSizePicker => {
        const dom = document.createElement("div")
        document.body.appendChild(dom)
        const component = new GridSizePicker({dom, ...options})
        components.push(component)
        return component
    }

    const cellsOf = (component: GridSizePicker): HTMLButtonElement[] =>
        Array.from(
            component.element.querySelectorAll<HTMLButtonElement>(
                ".fw-grid-size-picker-cell"
            )
        )

    beforeEach(() => {
        document.body.innerHTML = ""
        components.length = 0
    })

    afterEach(() => {
        components.reverse().forEach(component => component.destroy())
        document.body.innerHTML = ""
    })

    test("renders a bounded grid with descriptive labels and form values", () => {
        const component = create({
            maxRows: 2,
            maxColumns: 3,
            value: {rows: 9, columns: 8},
            label: hostile,
            name: 'layout"><img src=x onerror="alert(1)'
        })
        const cells = cellsOf(component)

        expect(cells).toHaveLength(6)
        expect(cells[0].getAttribute("aria-label")).toBe("1 row by 1 column")
        expect(cells[1].getAttribute("aria-label")).toBe("1 row by 2 columns")
        expect(cells[3].getAttribute("aria-label")).toBe("2 rows by 1 column")
        expect(cells[5].getAttribute("aria-label")).toBe("2 rows by 3 columns")
        expect(component.getValue()).toEqual({rows: 2, columns: 3})
        expect(cells[5].getAttribute("aria-selected")).toBe("true")
        expect(
            component.element.querySelector<HTMLInputElement>(
                'input[name="grid_rows"]'
            )
        ).toBeNull()
        const inputs = Array.from(
            component.element.querySelectorAll<HTMLInputElement>(
                'input[type="hidden"]'
            )
        )
        expect(inputs.map(input => input.value)).toEqual(["2", "3"])
        expect(inputs[0].name).toBe(
            'layout"><img src=x onerror="alert(1)[rows]'
        )
        expect(component.element.querySelector("img")).toBeNull()
        expect(getLiveRegions(component.element)[0].textContent).toBe(
            "2 rows by 3 columns"
        )
    })

    test("uses one roving tab stop and arrow, Home, and End navigation", () => {
        const component = create({
            maxRows: 3,
            maxColumns: 3,
            value: {rows: 2, columns: 2}
        })
        const cells = cellsOf(component)
        expect(cells.filter(cell => cell.tabIndex === 0)).toHaveLength(1)
        focus(cells[4])
        expect(document.activeElement).toBe(cells[4])

        dispatchKeyboard(cells[4], "ArrowLeft")
        expect(document.activeElement).toBe(cells[3])
        dispatchKeyboard(cells[3], "ArrowLeft")
        expect(document.activeElement).toBe(cells[3])
        dispatchKeyboard(cells[3], "ArrowRight")
        expect(document.activeElement).toBe(cells[4])
        dispatchKeyboard(cells[4], "Home")
        expect(document.activeElement).toBe(cells[3])
        dispatchKeyboard(cells[3], "End")
        expect(document.activeElement).toBe(cells[5])
        dispatchKeyboard(cells[5], "ArrowDown")
        expect(document.activeElement).toBe(cells[8])
        dispatchKeyboard(cells[8], "ArrowRight")
        expect(document.activeElement).toBe(cells[8])
        dispatchKeyboard(cells[8], "ArrowUp")
        expect(document.activeElement).toBe(cells[5])
        dispatchKeyboard(cells[5], "Home", {ctrlKey: true})
        expect(document.activeElement).toBe(cells[0])
        dispatchKeyboard(cells[0], "End", {ctrlKey: true})
        expect(document.activeElement).toBe(cells[8])
        expect(cells.filter(cell => cell.tabIndex === 0)).toEqual([cells[8]])
        expect(component.getValue()).toEqual({rows: 2, columns: 2})
    })

    test("selects with Enter, Space, and pointer input", () => {
        const onChange = jest.fn<(value: GridSize) => void>()
        const component = create({maxRows: 2, maxColumns: 2, onChange})
        const cells = cellsOf(component)
        focus(cells[0])
        activateWithKeyboard(cells[0], "Enter")
        activateWithKeyboard(cells[0], " ")
        dispatchKeyboard(cells[0], "ArrowRight")
        activateWithKeyboard(document.activeElement as HTMLElement, "Enter")
        cells[3].click()

        expect(onChange.mock.calls.map(call => call[0])).toEqual([
            {rows: 1, columns: 1},
            {rows: 1, columns: 1},
            {rows: 1, columns: 2},
            {rows: 2, columns: 2}
        ])
        expect(component.getValue()).toEqual({rows: 2, columns: 2})
        expect(cells[3].getAttribute("aria-selected")).toBe("true")
        expect(
            component.element.querySelectorAll<HTMLInputElement>(
                'input[type="hidden"]'
            )[0].value
        ).toBe("2")
    })

    test("setValue clamps without emitting and disabled state blocks changes", () => {
        const onChange = jest.fn()
        const component = create({
            maxRows: 2,
            maxColumns: 3,
            value: {rows: 1, columns: 1},
            onChange
        })
        component.setValue({rows: 50, columns: -2})
        expect(component.getValue()).toEqual({rows: 2, columns: 1})
        expect(onChange).not.toHaveBeenCalled()

        component.setDisabled(true)
        const selected = cellsOf(component).find(
            cell => cell.getAttribute("aria-selected") === "true"
        )!
        expect(selected.disabled).toBe(true)
        dispatchKeyboard(selected, "ArrowRight")
        cellsOf(component)[0].click()
        expect(component.getValue()).toEqual({rows: 2, columns: 1})
        expect(onChange).not.toHaveBeenCalled()
        expect(
            component.element
                .querySelector<HTMLElement>('[role="grid"]')!
                .getAttribute("aria-disabled")
        ).toBe("true")

        component.setDisabled(false)
        expect(cellsOf(component).every(cell => !cell.disabled)).toBe(true)
        component.focus()
        expect(document.activeElement).toBe(cellsOf(component)[3])
    })

    test("destroy removes the component and is idempotent", () => {
        const onChange = jest.fn()
        const component = create({onChange})
        const cell = cellsOf(component)[0]
        const element = component.element
        component.destroy()
        component.destroy()
        component.setValue({rows: 4, columns: 4})
        cell.click()
        dispatchKeyboard(cell, "ArrowRight")

        expect(element.isConnected).toBe(false)
        expect(component.getValue()).toEqual({rows: 1, columns: 1})
        expect(onChange).not.toHaveBeenCalled()
    })
})
