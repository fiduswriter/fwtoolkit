import {
    PermissionBadge,
    type AccessRightIndicator,
    type PermissionBadgeIcon,
    type PermissionBadgeOptions,
    type PermissionBadgeValue,
    type PermissionBadgeVariant
} from "../src/permission_badge.js"
import {focus} from "./helpers.js"

const mounted: PermissionBadge[] = []

function makeHost(): HTMLElement {
    const host = document.createElement("div")
    host.innerHTML = "<p>Host-owned placeholder</p>"
    document.body.appendChild(host)
    return host
}

function makeBadge(
    host: HTMLElement,
    options: Partial<PermissionBadgeOptions> = {}
): PermissionBadge {
    const badge: AccessRightIndicator = new PermissionBadge({
        dom: host,
        label: "Can edit",
        ...options
    })
    mounted.push(badge)
    return badge
}

describe("PermissionBadge", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
        document.head
            .querySelectorAll('link[href*="permission_badge.css"]')
            .forEach(link => link.remove())
    })

    afterEach(() => {
        mounted.splice(0).forEach(badge => badge.destroy())
        document.body.innerHTML = ""
    })

    test("renders escaped text, icon, and tooltip without raw HTML injection", () => {
        const host = makeHost()
        const label = '<img src=x onerror="alert(1)"> Editor'
        const tooltip = '<svg onload="alert(1)">May edit shared content</svg>'
        makeBadge(host, {label, tooltip, icon: "pen-to-square"})
        const badge = host.querySelector(".fw-permission-badge") as HTMLElement
        expect(host.querySelector("img, svg, [onerror], [onload]")).toBeNull()
        expect(host.querySelector("p")).toBeNull()
        expect(
            host.querySelector(".fw-permission-badge-label")?.textContent
        ).toBe(label)
        expect(host.querySelector('[role="tooltip"]')?.textContent).toBe(
            tooltip
        )
        expect(badge.getAttribute("aria-label")).toBe(label)
        expect(badge.title).toBe(tooltip)
        expect(
            badge.querySelector(".fw-permission-badge-icon")?.classList
        ).toContain("fa-pen-to-square")
    })

    test("provides an accessible compact presentation with visible meaning beyond color", () => {
        const host = makeHost()
        const badge = makeBadge(host, {
            label: "Can view",
            icon: "eye",
            variant: "info",
            compact: true,
            accessibleName: "Read-only access"
        })
        expect(badge.element.classList).toContain(
            "fw-permission-badge--compact"
        )
        expect(badge.element.tabIndex).toBe(0)
        expect(badge.element.getAttribute("aria-label")).toBe(
            "Read-only access"
        )
        const label = host.querySelector(
            ".fw-permission-badge-label"
        ) as HTMLElement
        const tooltip = host.querySelector('[role="tooltip"]') as HTMLElement
        expect(label.textContent).toBe("Can view")
        expect(label.hidden).toBe(false)
        expect(label.getAttribute("aria-hidden")).toBeNull()
        expect(tooltip.textContent).toBe("Can view")
        expect(tooltip.id).not.toBe("")
        expect(badge.element.getAttribute("aria-describedby")).toBe(tooltip.id)
        focus(badge.element)
        expect(document.activeElement).toBe(badge.element)

        badge.update({compact: false, tooltip: undefined})
        expect(badge.element.hasAttribute("tabindex")).toBe(false)
        expect(badge.element.hasAttribute("aria-describedby")).toBe(false)
        expect(label.classList).not.toContain(
            "fw-permission-badge-label--hidden"
        )
    })

    test.each([
        ["neutral", "fa-user"],
        ["info", "fa-circle-info"],
        ["success", "fa-circle-check"],
        ["warning", "fa-triangle-exclamation"],
        ["danger", "fa-lock"]
    ] as const)(
        "maps the %s variant to its semantic default icon",
        (variant, icon) => {
            const host = makeHost()
            const badge = makeBadge(host, {variant})
            expect(badge.element.dataset.variant).toBe(variant)
            expect(
                badge.element.querySelector(".fw-permission-badge-icon")
                    ?.classList
            ).toContain(icon)
            expect(
                host.querySelector(".fw-permission-badge-label")?.textContent
            ).toBe("Can edit")
        }
    )

    test("allowlists variants/icons and falls back for blank labels", () => {
        const host = makeHost()
        const badge = makeBadge(host, {
            label: "   ",
            variant: 'success" onclick="alert(1)' as PermissionBadgeVariant,
            icon: 'pen"><img src=x onerror="alert(1)' as PermissionBadgeIcon
        })
        expect(badge.element.dataset.variant).toBe("neutral")
        expect(
            badge.element.querySelector(".fw-permission-badge-icon")?.classList
        ).toContain("fa-user")
        expect(badge.element.getAttribute("aria-label")).toBe("Permission")
        expect(host.querySelector("img, [onclick], [onerror]")).toBeNull()
        expect(badge.getValue().label).toBe("Permission")
    })

    test("updates value, disabled semantics, and keeps the same DOM identity/focus", () => {
        const host = makeHost()
        const badge = makeBadge(host, {compact: true})
        const root = badge.element
        focus(root)
        badge.update({
            label: "Owner",
            variant: "success",
            icon: "crown",
            compact: true,
            tooltip: "Full control",
            disabled: true
        })
        expect(badge.element).toBe(root)
        expect(document.activeElement).toBe(root)
        expect(root.dataset.disabled).toBe("true")
        expect(root.getAttribute("aria-disabled")).toBe("true")
        expect(root.getAttribute("aria-label")).toBe("Owner")
        expect(root.title).toBe("Full control")
        expect(root.tabIndex).toBe(0)

        const snapshot = badge.getValue()
        snapshot.label = "Changed"
        snapshot.variant = "danger"
        expect(badge.getValue()).toEqual({
            label: "Owner",
            variant: "success",
            icon: "crown",
            compact: true,
            tooltip: "Full control",
            accessibleName: undefined,
            disabled: true
        } satisfies PermissionBadgeValue)
        badge.setValue({label: "No access", variant: "danger", disabled: false})
        expect(root.getAttribute("aria-disabled")).toBe("false")
        expect(root.hasAttribute("aria-describedby")).toBe(false)
        expect(root.title).toBe("No access")
    })

    test("reinitializing a host removes the old owner and requests CSS", () => {
        const host = makeHost()
        const oldBadge = makeBadge(host, {label: "Old"})
        const newBadge = makeBadge(host, {label: "New"})
        expect(oldBadge.element.isConnected).toBe(false)
        expect(host.querySelectorAll(".fw-permission-badge")).toHaveLength(1)
        expect(
            document.head.querySelectorAll('link[href*="permission_badge.css"]')
                .length
        ).toBeGreaterThan(0)
        oldBadge.destroy()
        expect(host.querySelectorAll(".fw-permission-badge")).toHaveLength(1)
        expect(newBadge.element.isConnected).toBe(true)
    })

    test("destroy removes owned DOM and ignores later updates", () => {
        const host = makeHost()
        const badge = makeBadge(host, {label: "Temporary", compact: true})
        badge.destroy()
        expect(host.children).toHaveLength(0)
        badge.destroy()
        badge.setValue({label: "Late"})
        badge.update({compact: false})
        expect(host.children).toHaveLength(0)
        expect(badge.getValue().label).toBe("Temporary")
    })
})
