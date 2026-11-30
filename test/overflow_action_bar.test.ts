import {jest} from "@jest/globals"

import {OverflowActionBar} from "../src/overflow_action_bar.js"
import type {ToolbarAction} from "../src/action_toolbar.js"
import {dispatchKeyboard, flushAsync} from "./helpers.js"

const action = (
    id: string,
    overrides: Partial<ToolbarAction> = {}
): ToolbarAction => ({
    id,
    label: id,
    icon: "bold",
    iconOnly: true,
    onActivate: () => {},
    ...overrides
})

describe("OverflowActionBar", () => {
    let bar: OverflowActionBar | null
    let rootWidth: number
    let actionWidth: number
    let frameCallback: FrameRequestCallback | null
    let observerInstances: MockResizeObserver[]
    let rectSpy: jest.SpiedFunction<HTMLElement["getBoundingClientRect"]>
    let scrollSpy: jest.SpiedFunction<() => number>
    let clientSpy: jest.SpiedFunction<() => number>
    let styleSpy: jest.SpiedFunction<typeof window.getComputedStyle>
    let frameSpy: jest.SpiedFunction<typeof window.requestAnimationFrame>
    let cancelSpy: jest.SpiedFunction<typeof window.cancelAnimationFrame>
    let originalResizeObserver: PropertyDescriptor | undefined
    let originalFonts: PropertyDescriptor | undefined
    let fontEvents: EventTarget & {ready: Promise<FontFaceSet>}

    class MockResizeObserver {
        readonly callback: ResizeObserverCallback
        readonly observe = jest.fn()
        readonly disconnect = jest.fn()

        constructor(callback: ResizeObserverCallback) {
            this.callback = callback
            observerInstances.push(this)
        }

        emit(): void {
            this.callback([], this as unknown as ResizeObserver)
        }
    }

    const toolbarWidth = (element: HTMLElement): number =>
        element.querySelectorAll("button[data-action-id]").length * actionWidth

    const flushFrame = (): void => {
        const callback = frameCallback
        frameCallback = null
        callback?.(0)
    }

    beforeEach(() => {
        document.body.innerHTML = ""
        bar = null
        rootWidth = 240
        actionWidth = 40
        frameCallback = null
        observerInstances = []
        originalResizeObserver = Object.getOwnPropertyDescriptor(
            globalThis,
            "ResizeObserver"
        )
        Object.defineProperty(globalThis, "ResizeObserver", {
            configurable: true,
            writable: true,
            value: MockResizeObserver
        })
        originalFonts = Object.getOwnPropertyDescriptor(document, "fonts")
        fontEvents = new EventTarget() as EventTarget & {
            ready: Promise<FontFaceSet>
        }
        fontEvents.ready = Promise.resolve(undefined as unknown as FontFaceSet)
        Object.defineProperty(document, "fonts", {
            configurable: true,
            value: fontEvents
        })

        const actualRect = HTMLElement.prototype.getBoundingClientRect
        rectSpy = jest
            .spyOn(HTMLElement.prototype, "getBoundingClientRect")
            .mockImplementation(function (this: HTMLElement): DOMRect {
                if (this.classList.contains("fw-overflow-action-bar")) {
                    return {
                        x: 0,
                        y: 0,
                        top: 0,
                        left: 0,
                        right: rootWidth,
                        bottom: 44,
                        width: rootWidth,
                        height: 44,
                        toJSON: () => ({})
                    }
                }
                if (this.classList.contains("fw-action-toolbar")) {
                    const width = toolbarWidth(this)
                    return {
                        x: 0,
                        y: 0,
                        top: 0,
                        left: 0,
                        right: width,
                        bottom: 44,
                        width,
                        height: 44,
                        toJSON: () => ({})
                    }
                }
                const width = 44
                return {
                    x: 0,
                    y: 0,
                    top: 0,
                    left: 0,
                    right: width,
                    bottom: 44,
                    width,
                    height: 44,
                    toJSON: () => ({})
                }
            })
        void actualRect

        scrollSpy = jest
            .spyOn(HTMLElement.prototype, "scrollWidth", "get")
            .mockImplementation(function (this: HTMLElement): number {
                if (this.classList.contains("fw-overflow-action-bar")) {
                    return rootWidth
                }
                if (this.classList.contains("fw-action-toolbar")) {
                    return toolbarWidth(this)
                }
                return 44
            })
        clientSpy = jest
            .spyOn(HTMLElement.prototype, "clientWidth", "get")
            .mockImplementation(function (this: HTMLElement): number {
                return this.classList.contains("fw-overflow-action-bar")
                    ? rootWidth
                    : 44
            })
        const actualStyle = window.getComputedStyle.bind(window)
        styleSpy = jest
            .spyOn(window, "getComputedStyle")
            .mockImplementation((element: Element): CSSStyleDeclaration => {
                if (element.classList.contains("fw-overflow-action-bar")) {
                    return {
                        paddingLeft: "0px",
                        paddingRight: "0px",
                        columnGap: "8px"
                    } as CSSStyleDeclaration
                }
                return actualStyle(element)
            })
        frameSpy = jest
            .spyOn(window, "requestAnimationFrame")
            .mockImplementation((callback: FrameRequestCallback): number => {
                frameCallback = callback
                return 1
            })
        cancelSpy = jest
            .spyOn(window, "cancelAnimationFrame")
            .mockImplementation(() => {
                frameCallback = null
            })
    })

    afterEach(() => {
        bar?.destroy()
        jest.restoreAllMocks()
        if (originalResizeObserver) {
            Object.defineProperty(
                globalThis,
                "ResizeObserver",
                originalResizeObserver
            )
        } else {
            Reflect.deleteProperty(globalThis, "ResizeObserver")
        }
        if (originalFonts) {
            Object.defineProperty(document, "fonts", originalFonts)
        } else {
            Reflect.deleteProperty(document, "fonts")
        }
        document.body.innerHTML = ""
    })

    test("measures rendered geometry and moves the suffix into an accessible menu", () => {
        bar = new OverflowActionBar({
            label: "Document formatting",
            actions: [
                action("one"),
                action("two"),
                action("three"),
                action("four")
            ]
        })
        document.body.appendChild(bar.element)
        expect(bar.getVisibleActions()).toHaveLength(4)
        expect(bar.trigger.hidden).toBe(true)
        expect(rectSpy).toHaveBeenCalled()

        rootWidth = 150
        bar.refresh()

        expect(bar.getVisibleActions().map(item => item.id)).toEqual([
            "one",
            "two"
        ])
        expect(bar.getHiddenActionIds()).toEqual(["three", "four"])
        expect(bar.trigger.hidden).toBe(false)
        expect(bar.trigger.getAttribute("aria-label")).toBe(
            "More actions (2 hidden)"
        )
        expect(bar.trigger.title).toBe("More actions (2 hidden)")
        expect(bar.trigger.textContent).toContain("More actions (2 hidden)")
        expect(bar.element.querySelectorAll("[role='toolbar']")).toHaveLength(1)
        expect(bar.toolbar.element.parentElement).toBe(bar.element)

        bar.trigger.click()
        const menu = document.querySelector<HTMLElement>(".fw-content-menu")!
        expect(menu.getAttribute("role")).toBe("menu")
        expect(
            bar.menuController.getItemElement("three")?.dataset.menuItemId
        ).toBe("three")
        expect(
            bar.menuController.getItemElement("four")?.textContent
        ).toContain("four")
        expect(bar.trigger.getAttribute("aria-expanded")).toBe("true")
    })

    test("updates measured placement and preserves visible DOM identity", () => {
        bar = new OverflowActionBar({
            actions: [
                action("one"),
                action("two"),
                action("three"),
                action("four")
            ]
        })
        document.body.appendChild(bar.element)
        const one = bar.toolbar.getActionElement("one")!
        const two = bar.toolbar.getActionElement("two")!

        rootWidth = 150
        bar.refresh()
        expect(bar.toolbar.getActionElement("one")).toBe(one)
        expect(bar.toolbar.getActionElement("two")).toBe(two)
        actionWidth = 80
        expect(bar.update("two", {pressed: true})).toBe(true)
        expect(bar.getVisibleActions().map(item => item.id)).toEqual(["one"])
        expect(bar.getHiddenActionIds()).toEqual(["two", "three", "four"])
        expect(bar.toolbar.getActionElement("one")).toBe(one)
        expect(bar.trigger.getAttribute("aria-label")).toBe(
            "More actions (3 hidden)"
        )
        expect(bar.update("missing", {disabled: true})).toBe(false)
    })

    test("prioritizes a focused action and preserves logical focus in overflow", () => {
        bar = new OverflowActionBar({
            actions: [
                action("one"),
                action("two"),
                action("three"),
                action("four")
            ]
        })
        document.body.appendChild(bar.element)
        const two = bar.toolbar.getActionElement("two")!
        two.focus()

        rootWidth = 132
        bar.refresh()
        expect(bar.getVisibleActions().map(item => item.id)).toEqual([
            "one",
            "two"
        ])
        expect(bar.toolbar.getActionElement("two")).toBe(two)
        expect(document.activeElement).toBe(two)

        rootWidth = 80
        bar.refresh()
        expect(bar.toolbar.getActionElement("two")).toBeUndefined()
        expect(document.activeElement).toBe(bar.trigger)
        bar.trigger.click()
        expect(bar.menuController.getFocusedItemId()).toBe("two")
        expect(document.activeElement).toBe(
            bar.menuController.getItemElement("two")
        )

        rootWidth = 240
        bar.refresh()
        expect(bar.getHiddenActions()).toHaveLength(0)
        expect(bar.trigger.hidden).toBe(true)
        expect(bar.menuController.isOpen).toBe(false)
        expect(document.activeElement).toBe(bar.toolbar.getActionElement("two"))
    })

    test("activates hidden actions and restores focus to the appropriate control", async () => {
        const callback = jest.fn()
        const disabledCallback = jest.fn()
        bar = new OverflowActionBar({
            actions: [
                action("one"),
                action("two", {onActivate: callback}),
                action("disabled", {
                    disabled: true,
                    onActivate: disabledCallback
                })
            ]
        })
        document.body.appendChild(bar.element)
        rootWidth = 100
        bar.refresh()
        expect(bar.getVisibleActions()).toHaveLength(1)

        bar.trigger.click()
        bar.menuController.getItemElement("disabled")!.click()
        expect(disabledCallback).not.toHaveBeenCalled()
        dispatchKeyboard(bar.menuController.getItemElement("two")!, "Enter")
        expect(callback).toHaveBeenCalledTimes(1)
        expect(bar.menuController.isOpen).toBe(false)
        await flushAsync()
        expect(document.activeElement).toBe(bar.trigger)
    })

    test("remeasures on resize, ResizeObserver and font loading events", () => {
        bar = new OverflowActionBar({
            actions: [
                action("one"),
                action("two"),
                action("three"),
                action("four")
            ]
        })
        document.body.appendChild(bar.element)
        const observer = observerInstances[0]!
        expect(observer.observe).toHaveBeenCalledWith(bar.element)

        rootWidth = 150
        observer.emit()
        expect(frameCallback).not.toBeNull()
        flushFrame()
        expect(bar.getHiddenActionIds()).toEqual(["three", "four"])

        rootWidth = 240
        window.dispatchEvent(new Event("resize"))
        flushFrame()
        expect(bar.getHiddenActions()).toHaveLength(0)

        rootWidth = 150
        fontEvents.dispatchEvent(new Event("loadingdone"))
        flushFrame()
        expect(bar.getHiddenActionIds()).toEqual(["three", "four"])
        expect(frameSpy).toHaveBeenCalled()
    })

    test("removes scheduled work, observers, listeners and an open menu on destroy", () => {
        bar = new OverflowActionBar({
            actions: [action("one"), action("two"), action("three")]
        })
        document.body.appendChild(bar.element)
        rootWidth = 100
        bar.refresh()
        bar.trigger.click()
        expect(document.querySelector(".fw-content-menu")).not.toBeNull()
        const observer = observerInstances[0]!
        window.dispatchEvent(new Event("resize"))
        expect(frameCallback).not.toBeNull()

        bar.destroy()
        bar.destroy()
        expect(observer.disconnect).toHaveBeenCalledTimes(1)
        expect(cancelSpy).toHaveBeenCalledWith(1)
        expect(document.querySelector(".fw-content-menu")).toBeNull()
        expect(document.querySelector(".fw-overlay")).toBeNull()
        expect(bar.element.isConnected).toBe(false)
        expect(bar.trigger.getAttribute("aria-expanded")).toBeNull()
        expect(bar.getVisibleActions()).toEqual([])
        expect(bar.getHiddenActions()).toEqual([])

        rootWidth = 240
        window.dispatchEvent(new Event("resize"))
        observer.emit()
        expect(frameCallback).toBeNull()
        bar.refresh()
        expect(bar.element.children).toHaveLength(0)
    })

    test("supports empty action sets and validates before replacing its model", () => {
        bar = new OverflowActionBar({actions: []})
        document.body.appendChild(bar.element)
        expect(bar.toolbar.element.children).toHaveLength(0)
        expect(bar.trigger.hidden).toBe(true)
        expect(bar.element.getAttribute("aria-label")).toBe("Actions")
        expect(bar.getHiddenActionIds()).toEqual([])
        bar.setActions([action("one")])
        bar.setActions([])
        expect(() => bar?.setActions([action("same"), action("same")])).toThrow(
            /unique/
        )
        expect(bar.getVisibleActions()).toEqual([])
        expect(
            document.head.querySelector("link[href$='overflow_action_bar.css']")
        ).not.toBeNull()
        expect(clientSpy).toHaveBeenCalled()
        expect(scrollSpy).toHaveBeenCalled()
        expect(styleSpy).toHaveBeenCalled()
    })
})
