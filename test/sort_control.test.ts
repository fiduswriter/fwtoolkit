import {beforeEach, describe, expect, test} from "@jest/globals"

import {SortControl} from "../src/datatable/sort_control.js"

describe("SortControl", () => {
    beforeEach(() => {
        sessionStorage.clear()
    })

    test("offers every column in both directions", () => {
        const control = new SortControl({
            id: "test-sort",
            options: [
                {column: 2, label: "Title"},
                {column: 3, label: "Date"}
            ],
            value: {column: 2, dir: "asc"}
        })
        const values = Array.from(control.select.options).map(
            option => option.value
        )
        expect(values).toEqual(["2:asc", "2:desc", "3:asc", "3:desc"])
        expect(control.select.options[0].textContent).toBe("Title ascending")
        expect(control.select.options[3].textContent).toBe("Date descending")
        expect(control.select.value).toBe("2:asc")
    })

    test("notifies the host when the selection changes", () => {
        const changes: {column: number; dir: "asc" | "desc"}[] = []
        const control = new SortControl({
            options: [{column: 2, label: "Title"}],
            value: {column: 2, dir: "asc"},
            onChange: value => changes.push(value)
        })
        control.select.value = "2:desc"
        control.select.dispatchEvent(new Event("change"))
        expect(changes).toEqual([{column: 2, dir: "desc"}])
        expect(control.getValue()).toEqual({column: 2, dir: "desc"})
    })

    test("remembers the chosen sort under its storage key", () => {
        const control = new SortControl({
            options: [{column: 2, label: "Title"}],
            value: {column: 2, dir: "asc"},
            storageKey: "test-sort"
        })
        control.select.value = "2:desc"
        control.select.dispatchEvent(new Event("change"))
        expect(
            JSON.parse(sessionStorage.getItem("test-sort") as string)
        ).toEqual({column: 2, dir: "desc"})

        const restored = new SortControl({
            options: [{column: 2, label: "Title"}],
            value: {column: 2, dir: "asc"},
            storageKey: "test-sort"
        })
        expect(restored.getStoredValue()).toEqual({column: 2, dir: "desc"})
    })

    test("ignores a corrupt storage entry", () => {
        sessionStorage.setItem("test-sort", "not json")
        const control = new SortControl({
            options: [{column: 2, label: "Title"}],
            value: {column: 2, dir: "asc"},
            storageKey: "test-sort"
        })
        expect(control.getStoredValue()).toBeNull()
    })
})
