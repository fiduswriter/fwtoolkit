import {DialogTabs} from "../src/dialog_tabs.js"

describe("DialogTabs", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("render returns nav and panels", () => {
        const tabs = new DialogTabs([
            {title: "First", template: () => "<p>first body</p>"},
            {title: "Second", template: () => "<p>second body</p>"}
        ])
        const html = tabs.render()
        expect(html).toContain("First")
        expect(html).toContain("Second")
        expect(html).toContain("first body")
        expect(html).toContain("second body")
    })

    test("bind shows first tab and switches on click", () => {
        const container = document.createElement("div")
        container.innerHTML = new DialogTabs([
            {title: "A", template: () => "<p>a</p>"},
            {title: "B", template: () => "<p>b</p>"}
        ]).render()
        document.body.appendChild(container)

        const tabs = new DialogTabs([
            {title: "A", template: () => "<p>a</p>"},
            {title: "B", template: () => "<p>b</p>"}
        ])
        tabs.bind(container)

        const panels = container.querySelectorAll(".fw-tab-content")
        expect((panels[0] as HTMLElement).style.display).not.toBe("none")
        expect((panels[1] as HTMLElement).style.display).toBe("none")

        const secondLink = container.querySelectorAll(".fw-tab-link a")[1]
        secondLink.dispatchEvent(new MouseEvent("click", {bubbles: true}))

        expect((panels[0] as HTMLElement).style.display).toBe("none")
        expect((panels[1] as HTMLElement).style.display).not.toBe("none")
    })
})

describe("DialogTabs accessibility", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("exposes tab roles and supports arrow, Home and End navigation", () => {
        const container = document.createElement("div")
        container.innerHTML = new DialogTabs([
            {id: "one", title: "One", template: () => "<p>one</p>"},
            {id: "two", title: "Two", template: () => "<p>two</p>"},
            {id: "three", title: "Three", template: () => "<p>three</p>"}
        ]).render()
        document.body.appendChild(container)
        const tabs = new DialogTabs([
            {id: "one", title: "One", template: () => "<p>one</p>"},
            {id: "two", title: "Two", template: () => "<p>two</p>"},
            {id: "three", title: "Three", template: () => "<p>three</p>"}
        ])
        tabs.bind(container)

        const list = container.querySelector(".fw-tabs-nav")
        expect(list?.getAttribute("role")).toBe("tablist")
        const links = Array.from(
            container.querySelectorAll<HTMLAnchorElement>(".fw-tabs-nav a")
        )
        expect(links[0].getAttribute("role")).toBe("tab")
        expect(links[0].getAttribute("aria-selected")).toBe("true")
        expect(links[1].getAttribute("aria-selected")).toBe("false")
        expect(links[0].tabIndex).toBe(0)
        expect(links[1].tabIndex).toBe(-1)
        expect(container.querySelector("#one")?.getAttribute("role")).toBe(
            "tabpanel"
        )

        links[0].dispatchEvent(
            new KeyboardEvent("keydown", {key: "ArrowRight", bubbles: true})
        )
        expect(
            container.querySelector("#two")?.getAttribute("aria-hidden")
        ).toBe("false")
        expect(document.activeElement).toBe(links[1])
        expect(links[1].getAttribute("aria-selected")).toBe("true")
        expect(links[0].tabIndex).toBe(-1)

        links[1].dispatchEvent(
            new KeyboardEvent("keydown", {key: "End", bubbles: true})
        )
        expect(
            container.querySelector("#three")?.getAttribute("aria-hidden")
        ).toBe("false")
        expect(document.activeElement).toBe(links[2])

        links[2].dispatchEvent(
            new KeyboardEvent("keydown", {key: "Home", bubbles: true})
        )
        expect(
            container.querySelector("#one")?.getAttribute("aria-hidden")
        ).toBe("false")
        expect(document.activeElement).toBe(links[0])
    })
})
