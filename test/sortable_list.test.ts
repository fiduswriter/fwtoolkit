import {jest} from "@jest/globals"
import {
    SortableList,
    type SortableListItem,
    type SortableListOptions
} from "../src/sortable_list.js"
import {
    activateWithKeyboard,
    dispatchKeyboard,
    getLiveRegions
} from "./helpers.js"

interface TestItem extends SortableListItem {
    metadata?: {secret?: string}
}

const mounted: Array<{destroy: () => void}> = []

function makeHost(): HTMLElement {
    const host = document.createElement("div")
    host.innerHTML = "<p>Host-owned placeholder</p>"
    document.body.appendChild(host)
    return host
}

function makeList(
    host: HTMLElement,
    options: Partial<SortableListOptions<TestItem>> = {}
): SortableList<TestItem> {
    const list = new SortableList<TestItem>({
        dom: host,
        items: [
            {id: "a", label: "Alpha"},
            {id: "b", label: "Bravo"},
            {id: "c", label: "Charlie"}
        ],
        ...options
    })
    mounted.push(list)
    return list
}

function row(host: HTMLElement, id: string): HTMLLIElement {
    return Array.from(
        host.querySelectorAll<HTMLLIElement>(".fw-sortable-list-item")
    ).find(element => element.dataset.sortableId === id) as HTMLLIElement
}

function order(host: HTMLElement): string[] {
    return Array.from(
        host.querySelectorAll<HTMLLIElement>(".fw-sortable-list-item")
    ).map(element => element.dataset.sortableId as string)
}

function control(
    host: HTMLElement,
    id: string,
    action: string
): HTMLButtonElement {
    return row(host, id).querySelector(
        `button[data-sortable-action="${action}"]`
    ) as HTMLButtonElement
}

function rect(top: number): DOMRect {
    return {
        x: 0,
        y: top,
        top,
        right: 300,
        bottom: top + 40,
        left: 0,
        width: 300,
        height: 40,
        toJSON: () => ({})
    }
}

function pointerEvent(type: string, clientY: number): MouseEvent {
    const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: 20,
        clientY
    })
    Object.defineProperty(event, "pointerId", {value: 7})
    return event
}

describe("SortableList", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
        document.head
            .querySelectorAll('link[href*="sortable_list.css"]')
            .forEach(link => link.remove())
    })

    afterEach(() => {
        mounted.splice(0).forEach(instance => instance.destroy())
        document.body.innerHTML = ""
    })

    test("escapes default labels and opaque IDs without creating markup", () => {
        const host = makeHost()
        const id = 'x" autofocus onfocus="alert(1)'
        const label = '<img src=x onerror="alert(1)"> & "quoted"'
        makeList(host, {items: [{id, label}]})

        const item = row(host, id)
        expect(item.dataset.sortableId).toBe(id)
        expect(item.getAttribute("aria-label")).toBe(label)
        expect(item.querySelector("img")).toBeNull()
        expect(item.querySelector(".fw-sortable-list-label")?.textContent).toBe(
            label
        )
        expect(item.hasAttribute("autofocus")).toBe(false)
        expect(item.hasAttribute("onfocus")).toBe(false)
        expect(
            host.querySelector(
                "p:not(.fw-sortable-list-instructions):not(.fw-sortable-list-empty)"
            )
        ).toBeNull()
    })

    test("keeps the trusted render hook separate from escaped defaults", () => {
        const host = makeHost()
        makeList(host, {
            items: [{id: "a", label: "<unsafe>"}],
            renderItem: item =>
                `<strong data-trusted="true">Trusted ${item.id}</strong>`
        })

        expect(host.querySelector("[data-trusted]")?.textContent).toBe(
            "Trusted a"
        )
        expect(host.querySelector(".fw-sortable-list-label")).toBeNull()
        expect(row(host, "a").getAttribute("aria-label")).toBe("<unsafe>")
    })

    test("moves with explicit keyboard buttons and preserves row/control focus", () => {
        const host = makeHost()
        const onChange = jest.fn()
        const list = makeList(host, {onChange})
        const originalRow = row(host, "a")
        const down = control(host, "a", "down")
        down.focus()

        activateWithKeyboard(down, "Enter")
        expect(list.getValue().map(item => item.id)).toEqual(["b", "a", "c"])
        expect(order(host)).toEqual(["b", "a", "c"])
        expect(row(host, "a")).toBe(originalRow)
        expect(document.activeElement).toBe(control(host, "a", "down"))
        expect(onChange).toHaveBeenCalledTimes(1)

        control(host, "a", "up").focus()
        activateWithKeyboard(control(host, "a", "up"), " ")
        expect(order(host)).toEqual(["a", "b", "c"])
        expect(document.activeElement).toBe(row(host, "a"))
    })

    test("supports Alt plus Arrow keys on the item itself", () => {
        const host = makeHost()
        const list = makeList(host)
        const item = row(host, "b")
        item.focus()

        dispatchKeyboard(item, "ArrowUp", {altKey: true})
        expect(order(host)).toEqual(["b", "a", "c"])
        expect(document.activeElement).toBe(row(host, "b"))

        dispatchKeyboard(row(host, "b"), "ArrowDown", {altKey: true})
        expect(list.getValue().map(value => value.id)).toEqual(["a", "b", "c"])
    })

    test("reorders with pointer dragging and announces only the visible order", () => {
        const host = makeHost()
        const onChange = jest.fn()
        const list = makeList(host, {
            items: [
                {id: "a", label: "Alpha"},
                {
                    id: 'id-"bravo',
                    label: "Bravo",
                    metadata: {secret: "secret-token"}
                },
                {id: "c", label: "Charlie"}
            ],
            onChange
        })
        const id = 'id-"bravo'
        const item = row(host, id)
        const handle = item.querySelector(
            "[data-sortable-drag-handle]"
        ) as HTMLElement
        const release = jest.fn()
        Object.defineProperties(handle, {
            setPointerCapture: {value: jest.fn()},
            hasPointerCapture: {value: () => true},
            releasePointerCapture: {value: release}
        })
        ;[row(host, "a"), item, row(host, "c")].forEach((element, index) =>
            jest
                .spyOn(element, "getBoundingClientRect")
                .mockReturnValue(rect(index * 40))
        )
        item.focus()
        handle.dispatchEvent(pointerEvent("pointerdown", 50))
        document.dispatchEvent(pointerEvent("pointermove", 70))
        document.dispatchEvent(pointerEvent("pointermove", 100))
        expect(row(host, "c").dataset.dropPosition).toBe("after")
        document.dispatchEvent(pointerEvent("pointerup", 100))

        expect(list.getValue().map(value => value.id)).toEqual(["a", "c", id])
        expect(document.activeElement).toBe(row(host, id))
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(release).toHaveBeenCalledWith(7)
        const live = getLiveRegions(host)[0]
        expect(live.textContent).toBe("Bravo moved to position 3 of 3.")
        expect(live.textContent).not.toContain("secret-token")
        expect(live.textContent).not.toContain("metadata")
    })

    test("also supports native desktop drag events", () => {
        const host = makeHost()
        const list = makeList(host)
        const setData = jest.fn()
        const dataTransfer = {
            setData,
            effectAllowed: "none",
            dropEffect: "none"
        }
        const start = new Event("dragstart", {bubbles: true, cancelable: true})
        Object.defineProperty(start, "dataTransfer", {value: dataTransfer})
        row(host, "a").dispatchEvent(start)
        jest.spyOn(row(host, "c"), "getBoundingClientRect").mockReturnValue(
            rect(80)
        )
        const over = new MouseEvent("dragover", {
            bubbles: true,
            cancelable: true,
            clientY: 110
        })
        Object.defineProperty(over, "dataTransfer", {value: dataTransfer})
        row(host, "c").dispatchEvent(over)
        const drop = new MouseEvent("drop", {
            bubbles: true,
            cancelable: true,
            clientY: 110
        })
        Object.defineProperty(drop, "dataTransfer", {value: dataTransfer})
        row(host, "c").dispatchEvent(drop)

        expect(setData).toHaveBeenCalledWith("text/plain", "")
        expect(list.getValue().map(item => item.id)).toEqual(["b", "c", "a"])
        expect(document.activeElement).toBe(row(host, "a"))
    })

    test("honors disabled items and the list-wide disabled state", () => {
        const host = makeHost()
        const list = makeList(host, {
            items: [
                {id: "a", label: "Alpha"},
                {id: "b", label: "Bravo", disabled: true},
                {id: "c", label: "Charlie"}
            ]
        })
        expect(control(host, "b", "up").disabled).toBe(true)
        expect(control(host, "b", "down").disabled).toBe(true)
        expect(row(host, "b").draggable).toBe(false)
        row(host, "b").focus()
        dispatchKeyboard(row(host, "b"), "ArrowUp", {altKey: true})
        expect(order(host)).toEqual(["a", "b", "c"])

        list.setDisabled(true)
        expect(control(host, "a", "down").disabled).toBe(true)
        expect(row(host, "a").draggable).toBe(false)
        control(host, "a", "down").click()
        expect(order(host)).toEqual(["a", "b", "c"])
    })

    test("disables the add control together with the list-wide state", () => {
        const onAdd = jest.fn()
        const host = makeHost()
        const list = makeList(host, {onAdd, disabled: true})
        const add = host.querySelector<HTMLButtonElement>(
            '[data-sortable-action="add"]'
        )!
        expect(add.disabled).toBe(true)
        add.click()
        expect(onAdd).not.toHaveBeenCalled()

        list.setDisabled(false)
        expect(add.disabled).toBe(false)
        list.setDisabled(true)
        expect(add.disabled).toBe(true)
    })

    test("offers host add/remove hooks and focuses a surviving neighbor", () => {
        const host = makeHost()
        const onAdd = jest.fn()
        const onRemove = jest.fn()
        const onChange = jest.fn()
        const list = makeList(host, {onAdd, onRemove, onChange})
        const add = host.querySelector(
            '[data-sortable-action="add"]'
        ) as HTMLButtonElement
        activateWithKeyboard(add)
        expect(onAdd).toHaveBeenCalledTimes(1)
        expect(list.getValue()).toHaveLength(3)

        row(host, "a").focus()
        control(host, "a", "remove").focus()
        activateWithKeyboard(control(host, "a", "remove"))
        expect(list.getValue().map(item => item.id)).toEqual(["b", "c"])
        expect(onRemove).toHaveBeenCalledWith({id: "a", label: "Alpha"})
        expect(onChange).toHaveBeenCalledTimes(1)
        expect(document.activeElement).toBe(row(host, "b"))
        expect(getLiveRegions(host)[0].textContent).toBe(
            "Alpha removed. 2 items remain."
        )
    })

    test("setValue validates atomically and returns defensive snapshots", () => {
        const host = makeHost()
        const onChange = jest.fn()
        const list = makeList(host, {onChange})
        const originalRow = row(host, "a")
        expect(() =>
            list.setValue([
                {id: "same", label: "One"},
                {id: "same", label: "Two"}
            ])
        ).toThrow(/unique/)
        expect(() => list.setValue([{id: "", label: "Invalid"}])).toThrow()
        expect(order(host)).toEqual(["a", "b", "c"])
        expect(row(host, "a")).toBe(originalRow)

        const snapshot = list.getValue()
        snapshot.reverse()
        snapshot[0].label = "Mutated"
        expect(list.getValue().map(item => item.id)).toEqual(["a", "b", "c"])
        expect(list.getValue()[0].label).toBe("Alpha")
        list.setValue([])
        expect(onChange).not.toHaveBeenCalled()
        expect(
            host
                .querySelector(".fw-sortable-list-empty")
                ?.hasAttribute("hidden")
        ).toBe(false)
    })

    test("reinitializing a host destroys the old owner and requests CSS", () => {
        const host = makeHost()
        const oldChange = jest.fn()
        const newChange = jest.fn()
        const oldList = makeList(host, {onChange: oldChange})
        const newList = makeList(host, {onChange: newChange})

        expect(host.querySelectorAll(".fw-sortable-list")).toHaveLength(1)
        expect(oldList.element.isConnected).toBe(false)
        expect(newList.element.isConnected).toBe(true)
        expect(
            document.head.querySelectorAll('link[href*="sortable_list.css"]')
                .length
        ).toBeGreaterThan(0)
        control(host, "a", "down").click()
        expect(newChange).toHaveBeenCalledTimes(1)
        expect(oldChange).not.toHaveBeenCalled()
        oldList.destroy()
        expect(host.querySelectorAll(".fw-sortable-list")).toHaveLength(1)
    })

    test("destroy cancels pointer work, removes listeners, and is idempotent", () => {
        const host = makeHost()
        const onChange = jest.fn()
        const list = makeList(host, {onChange})
        const handle = row(host, "a").querySelector(
            "[data-sortable-drag-handle]"
        ) as HTMLElement
        Object.defineProperty(handle, "setPointerCapture", {value: jest.fn()})
        handle.dispatchEvent(pointerEvent("pointerdown", 10))
        document.dispatchEvent(pointerEvent("pointermove", 100))
        list.destroy()
        document.dispatchEvent(pointerEvent("pointerup", 100))
        list.destroy()
        list.setValue([{id: "new", label: "New"}])

        expect(host.children).toHaveLength(0)
        expect(onChange).not.toHaveBeenCalled()
        expect(list.getValue()).toEqual([])
    })
})
