import {jest} from "@jest/globals"

import {
    TreeView,
    TreeViewChildrenLoader,
    TreeViewItem
} from "../src/tree_view.js"
import {
    activateWithKeyboard,
    dispatchKeyboard,
    flushAsync,
    waitFor
} from "./helpers.js"

const item = (dom: HTMLElement, id: string): HTMLElement =>
    Array.from(dom.querySelectorAll<HTMLElement>("[data-tree-item-id]")).find(
        element => element.dataset.treeItemId === id
    )!

const click = (element: Element): void => {
    element.dispatchEvent(
        new MouseEvent("click", {bubbles: true, cancelable: true})
    )
}

const deferred = <T>() => {
    let resolve!: (value: T) => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<T>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise
        reject = rejectPromise
    })
    return {promise, resolve, reject}
}

const createTree = (
    options: Partial<ConstructorParameters<typeof TreeView>[0]> = {}
) => {
    const dom = document.createElement("div")
    document.body.append(dom)
    const tree = new TreeView({
        dom,
        items: [
            {
                id: "root",
                label: "Root",
                expanded: true,
                children: [
                    {id: "alpha", label: "Alpha"},
                    {
                        id: "branch",
                        label: "Branch",
                        children: [{id: "child", label: "Child"}]
                    },
                    {
                        id: "disabled",
                        label: "Disabled",
                        disabled: true,
                        children: [
                            {id: "disabled-child", label: "Disabled child"}
                        ]
                    }
                ]
            },
            {id: "last", label: "Last"}
        ],
        ...options
    })
    return {dom, tree}
}

describe("TreeView", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders tree/group semantics, stable ids and one roving tab stop", () => {
        const {dom, tree} = createTree({id: "host-tree"})
        expect(dom.getAttribute("role")).toBe("tree")
        expect(dom.getAttribute("aria-label")).toBe("Tree")
        expect(dom.querySelectorAll('[role="treeitem"]')).toHaveLength(7)
        expect(
            dom.querySelectorAll('[role="treeitem"][tabindex="0"]')
        ).toHaveLength(1)
        expect(
            dom.querySelectorAll('[role="treeitem"][tabindex="-1"]')
        ).toHaveLength(6)
        expect(item(dom, "root").id).toBe("host-tree-item-root")
        expect(item(dom, "root").getAttribute("aria-level")).toBe("1")
        expect(item(dom, "root").getAttribute("aria-setsize")).toBe("2")
        expect(item(dom, "alpha").getAttribute("aria-posinset")).toBe("1")
        expect(item(dom, "root").getAttribute("aria-expanded")).toBe("true")
        expect(item(dom, "branch").getAttribute("aria-expanded")).toBe("false")
        expect(dom.querySelector('[role="group"]')?.getAttribute("role")).toBe(
            "group"
        )
        expect(item(dom, "child").closest("[hidden]")).not.toBeNull()
        expect(tree.getSelected()).toEqual([])
    })

    test("supports arrows, Home/End and Enter/Space selection", () => {
        const onSelect = jest.fn()
        const {dom, tree} = createTree({onSelect})
        const root = item(dom, "root")
        root.focus()
        dispatchKeyboard(root, "ArrowDown")
        expect(document.activeElement).toBe(item(dom, "alpha"))
        dispatchKeyboard(document.activeElement as HTMLElement, "ArrowDown")
        expect(document.activeElement).toBe(item(dom, "branch"))
        dispatchKeyboard(document.activeElement as HTMLElement, "ArrowRight")
        expect(document.activeElement).toBe(item(dom, "branch"))
        dispatchKeyboard(document.activeElement as HTMLElement, "ArrowRight")
        expect(document.activeElement).toBe(item(dom, "child"))
        dispatchKeyboard(document.activeElement as HTMLElement, "ArrowLeft")
        expect(document.activeElement).toBe(item(dom, "branch"))
        dispatchKeyboard(document.activeElement as HTMLElement, "End")
        expect(document.activeElement).toBe(item(dom, "last"))
        activateWithKeyboard(document.activeElement as HTMLElement, "Enter")
        expect(tree.getSelected()).toEqual(["last"])
        expect(onSelect).toHaveBeenLastCalledWith(["last"])
        dispatchKeyboard(document.activeElement as HTMLElement, "Home")
        expect(document.activeElement).toBe(item(dom, "root"))
        activateWithKeyboard(document.activeElement as HTMLElement, " ")
        expect(tree.getSelected()).toEqual(["root"])
        expect(onSelect).toHaveBeenLastCalledWith(["root"])
    })

    test("expands and collapses with ArrowRight/ArrowLeft without selecting", () => {
        const {dom, tree} = createTree()
        const branch = item(dom, "branch")
        branch.focus()
        dispatchKeyboard(branch, "ArrowRight")
        const expandedBranch = item(dom, "branch")
        expect(expandedBranch.getAttribute("aria-expanded")).toBe("true")
        expect(tree.getSelected()).toEqual([])
        expect(document.activeElement).toBe(expandedBranch)
        dispatchKeyboard(expandedBranch, "ArrowLeft")
        expect(item(dom, "branch").getAttribute("aria-expanded")).toBe("false")
        expect(document.activeElement).toBe(item(dom, "branch"))
    })

    test("keeps disabled nodes focusable but blocks selection and expansion", () => {
        const onSelect = jest.fn()
        const {dom, tree} = createTree({onSelect})
        const disabled = item(dom, "disabled")
        disabled.focus()
        expect(disabled.getAttribute("aria-disabled")).toBe("true")
        activateWithKeyboard(disabled, "Enter")
        click(disabled)
        expect(tree.getSelected()).toEqual([])
        expect(onSelect).not.toHaveBeenCalled()
        expect(tree.expand("disabled")).toBe(false)
        expect(disabled.getAttribute("aria-expanded")).toBe("false")
        dispatchKeyboard(disabled, "ArrowDown")
        expect(document.activeElement).toBe(item(dom, "last"))
    })

    test("does not initially expand a disabled branch", () => {
        const {dom} = createTree({
            items: [
                {
                    id: "disabled",
                    label: "Disabled",
                    disabled: true,
                    expanded: true,
                    children: [{id: "child", label: "Child"}]
                }
            ]
        })
        expect(item(dom, "disabled").getAttribute("aria-expanded")).toBe(
            "false"
        )
        expect(item(dom, "child").closest("[hidden]")).not.toBeNull()
    })

    test("disclosure clicks expand without changing selection", () => {
        const {dom, tree} = createTree({selected: "alpha"})
        const toggle = dom.querySelector<HTMLButtonElement>(
            '[data-tree-toggle="branch"]'
        )!
        click(toggle)
        expect(item(dom, "branch").getAttribute("aria-expanded")).toBe("true")
        expect(tree.getSelected()).toEqual(["alpha"])
        expect(item(dom, "child").closest("[hidden]")).toBeNull()
    })

    test("supports multiple selection, defensive results and programmatic selection", () => {
        const onSelect = jest.fn()
        const {dom, tree} = createTree({selectionMode: "multiple", onSelect})
        expect(dom.getAttribute("aria-multiselectable")).toBe("true")
        activateWithKeyboard(item(dom, "alpha"), "Enter")
        activateWithKeyboard(item(dom, "branch"), " ")
        expect(tree.getSelected()).toEqual(["alpha", "branch"])
        const result = tree.getSelected()
        result.push("last")
        expect(tree.getSelected()).toEqual(["alpha", "branch"])
        tree.setSelected(["last", "last", "missing"])
        expect(tree.getSelected()).toEqual(["last"])
        expect(item(dom, "last").getAttribute("aria-selected")).toBe("true")
        expect(onSelect).toHaveBeenCalledTimes(2)
        activateWithKeyboard(item(dom, "last"), "Enter")
        expect(tree.getSelected()).toEqual([])
    })

    test("escapes hostile labels, accessible names and ids", () => {
        const hostile = 'x"><img src=x onerror="alert(1)">'
        const {dom, tree} = createTree({
            id: 'tree"><img src=x onerror="alert(1)">',
            label: hostile,
            items: [{id: hostile, label: hostile, hasChildren: true}]
        })
        expect(dom.querySelector("img")).toBeNull()
        const rendered = item(dom, hostile)
        expect(rendered.textContent).toContain(hostile)
        expect(rendered.dataset.treeItemId).toBe(hostile)
        expect(rendered.id).toBe(`${tree.id}-item-${hostile}`)
        expect(dom.getAttribute("aria-label")).toBe(hostile)
        expect(
            dom
                .querySelector(".fw-tree-view-toggle")
                ?.getAttribute("aria-label")
        ).toContain(hostile)
    })

    test("loads children asynchronously and announces loading and success", async () => {
        const pending = deferred<readonly TreeViewItem[]>()
        let signal: AbortSignal | undefined
        const loadChildren = jest.fn(
            (_item: TreeViewItem, requestSignal: AbortSignal) => {
                signal = requestSignal
                return pending.promise
            }
        )
        const {dom, tree} = createTree({
            items: [{id: "lazy", label: "Lazy", hasChildren: true}],
            loadChildren
        })
        expect(tree.expand("lazy")).toBe(true)
        expect(loadChildren).toHaveBeenCalledTimes(1)
        expect(signal?.aborted).toBe(false)
        expect(item(dom, "lazy").getAttribute("aria-busy")).toBe("true")
        const status = dom.querySelector<HTMLElement>(".fw-tree-view-status")!
        expect(status.getAttribute("aria-live")).toBe("polite")
        expect(status.textContent).toBe("Loading children…")
        item(dom, "lazy").focus()
        pending.resolve([{id: "loaded", label: "Loaded"}])
        await waitFor(() => expect(item(dom, "loaded")).toBeDefined())
        expect(document.activeElement).toBe(item(dom, "lazy"))
        expect(item(dom, "lazy").getAttribute("aria-expanded")).toBe("true")
        expect(dom.querySelector(".fw-tree-view-status")?.textContent).toBe(
            "Children loaded."
        )
    })

    test("starts loading newly revealed expanded descendants", async () => {
        const loadChildren = jest
            .fn<TreeViewChildrenLoader>()
            .mockResolvedValueOnce([
                {
                    id: "branch",
                    label: "Branch",
                    hasChildren: true,
                    expanded: true
                }
            ])
            .mockResolvedValueOnce([{id: "leaf", label: "Leaf"}])
        const {dom} = createTree({
            items: [
                {id: "lazy", label: "Lazy", hasChildren: true, expanded: true}
            ],
            loadChildren
        })
        expect(loadChildren).toHaveBeenCalledTimes(1)
        await waitFor(() => expect(item(dom, "leaf")).toBeDefined())
        expect(loadChildren).toHaveBeenCalledTimes(2)
        expect(item(dom, "branch").getAttribute("aria-expanded")).toBe("true")
        expect(item(dom, "branch").getAttribute("aria-busy")).toBeNull()
    })

    test("cancels collapsed requests and ignores stale responses after retry", async () => {
        const first = deferred<readonly TreeViewItem[]>()
        const second = deferred<readonly TreeViewItem[]>()
        const signals: AbortSignal[] = []
        const loadChildren = jest
            .fn<TreeViewChildrenLoader>()
            .mockImplementationOnce(
                (_item: TreeViewItem, signal: AbortSignal) => {
                    signals.push(signal)
                    return first.promise
                }
            )
            .mockImplementationOnce(
                (_item: TreeViewItem, signal: AbortSignal) => {
                    signals.push(signal)
                    return second.promise
                }
            )
        const {dom, tree} = createTree({
            items: [{id: "lazy", label: "Lazy", hasChildren: true}],
            loadChildren
        })
        tree.expand("lazy")
        expect(tree.collapse("lazy")).toBe(true)
        expect(signals[0].aborted).toBe(true)
        expect(dom.querySelector(".fw-tree-view-status")?.textContent).toBe("")
        tree.expand("lazy")
        second.resolve([{id: "current", label: "Current"}])
        await waitFor(() => expect(item(dom, "current")).toBeDefined())
        first.resolve([{id: "stale", label: "Stale"}])
        await flushAsync()
        expect(item(dom, "stale")).toBeUndefined()
        expect(item(dom, "current").textContent).toContain("Current")
    })

    test("announces load errors politely and can retry", async () => {
        const loadChildren = jest
            .fn<TreeViewChildrenLoader>()
            .mockRejectedValueOnce(new Error("offline"))
            .mockResolvedValueOnce([{id: "retry", label: "Retry"}])
        const {dom, tree} = createTree({
            items: [{id: "lazy", label: "Lazy", hasChildren: true}],
            loadChildren
        })
        tree.expand("lazy")
        await waitFor(() =>
            expect(dom.querySelector(".fw-tree-view-status")?.textContent).toBe(
                "Could not load children."
            )
        )
        expect(item(dom, "lazy").getAttribute("aria-busy")).toBeNull()
        expect(item(dom, "lazy").classList.contains("fw-load-error")).toBe(true)
        tree.collapse("lazy")
        tree.expand("lazy")
        await waitFor(() => expect(item(dom, "retry")).toBeDefined())
        expect(dom.querySelector(".fw-tree-view-status")?.textContent).toBe(
            "Children loaded."
        )
    })

    test("turns invalid loader results into polite errors", async () => {
        const loadChildren = jest
            .fn<TreeViewChildrenLoader>()
            .mockResolvedValueOnce([
                {id: "duplicate", label: "A"},
                {id: "duplicate", label: "B"}
            ])
            .mockResolvedValueOnce([{id: "valid", label: "Valid"}])
        const {dom, tree} = createTree({
            items: [{id: "lazy", label: "Lazy", hasChildren: true}],
            loadChildren
        })
        tree.expand("lazy")
        await waitFor(() =>
            expect(dom.querySelector(".fw-tree-view-status")?.textContent).toBe(
                "Could not load children."
            )
        )
        expect(item(dom, "duplicate")).toBeUndefined()
        tree.collapse("lazy")
        tree.expand("lazy")
        await waitFor(() => expect(item(dom, "valid")).toBeDefined())
    })

    test("clears busy state when a loader rejects with AbortError itself", async () => {
        const loadChildren = jest
            .fn<TreeViewChildrenLoader>()
            .mockRejectedValueOnce(new DOMException("Cancelled", "AbortError"))
            .mockResolvedValueOnce([{id: "after-abort", label: "After abort"}])
        const {dom, tree} = createTree({
            items: [{id: "lazy", label: "Lazy", hasChildren: true}],
            loadChildren
        })
        tree.expand("lazy")
        await waitFor(() =>
            expect(item(dom, "lazy").hasAttribute("aria-busy")).toBe(false)
        )
        expect(item(dom, "lazy").classList.contains("fw-load-error")).toBe(
            false
        )
        tree.collapse("lazy")
        tree.expand("lazy")
        await waitFor(() => expect(item(dom, "after-abort")).toBeDefined())
    })

    test("preserves focus, expansion and selection across setItems reloads", () => {
        const {dom, tree} = createTree()
        tree.expand("branch")
        const child = item(dom, "child")
        child.focus()
        activateWithKeyboard(child, "Enter")
        const childId = child.id
        tree.setItems([
            {
                id: "root",
                label: "Root reloaded",
                children: [
                    {
                        id: "branch",
                        label: "Branch reloaded",
                        children: [{id: "child", label: "Child reloaded"}]
                    }
                ]
            }
        ])
        expect(item(dom, "root").getAttribute("aria-expanded")).toBe("true")
        expect(item(dom, "branch").getAttribute("aria-expanded")).toBe("true")
        expect(document.activeElement).toBe(item(dom, "child"))
        expect(document.activeElement?.id).toBe(childId)
        expect(tree.getSelected()).toEqual(["child"])
        expect(item(dom, "child").getAttribute("aria-selected")).toBe("true")
    })

    test("setItems cancels in-flight work and destroy aborts and removes owned DOM", async () => {
        const pending = deferred<readonly TreeViewItem[]>()
        let signal: AbortSignal | undefined
        const {dom, tree} = createTree({
            items: [{id: "lazy", label: "Lazy", hasChildren: true}],
            loadChildren: (_item, requestSignal) => {
                signal = requestSignal
                return pending.promise
            }
        })
        tree.expand("lazy")
        tree.setItems([{id: "replacement", label: "Replacement"}])
        expect(signal?.aborted).toBe(true)
        expect(item(dom, "replacement")).toBeDefined()
        pending.resolve([{id: "late", label: "Late"}])
        await flushAsync()
        expect(item(dom, "late")).toBeUndefined()

        const secondSignal = deferred<readonly TreeViewItem[]>()
        let destroySignal: AbortSignal | undefined
        const second = createTree({
            items: [{id: "lazy", label: "Lazy", hasChildren: true}],
            loadChildren: (_item, requestSignal) => {
                destroySignal = requestSignal
                return secondSignal.promise
            }
        })
        second.tree.expand("lazy")
        second.tree.destroy()
        expect(destroySignal?.aborted).toBe(true)
        expect(second.dom.children).toHaveLength(0)
        expect(second.dom.id).toBe("")
        second.tree.destroy()
        second.tree.setItems([{id: "ignored", label: "Ignored"}])
        secondSignal.resolve([{id: "also-late", label: "Also late"}])
        await flushAsync()
        expect(second.dom.children).toHaveLength(0)
    })

    test("preserves existing expansion while honoring initial expansion for new ids", () => {
        const {dom, tree} = createTree()
        tree.collapse("root")
        tree.setItems([
            {
                id: "root",
                label: "Root",
                expanded: true,
                children: [
                    {id: "alpha", label: "Alpha"},
                    {
                        id: "new-branch",
                        label: "New branch",
                        expanded: true,
                        children: [{id: "new-child", label: "New child"}]
                    }
                ]
            }
        ])
        expect(item(dom, "root").getAttribute("aria-expanded")).toBe("false")
        expect(item(dom, "new-branch").getAttribute("aria-expanded")).toBe(
            "true"
        )
        expect(item(dom, "new-child").closest("[hidden]")?.id).toBe(
            `${tree.id}-group-root`
        )
        tree.expand("root")
        expect(item(dom, "new-child").closest("[hidden]")).toBeNull()
    })

    test("selection mode none removes selection semantics and blocks callbacks", () => {
        const onSelect = jest.fn()
        const {dom, tree} = createTree({
            selectionMode: "none",
            selected: "root",
            onSelect
        })
        expect(tree.getSelected()).toEqual([])
        expect(dom.hasAttribute("aria-multiselectable")).toBe(false)
        expect(dom.querySelector("[aria-selected]")).toBeNull()
        activateWithKeyboard(item(dom, "root"), "Enter")
        expect(onSelect).not.toHaveBeenCalled()
    })

    test("rejects duplicate ids before creating an ambiguous tree", () => {
        expect(() =>
            createTree({
                items: [
                    {id: "same", label: "A"},
                    {id: "same", label: "B"}
                ]
            })
        ).toThrow("Duplicate TreeView item id")
    })

    test("loads the component stylesheet through staticUrl", () => {
        createTree()
        expect(
            document.head.querySelector(
                'link[href="css/fwtoolkit/tree_view.css"]'
            )
        ).not.toBeNull()
    })
})
