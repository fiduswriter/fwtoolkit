import {jest} from "@jest/globals"
import {
    ExportFormatRegistry,
    ExportMenuBuilder
} from "../src/export_registry.js"
import {
    OverviewMenuDropdownItem,
    OverviewMenuView
} from "../src/overview_menu.js"

describe("ExportFormatRegistry", () => {
    test("preserves host order and supports replacement and removal", () => {
        const first = jest.fn()
        const replacement = jest.fn()
        const registry = new ExportFormatRegistry<{allow: boolean}>([
            {id: "html", label: "HTML", action: first},
            {id: "pdf", label: "PDF", disabled: true, action: first}
        ])
        registry.register({
            id: "html",
            label: "Updated HTML",
            action: replacement
        })
        expect(registry.list().map(format => format.id)).toEqual([
            "html",
            "pdf"
        ])
        expect(registry.get("html")?.label).toBe("Updated HTML")
        expect(registry.unregister("pdf")).toBe(true)
        expect(registry.list()).toHaveLength(1)
    })

    test("builds menus with host eligibility and rechecks eligibility on activation", () => {
        const action = jest.fn()
        const context = {allowPdf: false}
        const registry = new ExportFormatRegistry<typeof context>([
            {id: "html", label: "HTML", action},
            {
                id: "pdf",
                label: "PDF",
                description: "Portable document",
                disabled: value => !value.allowPdf,
                action
            },
            {
                id: "internal",
                label: "Internal",
                hidden: value => !value.allowPdf,
                action
            }
        ])
        const entries = new ExportMenuBuilder(registry).build(context)
        expect(entries.map(entry => entry.title)).toEqual(["HTML", "PDF"])
        expect(entries[1]).toMatchObject({
            id: "pdf",
            description: "Portable document",
            disabled: true
        })
        entries[1].action?.({})
        expect(action).not.toHaveBeenCalled()
        context.allowPdf = true
        entries[1].action?.({})
        expect(action).toHaveBeenCalledWith(context)
    })

    test("rejects empty IDs and returns defensive metadata copies", () => {
        expect(() =>
            new ExportFormatRegistry().register({
                id: "",
                label: "Invalid",
                action: () => {}
            })
        ).toThrow("Export format id is required")
        const registry = new ExportFormatRegistry([
            {id: "html", label: "HTML", action: () => {}}
        ])
        registry.get("html")!.label = "Changed"
        registry.list()[0].label = "Changed again"
        expect(registry.get("html")?.label).toBe("HTML")
    })
})

describe("OverviewMenu disabled options", () => {
    const createMenu = (): {
        view: OverviewMenuView
        item: OverviewMenuDropdownItem
        action: ReturnType<typeof jest.fn>
    } => {
        const action = jest.fn()
        const item: OverviewMenuDropdownItem = {
            id: "export",
            type: "dropdown",
            title: "Export",
            open: true,
            selectedIndex: 0,
            content: [
                {title: "PDF", disabled: true, action},
                {title: "HTML", action}
            ]
        }
        const view = new OverviewMenuView({}, () => ({content: [item]}))
        view.openedMenu = 0
        return {view, item, action}
    }

    test("renders disabled options with safe text and accessibility state", () => {
        const {view, item} = createMenu()
        item.content[0].title = '<img src=x onerror="alert(1)">'
        const html = view.getDropdownOptionHTML(item.content[0], 0)
        expect(html).toContain('aria-disabled="true"')
        expect(html).toContain('tabindex="-1"')
        expect(html).toContain("&lt;img")
        expect(html).not.toContain("<img")
    })

    test("pointer and keyboard activation ignore disabled options", () => {
        const {view, action} = createMenu()
        document.body.innerHTML = `<ul id="fw-overview-menu"><li><div class="fw-dropdown-menu"></div><div class="fw-pulldown"><ul><li><span class="fw-pulldown-item">PDF</span></li><li><span class="fw-pulldown-item">HTML</span></li></ul></div></li></ul>`
        const click = new MouseEvent("click", {bubbles: true, cancelable: true})
        document.querySelector(".fw-pulldown-item")!.dispatchEvent(click)
        view.onclick(click)
        view.onKeydown(new KeyboardEvent("keydown", {key: "Enter"}))
        expect(action).not.toHaveBeenCalled()
    })

    test("arrow navigation skips disabled options", () => {
        const {view, item} = createMenu()
        document.body.innerHTML = `<ul id="fw-overview-menu"><li><div class="dropdown" id="export-button"></div><div class="fw-pulldown"><ul><li><span class="fw-pulldown-item">PDF</span></li><li><span class="fw-pulldown-item selected">HTML</span></li></ul></div></li></ul>`
        view.menuEl = document.getElementById("fw-overview-menu")
        const enabled =
            document.querySelectorAll<HTMLElement>(".fw-pulldown-item")[1]
        enabled.tabIndex = 0
        enabled.focus()
        expect(document.activeElement).toBe(enabled)
        view.onKeydown(new KeyboardEvent("keydown", {key: "ArrowDown"}))
        expect(item.selectedIndex).toBe(1)
        expect(document.activeElement).toBe(
            document.querySelectorAll(".fw-pulldown-item")[1]
        )
    })
})
