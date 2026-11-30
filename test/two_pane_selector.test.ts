import {jest} from "@jest/globals"
import {TwoPaneSelector} from "../src/two_pane_selector.js"
import {activateWithKeyboard, dispatchKeyboard, flushAsync} from "./helpers.js"

const createSelector = (
    options: Partial<
        ConstructorParameters<typeof TwoPaneSelector<string>>[0]
    > = {}
) => {
    const dom = document.createElement("div")
    document.body.appendChild(dom)
    const selector = new TwoPaneSelector<string>({
        dom,
        availableItems: ["a", "b"],
        selectedItems: [],
        renderItem: item => `<span>${item}</span>`,
        getItemId: item => item,
        ...options
    })
    return {dom, selector}
}

const click = (element: Element | null): void => {
    element?.dispatchEvent(new MouseEvent("click", {bubbles: true}))
}

describe("TwoPaneSelector", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders available and selected items", () => {
        const {dom, selector} = createSelector({selectedItems: ["c"]})
        expect(dom.textContent).toContain("a")
        expect(dom.textContent).toContain("b")
        expect(dom.textContent).toContain("c")
        expect(selector.selectedItems).toEqual(["c"])
        expect(
            dom.querySelector('[data-pane="left"]')?.getAttribute("role")
        ).toBe("group")
    })

    test("add button moves keyboard-selected available items", () => {
        const {dom, selector} = createSelector()
        const first = dom.querySelector<HTMLButtonElement>(
            '.fw-two-pane-list[data-pane="left"] .fw-two-pane-item'
        )
        activateWithKeyboard(first!)
        click(dom.querySelector(".fw-two-pane-add"))
        expect(selector.selectedItems).toEqual(["a"])
        expect(
            dom.querySelector(
                '.fw-two-pane-list[data-pane="left"] .fw-two-pane-item[data-id="a"]'
            )
        ).toBeNull()
        expect(first?.getAttribute("aria-pressed")).toBe("true")
    })

    test("remove button moves selected items back", () => {
        const {dom, selector} = createSelector({
            availableItems: ["a"],
            selectedItems: ["b"],
            removeButtonTitle: "Remove"
        })
        const rightItems = dom.querySelectorAll(
            '.fw-two-pane-list[data-pane="right"] .fw-two-pane-item'
        )
        click(rightItems[0])
        click(dom.querySelector(".fw-two-pane-remove"))
        expect(selector.selectedItems).toEqual([])
        expect(
            dom.querySelector(
                '.fw-two-pane-list[data-pane="left"] [data-id="b"]'
            )
        ).not.toBeNull()
    })

    test("clone mode keeps available items and ignores duplicate IDs", () => {
        const {dom, selector} = createSelector({transferMode: "clone"})
        click(
            dom.querySelector(
                '.fw-two-pane-list[data-pane="left"] .fw-two-pane-item[data-id="a"]'
            )
        )
        click(dom.querySelector(".fw-two-pane-add"))
        click(
            dom.querySelector(
                '.fw-two-pane-list[data-pane="left"] .fw-two-pane-item[data-id="a"]'
            )
        )
        click(dom.querySelector(".fw-two-pane-add"))
        expect(selector.selectedItems).toEqual(["a"])
        expect(
            dom.querySelector(
                '.fw-two-pane-list[data-pane="left"] .fw-two-pane-item[data-id="a"]'
            )
        ).not.toBeNull()
    })

    test("supports arrow, Home and End navigation within a pane", () => {
        const {dom} = createSelector()
        const items = dom.querySelectorAll<HTMLButtonElement>(
            '.fw-two-pane-list[data-pane="left"] .fw-two-pane-item'
        )
        items[0].focus()
        dispatchKeyboard(items[0], "ArrowDown")
        expect(document.activeElement).toBe(items[1])
        dispatchKeyboard(items[1], "End")
        expect(document.activeElement).toBe(items[1])
        dispatchKeyboard(items[1], "Home")
        expect(document.activeElement).toBe(items[0])
    })

    test("keyboard ordering announces and preserves the moved action focus", () => {
        const onReorder = jest.fn()
        const {dom, selector} = createSelector({
            availableItems: [],
            selectedItems: ["a", "b", "c"],
            sortable: true,
            removeButtonTitle: "Remove",
            onReorder
        })
        click(
            dom.querySelector(
                '.fw-two-pane-row[data-id="a"] .fw-two-pane-order[data-action="down"]'
            )
        )
        expect(selector.selectedItems).toEqual(["b", "a", "c"])
        expect(onReorder).toHaveBeenCalledWith(["b", "a", "c"])
        expect(document.activeElement).toBe(
            dom.querySelector(
                '.fw-two-pane-row[data-id="a"] .fw-two-pane-order[data-action="down"]'
            )
        )
        expect(dom.querySelector('[role="status"]')?.textContent).toContain(
            "Order updated"
        )
    })

    test("names ordering controls with their item labels", () => {
        const {dom} = createSelector({
            availableItems: [],
            selectedItems: ["Alpha", "Bravo"],
            sortable: true
        })
        expect(
            dom
                .querySelector(
                    '.fw-two-pane-row[data-id="Bravo"] [data-action="up"]'
                )
                ?.getAttribute("aria-label")
        ).toBe("Move Bravo up")
        expect(
            dom
                .querySelector(
                    '.fw-two-pane-row[data-id="Alpha"] [data-action="down"]'
                )
                ?.getAttribute("aria-label")
        ).toBe("Move Alpha down")
    })

    test("pointer drop reorders without replacing keyboard controls", () => {
        const {dom, selector} = createSelector({
            availableItems: [],
            selectedItems: ["a", "b", "c"],
            sortable: true
        })
        const source = dom.querySelector<HTMLElement>(
            '.fw-two-pane-row[data-id="a"]'
        )!
        const target = dom.querySelector<HTMLElement>(
            '.fw-two-pane-row[data-id="c"]'
        )!
        const dataTransfer = {
            effectAllowed: "",
            dropEffect: "",
            setData: jest.fn()
        }
        const start = new Event("dragstart", {
            bubbles: true,
            cancelable: true
        })
        Object.defineProperty(start, "dataTransfer", {value: dataTransfer})
        source.dispatchEvent(start)
        const over = new Event("dragover", {bubbles: true, cancelable: true})
        Object.defineProperty(over, "dataTransfer", {value: dataTransfer})
        target.dispatchEvent(over)
        target.dispatchEvent(
            new Event("drop", {bubbles: true, cancelable: true})
        )
        expect(selector.selectedItems).toEqual(["b", "c", "a"])
        expect(dataTransfer.setData).toHaveBeenCalledWith("text/plain", "a")
        expect(dom.querySelectorAll(".fw-two-pane-order")).toHaveLength(6)
    })

    test("escapes labels, titles and IDs while retaining accessible text", () => {
        const hostile = 'a"><img src=x onerror="alert(1)">'
        const {dom} = createSelector({
            availableItems: [hostile],
            renderItem: () => "<span>Safe rendered content</span>",
            getItemLabel: item => item,
            leftTitle: hostile
        })
        expect(dom.querySelector("img")).toBeNull()
        const item = dom.querySelector<HTMLButtonElement>(
            '.fw-two-pane-list[data-pane="left"] .fw-two-pane-item'
        )!
        expect(item.getAttribute("aria-label")).toBe(hostile)
        expect(item.title).toBe(hostile)
        expect(dom.querySelector(".fw-green-title")?.textContent).toBe(hostile)
    })

    test("setSelectedItems notifies and destroy removes owned DOM", async () => {
        const onChange = jest.fn()
        const {dom, selector} = createSelector({onChange})
        selector.setSelectedItems(["b"])
        expect(onChange).toHaveBeenLastCalledWith(["b"])
        selector.destroy()
        await flushAsync()
        expect(dom.children).toHaveLength(0)
    })
})
