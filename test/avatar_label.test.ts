import {jest} from "@jest/globals"
import {
    AvatarLabel,
    type AvatarLabelOptions,
    type AvatarLabelValue
} from "../src/avatar_label.js"

const mounted: AvatarLabel[] = []

function makeHost(): HTMLElement {
    const host = document.createElement("div")
    host.innerHTML = "<p>Host-owned placeholder</p>"
    document.body.appendChild(host)
    return host
}

function makeAvatar(
    host: HTMLElement,
    options: Partial<AvatarLabelOptions> = {}
): AvatarLabel {
    const avatar = new AvatarLabel({
        dom: host,
        name: "Ada Lovelace",
        ...options
    })
    mounted.push(avatar)
    return avatar
}

function image(host: HTMLElement): HTMLImageElement {
    return host.querySelector<HTMLImageElement>(
        ".fw-avatar-label-image"
    ) as HTMLImageElement
}

function fallback(host: HTMLElement): HTMLElement {
    return host.querySelector(".fw-avatar-label-fallback") as HTMLElement
}

describe("AvatarLabel", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
        document.head
            .querySelectorAll('link[href*="avatar_label.css"]')
            .forEach(link => link.remove())
    })

    afterEach(() => {
        mounted.splice(0).forEach(avatar => avatar.destroy())
        document.body.innerHTML = ""
        jest.restoreAllMocks()
    })

    test("escapes hostile names, secondary text, and fallback initials", () => {
        const host = makeHost()
        const label = '<img src=x onerror="alert(1)"> & "Ada"'
        const secondary = '<svg onload="alert(1)">Editor</svg>'
        const initials = "<script>alert(1)</script>"
        const avatar = makeAvatar(host, {
            name: label,
            secondaryText: secondary,
            initials,
            accessibleName: '"><img src=x onerror="alert(1)">'
        })

        expect(host.querySelector("img.fw-avatar-label-image")).not.toBeNull()
        expect(
            host.querySelector("svg, script, [onerror], [onload]")
        ).toBeNull()
        expect(host.querySelector(".fw-avatar-label-name")?.textContent).toBe(
            label
        )
        expect(
            host.querySelector(".fw-avatar-label-secondary")?.textContent
        ).toBe(secondary)
        expect(fallback(host).textContent).toBe(initials)
        expect(avatar.element.getAttribute("aria-label")).toBe(
            '"><img src=x onerror="alert(1)">'
        )
    })

    test("derives and updates initials and accessible names", () => {
        const host = makeHost()
        const avatar = makeAvatar(host, {
            name: "Ada Lovelace",
            secondaryText: "Editor"
        })
        expect(fallback(host).textContent).toBe("AL")
        expect(avatar.element.getAttribute("aria-label")).toBe(
            "Ada Lovelace, Editor"
        )
        expect(avatar.element.getAttribute("role")).toBe("img")
        expect(image(host).alt).toBe("")

        avatar.update({name: "Grace", secondaryText: undefined})
        expect(fallback(host).textContent).toBe("G")
        expect(avatar.element.getAttribute("aria-label")).toBe("Grace")
        avatar.setValue({name: "", accessibleName: "Unknown contributor"})
        expect(fallback(host).textContent).toBe("?")
        expect(
            host.querySelector<HTMLElement>(".fw-avatar-label-name")?.hidden
        ).toBe(true)
        expect(avatar.element.getAttribute("aria-label")).toBe(
            "Unknown contributor"
        )
        avatar.update({name: "", secondaryText: "", accessibleName: undefined})
        expect(avatar.element.getAttribute("aria-label")).toBe("Avatar")
    })

    test("supports named sizes and clamps finite numeric sizes", () => {
        const host = makeHost()
        const avatar = makeAvatar(host)
        const media = host.querySelector(
            ".fw-avatar-label-media"
        ) as HTMLElement
        for (const [size, pixels] of [
            ["small", 32],
            ["medium", 48],
            ["large", 64],
            [1, 24],
            [99.6, 100],
            [500, 128]
        ] as const) {
            avatar.update({size})
            expect(media.style.getPropertyValue("--fw-avatar-label-size")).toBe(
                `${pixels}px`
            )
        }
        avatar.update({size: Number.NaN})
        expect(avatar.element.dataset.size).toBe("medium")
        expect(media.style.getPropertyValue("--fw-avatar-label-size")).toBe(
            "48px"
        )
    })

    test.each([
        "javascript:alert(1)",
        "JaVaScRiPt:alert(1)",
        "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+",
        "file:///etc/passwd",
        "http://[",
        "/avatar\njavascript:alert(1)"
    ])("rejects executable or unsupported image source %s", src => {
        const host = makeHost()
        const avatar = makeAvatar(host, {src})
        expect(image(host).hasAttribute("src")).toBe(false)
        expect(fallback(host).hasAttribute("hidden")).toBe(false)
        expect(avatar.element.dataset.imageState).toBe("none")
    })

    test.each([
        "https://example.test/avatar.png",
        "http://example.test/avatar.png",
        "/avatars/ada.png",
        "../avatars/ada.png",
        "blob:https://example.test/opaque-id",
        "data:image/png;base64,iVBORw0KGgo=",
        "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
        "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==",
        "data:image/webp;base64,UklGRg==",
        "data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZg==",
        "data:image/bmp;base64,Qk0=",
        "data:image/x-icon;base64,AAABAA=="
    ])("accepts safe image source %s", src => {
        const host = makeHost()
        const avatar = makeAvatar(host, {src})
        expect(image(host).getAttribute("src")).toBe(src)
        expect(avatar.element.dataset.imageState).toBe("loading")
        expect(fallback(host).hidden).toBe(false)
    })

    test("keeps the fallback through loading and after an image error", () => {
        const host = makeHost()
        const avatar = makeAvatar(host, {src: "/avatar.png"})
        expect(image(host).hidden).toBe(true)
        expect(fallback(host).hidden).toBe(false)

        image(host).dispatchEvent(new Event("load"))
        expect(image(host).hidden).toBe(false)
        expect(fallback(host).hidden).toBe(true)
        expect(avatar.element.dataset.imageState).toBe("loaded")

        avatar.update({src: "/next-avatar.png"})
        expect(image(host).hidden).toBe(true)
        expect(fallback(host).hidden).toBe(false)
        image(host).dispatchEvent(new Event("error"))
        expect(image(host).hidden).toBe(true)
        expect(fallback(host).hidden).toBe(false)
        expect(avatar.element.dataset.imageState).toBe("error")

        avatar.update({src: undefined})
        expect(image(host).hasAttribute("src")).toBe(false)
        expect(avatar.element.dataset.imageState).toBe("none")
    })

    test("ignores stale image events after updates and initialization changes", () => {
        const host = makeHost()
        const addListener = jest.spyOn(
            HTMLImageElement.prototype,
            "addEventListener"
        )
        const oldAvatar = makeAvatar(host, {src: "/old.png"})
        const staleLoad = addListener.mock.calls.find(
            (call: unknown[]) => call[0] === "load"
        )?.[1] as EventListener
        const oldImage = image(host)
        const removeListener = jest.spyOn(oldImage, "removeEventListener")
        oldAvatar.update({src: "/new.png"})
        expect(removeListener).toHaveBeenCalledWith("load", staleLoad)
        staleLoad(new Event("load"))
        expect(oldAvatar.element.dataset.imageState).toBe("loading")

        const newAvatar = makeAvatar(host, {src: "/replacement.png"})
        staleLoad(new Event("load"))
        oldImage.dispatchEvent(new Event("load"))
        oldImage.dispatchEvent(new Event("error"))
        expect(newAvatar.element.dataset.imageState).toBe("loading")
        expect(host.querySelectorAll(".fw-avatar-label")).toHaveLength(1)
        expect(oldAvatar.element.isConnected).toBe(false)
    })

    test("returns defensive value snapshots", () => {
        const host = makeHost()
        const avatar = makeAvatar(host, {name: "Ada", size: 48})
        const snapshot = avatar.getValue()
        snapshot.name = "Changed"
        snapshot.size = 64
        expect(avatar.getValue().name).toBe("Ada")
        expect(avatar.getValue().size).toBe(48)
        avatar.update({secondaryText: "Editor"})
        expect(avatar.getValue()).toEqual({
            name: "Ada",
            secondaryText: "Editor",
            src: undefined,
            initials: undefined,
            accessibleName: undefined,
            size: 48
        } satisfies AvatarLabelValue)
    })

    test("reinitializing a host removes the old owner and requests CSS", () => {
        const host = makeHost()
        const oldAvatar = makeAvatar(host, {name: "Old"})
        const newAvatar = makeAvatar(host, {name: "New"})
        expect(oldAvatar.element.isConnected).toBe(false)
        expect(host.querySelectorAll(".fw-avatar-label")).toHaveLength(1)
        expect(
            document.head.querySelectorAll('link[href*="avatar_label.css"]')
                .length
        ).toBeGreaterThan(0)
        oldAvatar.destroy()
        expect(host.querySelectorAll(".fw-avatar-label")).toHaveLength(1)
        expect(newAvatar.element.isConnected).toBe(true)
    })

    test("destroy removes image listeners/resources and is idempotent", () => {
        const host = makeHost()
        const avatar = makeAvatar(host, {src: "/avatar.png"})
        const oldImage = image(host)
        avatar.destroy()
        expect(host.children).toHaveLength(0)
        expect(oldImage.hasAttribute("src")).toBe(false)
        oldImage.dispatchEvent(new Event("load"))
        oldImage.dispatchEvent(new Event("error"))
        expect(avatar.element.dataset.imageState).toBe("loading")
        avatar.destroy()
        avatar.setValue({name: "Late"})
        avatar.update({src: "/late.png"})
        expect(host.children).toHaveLength(0)
    })
})
