import {jest} from "@jest/globals"
import {
    DirectoryNavigator,
    type DirectoryEntry,
    type DirectoryNavigatorOptions,
    type DirectoryPathEntry
} from "../src/directory_navigator.js"
import {
    activateWithKeyboard,
    dispatchKeyboard,
    flushAsync,
    getLiveRegions
} from "./helpers.js"

const mounted: Array<{destroy: () => void}> = []
const rootPath: DirectoryPathEntry[] = [{id: "root", label: "Home"}]
const defaultEntries: DirectoryEntry[] = [
    {id: "projects", label: "Projects", kind: "folder"},
    {id: "notes", label: "Notes.md", kind: "file"},
    {id: "shortcut", label: "Shortcut", kind: "other"},
    {id: "locked", label: "Locked folder", kind: "folder", disabled: true}
]

function makeHost(): HTMLElement {
    const host = document.createElement("div")
    host.innerHTML = "<p>Host-owned placeholder</p>"
    document.body.appendChild(host)
    return host
}

function makeNavigator(
    host: HTMLElement,
    options: Partial<DirectoryNavigatorOptions> = {}
): DirectoryNavigator {
    const navigator = new DirectoryNavigator({
        dom: host,
        path: rootPath,
        entries: defaultEntries,
        ...options
    })
    mounted.push(navigator)
    return navigator
}

function entryButton(host: HTMLElement, id: string): HTMLButtonElement {
    return Array.from(
        host.querySelectorAll<HTMLButtonElement>(".fw-directory-entry-button")
    ).find(
        button => button.dataset.directoryEntryId === id
    ) as HTMLButtonElement
}

function pathButton(host: HTMLElement, id: string): HTMLButtonElement {
    return Array.from(
        host.querySelectorAll<HTMLButtonElement>("[data-directory-path-id]")
    ).find(button => button.dataset.directoryPathId === id) as HTMLButtonElement
}

function deferred(): {
    promise: Promise<void>
    resolve: () => void
    reject: () => void
} {
    let resolve = (): void => {}
    let reject = (): void => {}
    const promise = new Promise<void>((res, rej) => {
        resolve = res
        reject = rej
    })
    return {promise, resolve, reject}
}

describe("DirectoryNavigator", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
        document.head
            .querySelectorAll('link[href*="directory_navigator.css"]')
            .forEach(link => link.remove())
    })

    afterEach(() => {
        mounted.splice(0).forEach(instance => instance.destroy())
        document.body.innerHTML = ""
        jest.restoreAllMocks()
    })

    test("renders escaped breadcrumbs/entries and keeps metadata out of the DOM", () => {
        const host = makeHost()
        const pathId = 'root"><img src=x onerror="alert(1)">'
        const entryId = 'folder" onclick="alert(1)'
        makeNavigator(host, {
            path: [
                {id: pathId, label: '<img src=x onerror="alert(1)"> Home'},
                {id: "current", label: 'Current & "safe"'}
            ],
            entries: [
                {
                    id: entryId,
                    label: "<script>alert(1)</script> Folder",
                    kind: "folder",
                    metadata: {secret: "provider-secret"}
                }
            ]
        })

        expect(host.querySelector("img, script")).toBeNull()
        expect(host.querySelector(".fw-directory-root")).toBeNull()
        expect(host.textContent).not.toContain("Host-owned placeholder")
        expect(host.textContent).toContain(
            '<img src=x onerror="alert(1)"> Home'
        )
        expect(host.textContent).toContain("<script>alert(1)</script> Folder")
        expect(host.textContent).not.toContain("provider-secret")
        expect(entryButton(host, entryId).dataset.directoryEntryId).toBe(
            entryId
        )
        expect(entryButton(host, entryId).hasAttribute("onclick")).toBe(false)
        expect(entryButton(host, entryId).getAttribute("aria-label")).toContain(
            "Folder"
        )
    })

    test("requests folder navigation without taking ownership of the host path", () => {
        const host = makeHost()
        const onNavigate = jest.fn()
        const navigator = makeNavigator(host, {onNavigate})
        const projects = entryButton(host, "projects")
        projects.focus()

        activateWithKeyboard(projects, "Enter")
        expect(onNavigate).toHaveBeenCalledWith([
            {id: "root", label: "Home"},
            {id: "projects", label: "Projects"}
        ])
        expect(navigator.getPath()).toEqual(rootPath)

        navigator.setPath([
            ...rootPath,
            {id: "projects", label: "Projects"},
            {id: "chapter", label: "Chapter"}
        ])
        pathButton(host, "root").click()
        expect(onNavigate).toHaveBeenLastCalledWith(rootPath)
    })

    test("opens files/other entries, skips disabled entries, and supports arrow keys", () => {
        const host = makeHost()
        const onOpen = jest.fn()
        makeNavigator(host, {onOpen})
        const projects = entryButton(host, "projects")
        projects.focus()
        dispatchKeyboard(projects, "ArrowDown")
        expect(document.activeElement).toBe(entryButton(host, "notes"))
        dispatchKeyboard(entryButton(host, "notes"), "End")
        expect(document.activeElement).toBe(entryButton(host, "shortcut"))
        activateWithKeyboard(entryButton(host, "notes"), " ")
        expect(onOpen).toHaveBeenCalledWith({
            ...defaultEntries[1],
            disabled: false
        })

        entryButton(host, "locked").click()
        expect(onOpen).toHaveBeenCalledTimes(1)
        expect(entryButton(host, "locked").disabled).toBe(true)
    })

    test("exposes loading, empty, error/retry, and disabled states", () => {
        const host = makeHost()
        const onRefresh = jest.fn()
        const navigator = makeNavigator(host, {onRefresh})
        const live = getLiveRegions(host)[0]
        expect(live.getAttribute("aria-live")).toBe("polite")

        navigator.setLoading(true)
        expect(navigator.element.dataset.state).toBe("loading")
        expect(navigator.element.getAttribute("aria-busy")).toBe("true")
        expect(entryButton(host, "projects").disabled).toBe(true)
        expect(
            (host.querySelector(".fw-directory-refresh") as HTMLButtonElement)
                .disabled
        ).toBe(true)
        expect(live.textContent).toBe("Loading directory…")

        navigator.setLoading(false)
        navigator.setEntries([])
        expect(navigator.element.dataset.state).toBe("empty")
        expect(live.textContent).toBe("This directory is empty.")
        expect(
            host.querySelector(".fw-directory-empty")?.hasAttribute("hidden")
        ).toBe(false)

        navigator.setError('<img src=x onerror="alert(1)"> failed')
        expect(navigator.element.dataset.state).toBe("error")
        expect(host.querySelector(".fw-directory-error img")).toBeNull()
        expect(live.textContent).toBe('<img src=x onerror="alert(1)"> failed')
        const retry = host.querySelector(
            '[data-directory-action="retry"]'
        ) as HTMLButtonElement
        activateWithKeyboard(retry)
        expect(onRefresh).toHaveBeenCalledTimes(1)

        navigator.setError(null)
        navigator.setEntries(defaultEntries)
        navigator.setDisabled(true)
        expect(navigator.element.dataset.state).toBe("disabled")
        expect(live.textContent).toBe("Directory navigation is disabled.")
        expect(
            (host.querySelector(".fw-directory-refresh") as HTMLButtonElement)
                .disabled
        ).toBe(true)
        expect(
            host.querySelector(".fw-directory-list")?.hasAttribute("hidden")
        ).toBe(true)
        navigator.setDisabled(false)
        expect(entryButton(host, "projects").disabled).toBe(false)
    })

    test("tracks async refresh busy state and converts rejection to a safe retry state", async () => {
        const host = makeHost()
        const pending = deferred()
        const navigator = makeNavigator(host, {
            onRefresh: () => pending.promise
        })
        navigator.refresh()
        expect(navigator.element.dataset.busy).toBe("true")
        expect(navigator.element.getAttribute("aria-busy")).toBe("true")
        expect(
            (host.querySelector(".fw-directory-refresh") as HTMLButtonElement)
                .disabled
        ).toBe(true)
        pending.resolve()
        await flushAsync()
        expect(navigator.element.dataset.busy).toBe("false")
        expect(navigator.element.dataset.state).toBe("ready")

        const failed = deferred()
        const failingHost = makeHost()
        const failing = makeNavigator(failingHost, {
            onRefresh: () => failed.promise
        })
        failing.refresh()
        failed.reject()
        await flushAsync()
        expect(failing.element.dataset.state).toBe("error")
        expect(getLiveRegions(failingHost)[0].textContent).toBe(
            "The directory request failed. Please try again."
        )
        expect(host.textContent).not.toContain("provider-token")
    })

    test("preserves focus by stable ID across listing and breadcrumb updates", () => {
        const host = makeHost()
        const navigator = makeNavigator(host)
        entryButton(host, "notes").focus()
        navigator.setEntries([
            defaultEntries[2],
            defaultEntries[0],
            defaultEntries[1]
        ])
        expect(document.activeElement).toBe(entryButton(host, "notes"))

        navigator.setPath([
            ...rootPath,
            {id: "projects", label: "Projects"},
            {id: "chapter", label: "Chapter"}
        ])
        pathButton(host, "projects").focus()
        navigator.setPath([
            ...rootPath,
            {id: "projects", label: "Projects"},
            {id: "chapter", label: "Chapter"},
            {id: "section", label: "Section"}
        ])
        expect(document.activeElement).toBe(pathButton(host, "projects"))
    })

    test("keeps focus when an activated breadcrumb becomes the current page", () => {
        const host = makeHost()
        const onNavigate = jest.fn<(nextPath: DirectoryPathEntry[]) => void>()
        const navigator = makeNavigator(host, {
            path: [...rootPath, {id: "projects", label: "Projects"}],
            onNavigate
        })
        onNavigate.mockImplementation(nextPath => navigator.setPath(nextPath))
        const root = pathButton(host, "root")
        root.focus()
        activateWithKeyboard(root)
        const current = host.querySelector<HTMLElement>(
            '[data-directory-path-id="root"]'
        )!
        expect(current.getAttribute("aria-current")).toBe("page")
        expect(document.activeElement).toBe(current)
    })

    test("validates IDs atomically and returns defensive path snapshots", () => {
        const host = makeHost()
        const navigator = makeNavigator(host)
        expect(() =>
            navigator.setEntries([
                {id: "duplicate", label: "One", kind: "file"},
                {id: "duplicate", label: "Two", kind: "folder"}
            ])
        ).toThrow(/unique/)
        expect(entryButton(host, "projects")).not.toBeNull()
        expect(() =>
            navigator.setPath([
                {id: "same", label: "One"},
                {id: "same", label: "Two"}
            ])
        ).toThrow(/unique/)
        const snapshot = navigator.getPath()
        snapshot[0].label = "Mutated"
        snapshot.push({id: "new", label: "New"})
        expect(navigator.getPath()).toEqual(rootPath)
    })

    test("does not call provider APIs or parse opaque IDs", () => {
        const host = makeHost()
        const originalFetch = globalThis.fetch
        const fetchMock = jest.fn<typeof fetch>()
        globalThis.fetch = fetchMock
        try {
            const onNavigate = jest.fn()
            const opaqueId = "../../provider:secret?token=do-not-parse"
            makeNavigator(host, {
                entries: [{id: opaqueId, label: "Opaque", kind: "folder"}],
                onNavigate
            })
            activateWithKeyboard(entryButton(host, opaqueId))
            expect(onNavigate).toHaveBeenCalledWith([
                ...rootPath,
                {id: opaqueId, label: "Opaque"}
            ])
            expect(fetchMock).not.toHaveBeenCalled()
        } finally {
            globalThis.fetch = originalFetch
        }
    })

    test("reinitializing a host removes the old owner and requests CSS", () => {
        const host = makeHost()
        const oldOpen = jest.fn()
        const newOpen = jest.fn()
        const oldNavigator = makeNavigator(host, {onOpen: oldOpen})
        const newNavigator = makeNavigator(host, {onOpen: newOpen})
        expect(host.querySelectorAll(".fw-directory-navigator")).toHaveLength(1)
        expect(oldNavigator.element.isConnected).toBe(false)
        expect(newNavigator.element.isConnected).toBe(true)
        expect(
            document.head.querySelectorAll(
                'link[href*="directory_navigator.css"]'
            ).length
        ).toBeGreaterThan(0)
        activateWithKeyboard(entryButton(host, "notes"))
        expect(newOpen).toHaveBeenCalledTimes(1)
        expect(oldOpen).not.toHaveBeenCalled()
        oldNavigator.destroy()
        expect(host.querySelectorAll(".fw-directory-navigator")).toHaveLength(1)
    })

    test("destroy ignores late async completion and is idempotent", async () => {
        const host = makeHost()
        const pending = deferred()
        const navigator = makeNavigator(host, {
            onRefresh: () => pending.promise
        })
        navigator.refresh()
        navigator.destroy()
        pending.resolve()
        await flushAsync()
        navigator.destroy()
        navigator.setEntries([{id: "late", label: "Late", kind: "file"}])

        expect(host.children).toHaveLength(0)
        expect(navigator.getPath()).toEqual([])
        expect(getLiveRegions(host)).toHaveLength(0)
    })
})
