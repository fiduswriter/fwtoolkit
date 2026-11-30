import {jest} from "@jest/globals"

import {MediaCardGrid, MediaCardItem} from "../src/media_card_grid.js"
import {activateWithKeyboard, dispatchKeyboard, flushAsync} from "./helpers.js"

const card = (grid: MediaCardGrid, id: string): HTMLElement =>
    Array.from(
        grid.element.querySelectorAll<HTMLElement>("[data-card-id]")
    ).find(element => element.dataset.cardId === id)!

const selector = (grid: MediaCardGrid, id: string): HTMLElement =>
    card(grid, id).querySelector<HTMLElement>("[data-card-select]")!

const action = (grid: MediaCardGrid, id: string): HTMLButtonElement =>
    card(grid, id).querySelector<HTMLButtonElement>("[data-card-action]")!

const defaultItems: MediaCardItem[] = [
    {
        id: "alpha",
        title: "Alpha",
        image: "https://example.com/alpha.png",
        imageAlt: "Alpha landscape",
        metadata: {Type: "Photograph", Size: "Large"},
        action: {label: "Inspect", onAction: () => undefined}
    },
    {
        id: "beta",
        title: "Beta",
        image: "/images/beta.png",
        metadata: [{label: "Type", value: "Illustration"}]
    },
    {id: "gamma", title: "Gamma"}
]

const createGrid = (
    options: Partial<ConstructorParameters<typeof MediaCardGrid>[0]> = {}
) => {
    const grid = new MediaCardGrid({items: defaultItems, ...options})
    document.body.append(grid.element)
    return grid
}

describe("MediaCardGrid", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders list semantics, stable ids, accessible names and metadata", () => {
        const grid = createGrid({id: "media-grid"})
        expect(grid.element.id).toBe("media-grid")
        expect(grid.element.getAttribute("role")).toBe("group")
        expect(grid.element.getAttribute("aria-label")).toBe("Media")
        expect(grid.element.querySelector('[role="list"]')).not.toBeNull()
        expect(grid.element.querySelectorAll('[role="listitem"]')).toHaveLength(
            3
        )
        expect(grid.element.querySelectorAll('[role="checkbox"]')).toHaveLength(
            3
        )
        expect(card(grid, "alpha").id).toBe("media-grid-item-alpha")
        expect(selector(grid, "alpha").getAttribute("aria-labelledby")).toBe(
            "media-grid-title-alpha"
        )
        expect(
            document.getElementById("media-grid-title-alpha")?.textContent
        ).toBe("Alpha")
        expect(selector(grid, "alpha").getAttribute("aria-describedby")).toBe(
            "media-grid-metadata-alpha"
        )
        expect(card(grid, "alpha").querySelector("dl")?.textContent).toContain(
            "Photograph"
        )
        expect(selector(grid, "alpha").getAttribute("aria-checked")).toBe(
            "false"
        )
        expect(selector(grid, "alpha").getAttribute("tabindex")).toBe("0")
        expect(
            grid.element
                .querySelector('img[alt="Alpha landscape"]')
                ?.getAttribute("src")
        ).toBe("https://example.com/alpha.png")
    })

    test("selects with pointer, Enter and Space in single-selection mode", () => {
        const onSelect = jest.fn()
        const grid = createGrid({onSelect})
        selector(grid, "alpha").click()
        expect(grid.getSelected()).toEqual(["alpha"])
        expect(onSelect).toHaveBeenLastCalledWith(["alpha"])
        activateWithKeyboard(selector(grid, "beta"), "Enter")
        expect(grid.getSelected()).toEqual(["beta"])
        expect(onSelect).toHaveBeenLastCalledWith(["beta"])
        activateWithKeyboard(selector(grid, "gamma"), " ")
        expect(grid.getSelected()).toEqual(["gamma"])
        expect(onSelect).toHaveBeenCalledTimes(3)
        expect(
            grid.element.querySelectorAll('[aria-checked="true"]')
        ).toHaveLength(1)
    })

    test("supports multiple selection and keyboard toggling", () => {
        const grid = createGrid({multiple: true, selected: ["alpha"]})
        expect(grid.getSelected()).toEqual(["alpha"])
        activateWithKeyboard(selector(grid, "beta"), "Enter")
        activateWithKeyboard(selector(grid, "gamma"), " ")
        expect(grid.getSelected()).toEqual(["alpha", "beta", "gamma"])
        activateWithKeyboard(selector(grid, "alpha"), "Enter")
        expect(grid.getSelected()).toEqual(["beta", "gamma"])
        expect(selector(grid, "alpha").getAttribute("aria-checked")).toBe(
            "false"
        )
    })

    test("ignores modified selection keys and handles repeat selection without callbacks", () => {
        const onSelect = jest.fn()
        const grid = createGrid({onSelect})
        const select = selector(grid, "alpha")
        dispatchKeyboard(select, "Enter", {ctrlKey: true})
        dispatchKeyboard(select, " ", {metaKey: true})
        expect(grid.getSelected()).toEqual([])
        select.focus()
        dispatchKeyboard(select, "Enter")
        expect(onSelect).toHaveBeenCalledTimes(1)
        select.click()
        expect(onSelect).toHaveBeenCalledTimes(1)
        expect(grid.getSelected()).toEqual(["alpha"])
    })

    test("runs item actions without toggling selection for mouse or keyboard", () => {
        const onAction = jest.fn()
        const onSelect = jest.fn()
        const item = {
            ...defaultItems[0],
            action: {label: "Open details", onAction}
        }
        const grid = createGrid({items: [item], onSelect})
        action(grid, "alpha").click()
        expect(onAction).toHaveBeenCalledTimes(1)
        expect(onAction.mock.calls[0][0]).toBe(item)
        expect(onAction.mock.calls[0][1]).toBeInstanceOf(MouseEvent)
        expect(grid.getSelected()).toEqual([])
        activateWithKeyboard(action(grid, "alpha"), "Enter")
        activateWithKeyboard(action(grid, "alpha"), " ")
        expect(onAction).toHaveBeenCalledTimes(3)
        expect(onSelect).not.toHaveBeenCalled()
        expect(grid.getSelected()).toEqual([])
        expect(action(grid, "alpha").closest("[data-card-select]")).toBeNull()
    })

    test("blocks user selection and actions for disabled, loading or error cards", () => {
        const onAction = jest.fn()
        const onSelect = jest.fn()
        const grid = createGrid({
            onSelect,
            items: [
                {id: "disabled", title: "Disabled", disabled: true},
                {id: "loading", title: "Loading", loading: true},
                {
                    id: "error",
                    title: "Error",
                    error: "Could not load",
                    action: {label: "Retry", onAction}
                }
            ]
        })
        for (const id of ["disabled", "loading", "error"]) {
            expect(selector(grid, id).getAttribute("aria-disabled")).toBe(
                "true"
            )
            activateWithKeyboard(selector(grid, id), "Enter")
            selector(grid, id).click()
        }
        expect(grid.getSelected()).toEqual([])
        expect(onSelect).not.toHaveBeenCalled()
        expect(action(grid, "error").disabled).toBe(true)
        activateWithKeyboard(action(grid, "error"), "Enter")
        expect(onAction).not.toHaveBeenCalled()
        expect(card(grid, "loading").textContent).toContain("Loading…")
        expect(card(grid, "error").textContent).toContain("Could not load")
        expect(selector(grid, "error").getAttribute("aria-describedby")).toBe(
            `${grid.element.id}-state-error`
        )
    })

    test("setSelected normalizes ids, returns copies and does not invoke onSelect", () => {
        const onSelect = jest.fn()
        const grid = createGrid({multiple: true, onSelect})
        grid.setSelected(["beta", "beta", "missing", "alpha"])
        expect(grid.getSelected()).toEqual(["beta", "alpha"])
        expect(selector(grid, "beta").getAttribute("aria-checked")).toBe("true")
        const selected = grid.getSelected()
        selected.push("gamma")
        expect(grid.getSelected()).toEqual(["beta", "alpha"])
        grid.setSelected(null)
        expect(grid.getSelected()).toEqual([])
        grid.setSelected("gamma")
        expect(grid.getSelected()).toEqual(["gamma"])
        expect(onSelect).not.toHaveBeenCalled()
    })

    test("preserves selection and focused card across reordered item updates", () => {
        const grid = createGrid({multiple: true})
        const select = selector(grid, "beta")
        select.focus()
        activateWithKeyboard(select, "Enter")
        const stableId = card(grid, "beta").id
        grid.setItems([
            defaultItems[2],
            {...defaultItems[1], title: "Beta updated"},
            defaultItems[0]
        ])
        expect(grid.getSelected()).toEqual(["beta"])
        expect(document.activeElement).toBe(selector(grid, "beta"))
        expect(
            document.activeElement
                ?.closest("[data-card-id]")
                ?.getAttribute("role")
        ).toBe("listitem")
        expect(card(grid, "beta").id).toBe(stableId)
        expect(selector(grid, "beta").getAttribute("aria-labelledby")).toBe(
            `${grid.element.id}-title-beta`
        )
        expect(
            document.getElementById(`${grid.element.id}-title-beta`)
                ?.textContent
        ).toBe("Beta updated")
        expect(selector(grid, "beta").getAttribute("aria-checked")).toBe("true")
    })

    test("prunes removed selection and restores nearest focus when an item disappears", () => {
        const grid = createGrid({multiple: true, selected: ["beta", "gamma"]})
        selector(grid, "beta").focus()
        grid.setItems([defaultItems[0], defaultItems[2]])
        expect(grid.getSelected()).toEqual(["gamma"])
        expect(document.activeElement).toBe(selector(grid, "gamma"))
    })

    test("retains focused action across updates and falls back to selection if removed", () => {
        const grid = createGrid()
        action(grid, "alpha").focus()
        grid.setItems(
            defaultItems.map(item => ({
                ...item,
                title: `${item.title} updated`
            }))
        )
        expect(document.activeElement).toBe(action(grid, "alpha"))
        grid.setItems([{id: "alpha", title: "Alpha without action"}])
        expect(document.activeElement).toBe(selector(grid, "alpha"))
    })

    test("falls back to the card selector when a focused action becomes disabled", () => {
        const grid = createGrid()
        action(grid, "alpha").focus()
        grid.setItems([{...defaultItems[0], disabled: true}])
        expect(action(grid, "alpha").disabled).toBe(true)
        expect(document.activeElement).toBe(selector(grid, "alpha"))
    })

    test("does not restore stale card focus after focus leaves an empty grid", () => {
        const grid = createGrid()
        const outside = document.createElement("button")
        document.body.append(outside)
        selector(grid, "beta").focus()
        grid.refresh({loading: true})
        expect(document.activeElement).toBe(grid.element)
        outside.focus()
        grid.refresh({loading: false, items: defaultItems})
        expect(document.activeElement).toBe(outside)
    })

    test("shows loading, error and empty states and restores focus after loading", () => {
        const grid = createGrid({emptyMessage: "Nothing here"})
        selector(grid, "beta").focus()
        grid.refresh({loading: true})
        expect(grid.element.getAttribute("aria-busy")).toBe("true")
        expect(
            grid.element.querySelectorAll(".fw-media-card-skeleton")
        ).toHaveLength(3)
        expect(grid.element.querySelector('[role="status"]')?.textContent).toBe(
            "Loading media…"
        )
        expect(grid.element.querySelectorAll("[data-card-id]")).toHaveLength(0)

        grid.refresh({
            loading: false,
            error: "The media service is unavailable"
        })
        const alert = grid.element.querySelector('[role="alert"]')!
        expect(alert.textContent).toBe("The media service is unavailable")
        expect(alert.getAttribute("aria-live")).toBe("assertive")
        expect(grid.element.querySelectorAll("[data-card-id]")).toHaveLength(0)

        grid.refresh({error: null, items: []})
        expect(grid.element.querySelector('[role="status"]')?.textContent).toBe(
            "Nothing here"
        )
        expect(grid.element.querySelector('[role="alert"]')).toBeNull()
        expect(document.activeElement).toBe(grid.element)

        grid.refresh({items: defaultItems, loading: true})
        grid.refresh({loading: false})
        expect(document.activeElement).toBe(selector(grid, "beta"))
        expect(grid.element.getAttribute("aria-busy")).toBe("false")
    })

    test("accepts safe image schemes and raster base64 data URLs", () => {
        const grid = createGrid({
            items: [
                {
                    id: "https",
                    title: "HTTPS",
                    image: "https://example.com/a.png"
                },
                {id: "relative", title: "Relative", image: "../images/a.webp"},
                {
                    id: "blob",
                    title: "Blob",
                    image: "blob:https://example.com/id"
                },
                {
                    id: "data",
                    title: "Data",
                    image: "data:image/png;base64,iVBORw0KGgo="
                }
            ]
        })
        expect(grid.element.querySelectorAll("img")).toHaveLength(4)
        expect(
            card(grid, "data").querySelector("img")?.getAttribute("src")
        ).toBe("data:image/png;base64,iVBORw0KGgo=")
    })

    test("rejects unsafe image URLs and control characters without creating images", () => {
        const grid = createGrid({
            items: [
                {
                    id: "javascript",
                    title: "JavaScript",
                    image: "javascript:alert(1)"
                },
                {
                    id: "obfuscated",
                    title: "Obfuscated",
                    image: " \nJaVaScRiPt:alert(1)"
                },
                {
                    id: "internal-control",
                    title: "Control",
                    image: "java\nscript:alert(1)"
                },
                {
                    id: "svg-data",
                    title: "SVG data",
                    image: "data:image/svg+xml,<svg onload=alert(1)>"
                },
                {
                    id: "c1-control",
                    title: "C1 control",
                    image: "https://example.com/\u0085image.png"
                },
                {id: "unknown", title: "Unknown", image: "file:///etc/passwd"}
            ]
        })
        expect(grid.element.querySelector("img")).toBeNull()
        for (const id of [
            "javascript",
            "obfuscated",
            "internal-control",
            "svg-data",
            "c1-control",
            "unknown"
        ]) {
            expect(
                card(grid, id)
                    .querySelector("[data-image-state]")
                    ?.getAttribute("data-image-state")
            ).toBe("error")
            expect(
                card(grid, id)
                    .querySelector(".fw-media-card-image-fallback")
                    ?.getAttribute("aria-label")
            ).toBe("Image unavailable")
        }
    })

    test("shows fallbacks for missing and failed images and can render a retry", () => {
        const grid = createGrid()
        expect(
            card(grid, "gamma")
                .querySelector(".fw-media-card-image-fallback")
                ?.getAttribute("aria-label")
        ).toBe("No image")
        const image = card(grid, "alpha").querySelector("img")!
        image.dispatchEvent(new Event("error"))
        expect(card(grid, "alpha").querySelector("img")).toBeNull()
        expect(
            card(grid, "alpha").querySelector<HTMLElement>(
                ".fw-media-card-image-fallback"
            )?.hidden
        ).toBe(false)
        expect(
            card(grid, "alpha")
                .querySelector(".fw-media-card-image-fallback")
                ?.getAttribute("aria-label")
        ).toBe("Image unavailable")
        expect(
            card(grid, "alpha")
                .querySelector("[data-image-state]")
                ?.getAttribute("data-image-state")
        ).toBe("error")
        grid.refresh()
        expect(card(grid, "alpha").querySelector("img")).not.toBeNull()
    })

    test("escapes hostile ids, titles, metadata, image attributes and action labels", () => {
        const hostile = '"><img src=x onerror="alert(1)">'
        const onAction = jest.fn()
        const grid = createGrid({
            id: hostile,
            items: [
                {
                    id: hostile,
                    title: hostile,
                    imageAlt: hostile,
                    metadata: {[hostile]: hostile},
                    action: {label: hostile, onAction}
                }
            ]
        })
        expect(grid.element.querySelector("img")).toBeNull()
        expect(card(grid, hostile).dataset.cardId).toBe(hostile)
        expect(card(grid, hostile).querySelector("h3")?.textContent).toBe(
            hostile
        )
        expect(card(grid, hostile).querySelector("dt")?.textContent).toBe(
            hostile
        )
        expect(card(grid, hostile).querySelector("dd")?.textContent).toBe(
            hostile
        )
        expect(action(grid, hostile).textContent).toBe(hostile)
        expect(
            selector(grid, hostile).getAttribute("aria-labelledby")
        ).toBeTruthy()
    })

    test("validates duplicate ids and malformed actions", () => {
        expect(() =>
            createGrid({
                items: [
                    {id: "same", title: "A"},
                    {id: "same", title: "B"}
                ]
            })
        ).toThrow("Duplicate MediaCardGrid item id")
        expect(() =>
            createGrid({
                items: [
                    {
                        id: "bad",
                        title: "Bad",
                        action: {label: "Bad", onAction: undefined as never}
                    }
                ]
            })
        ).toThrow("actions need a label and onAction callback")
    })

    test("destroy removes DOM and delegated listeners and later calls are safe", () => {
        const onSelect = jest.fn()
        const grid = createGrid({onSelect})
        const select = selector(grid, "alpha")
        grid.destroy()
        expect(grid.element.isConnected).toBe(false)
        activateWithKeyboard(select, "Enter")
        select.click()
        expect(onSelect).not.toHaveBeenCalled()
        grid.setItems(defaultItems)
        grid.setSelected(["alpha"])
        grid.refresh({loading: true})
        grid.destroy()
        expect(grid.getSelected()).toEqual([])
        expect(grid.element.querySelectorAll("[data-card-id]")).toHaveLength(0)
    })

    test("loads the component stylesheet through staticUrl", () => {
        createGrid()
        expect(
            document.head.querySelector(
                'link[href="css/fwtoolkit/media_card_grid.css"]'
            )
        ).not.toBeNull()
    })

    test("pending image errors cannot affect a newer render", async () => {
        const grid = createGrid()
        const staleImage = card(grid, "alpha").querySelector("img")!
        grid.refresh({loading: true})
        grid.refresh({loading: false})
        staleImage.dispatchEvent(new Event("error"))
        expect(card(grid, "alpha").querySelector("img")).not.toBeNull()
        await flushAsync()
    })
})
