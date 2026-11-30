import {jest} from "@jest/globals"
import {
    CategoryFilterController,
    CategoryMenuAdapter
} from "../src/category_filter_controller.js"
import {OverviewMenuDropdownItem} from "../src/overview_menu.js"

const createMenu = (): CategoryMenuAdapter => ({
    model: {
        content: [
            {
                id: "categories",
                type: "dropdown",
                title: "Original",
                content: [{id: "original", title: "Original option"}]
            } as OverviewMenuDropdownItem
        ]
    },
    update: jest.fn()
})

describe("CategoryFilterController", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("builds an all/categories dropdown and emits host filter callbacks", () => {
        const menu = createMenu()
        const onChange = jest.fn()
        const onFilter = jest.fn()
        const controller = new CategoryFilterController({
            menu,
            menuItemId: "categories",
            categories: [
                {id: "one", label: "First"},
                {id: "two", label: "Second"}
            ],
            onChange,
            onFilter
        })
        const item = menu.model.content[0] as OverviewMenuDropdownItem
        expect(item.content.map(option => option.title)).toEqual([
            "All categories",
            "First",
            "Second"
        ])
        controller.setSelected("two")
        expect(item.title).toBe("Second")
        expect(onChange).toHaveBeenLastCalledWith({id: "two", label: "Second"})
        expect(onFilter).toHaveBeenLastCalledWith("two", {
            id: "two",
            label: "Second"
        })
        expect(document.querySelector("[role='status']")?.textContent).toBe(
            "Second"
        )
        controller.destroy()
    })

    test("ignores unknown categories and resets a removed selection", () => {
        const menu = createMenu()
        const controller = new CategoryFilterController({
            menu,
            menuItemId: "categories",
            categories: [{id: "one", label: "First"}],
            selectedId: "one"
        })
        controller.setSelected("missing")
        expect(controller.selectedCategory?.id).toBe("one")
        controller.setCategories([{id: "two", label: "Second"}])
        expect(controller.selectedCategory).toBeNull()
        expect((menu.model.content[0] as OverviewMenuDropdownItem).title).toBe(
            "All categories"
        )
        controller.destroy()
    })

    test("hostile labels remain data and destroy restores the original model", () => {
        const hostile = '<img src=x onerror="alert(1)">'
        const menu = createMenu()
        const original = menu.model.content[0]
        const controller = new CategoryFilterController({
            menu,
            menuItemId: "categories",
            allLabel: hostile,
            categories: [{id: "one", label: hostile}]
        })
        controller.setSelected("one")
        expect(document.querySelector("img")).toBeNull()
        expect(controller.selectedCategory?.label).toBe(hostile)
        controller.destroy()
        expect(menu.model.content[0]).toBe(original)
        expect((menu.model.content[0] as OverviewMenuDropdownItem).title).toBe(
            "Original"
        )
        expect(document.querySelector("[role='status']")).toBeNull()
    })

    test("throws clearly when the host menu item is absent", () => {
        const menu = createMenu()
        expect(
            () =>
                new CategoryFilterController({
                    menu,
                    menuItemId: "missing",
                    categories: []
                })
        ).toThrow("Category filter menu item not found")
    })
})
