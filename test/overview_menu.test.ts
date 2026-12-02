import {OverviewMenuView} from "../src/overview_menu.js"

describe("OverviewMenuView search placement", () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <ul id="fw-overview-menu"></ul>
            <ul id="fw-overview-search"></ul>`
    })

    const makeMenu = (inputSpy?: (overview: unknown, value: string) => void) =>
        new OverviewMenuView({}, () => ({
            content: [
                {
                    type: "text",
                    id: "new_document",
                    title: "Create new document",
                    action: () => undefined
                },
                {
                    type: "search",
                    id: "search_docs",
                    title: "Search documents",
                    input: inputSpy ?? (() => undefined)
                }
            ]
        }))

    test("renders search items into #fw-overview-search, not the menu", async () => {
        const menu = makeMenu()
        menu.init()
        await Promise.resolve()

        const menuEl = document.getElementById("fw-overview-menu")!
        const searchEl = document.getElementById("fw-overview-search")!
        expect(menuEl.querySelectorAll("li").length).toBe(1)
        expect(menuEl.querySelector(".fw-search")).toBeNull()
        expect(searchEl.querySelectorAll("li.fw-search").length).toBe(1)
        expect(searchEl.querySelector("input.fw-search-field")).not.toBeNull()
        menu.destroy()
    })

    test("falls back to rendering search inside the menu without a container", async () => {
        document.getElementById("fw-overview-search")!.remove()
        const menu = makeMenu()
        menu.init()
        await Promise.resolve()

        const menuEl = document.getElementById("fw-overview-menu")!
        expect(menuEl.querySelectorAll("li").length).toBe(2)
        expect(menuEl.querySelector("li.fw-search")).not.toBeNull()
        menu.destroy()
    })

    test("input events on the relocated search reach the model callback", async () => {
        let received = ""
        const menu = makeMenu((_overview, value) => {
            received = value
        })
        menu.init()
        await Promise.resolve()

        const input = document.querySelector(
            "#fw-overview-search input.fw-search-field"
        ) as HTMLInputElement
        input.value = "otter"
        input.dispatchEvent(new InputEvent("input", {bubbles: true}))
        expect(received).toBe("otter")
        menu.destroy()
    })
})
