import {escapeText} from "./basic.js"
import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"

export type AvatarLabelSize = "small" | "medium" | "large" | number

export interface AvatarLabelValue {
    name: string
    secondaryText?: string
    /** HTTP(S), same-origin relative, blob, or base64 raster data URLs only. */
    src?: string
    /** Explicit fallback; otherwise initials are derived from `name`. */
    initials?: string
    accessibleName?: string
    size?: AvatarLabelSize
}

export interface AvatarLabelOptions extends AvatarLabelValue {
    dom: HTMLElement
}

interface LifecycleInstance {
    destroy: () => void
}

interface ResolvedSize {
    token: "small" | "medium" | "large" | "custom"
    pixels: number
}

const instances = new WeakMap<HTMLElement, LifecycleInstance>()
const SIZE_PIXELS: Record<"small" | "medium" | "large", number> = {
    small: 32,
    medium: 48,
    large: 64
}

function assertHost(dom: HTMLElement): void {
    if (!(dom instanceof HTMLElement)) {
        throw new TypeError("AvatarLabel requires a DOM host element.")
    }
}

function text(value: unknown): string {
    return typeof value === "string" ? value : ""
}

function optionalText(value: unknown): string | undefined {
    return typeof value === "string" ? value : undefined
}

function normalizeSize(size: AvatarLabelSize | undefined): ResolvedSize {
    if (size === "small" || size === "medium" || size === "large") {
        return {token: size, pixels: SIZE_PIXELS[size]}
    }
    if (typeof size === "number" && Number.isFinite(size)) {
        return {
            token: "custom",
            pixels: Math.round(Math.min(128, Math.max(24, size)))
        }
    }
    return {token: "medium", pixels: SIZE_PIXELS.medium}
}

function normalizeValue(value: AvatarLabelValue): AvatarLabelValue {
    return {
        name: text(value.name),
        secondaryText: optionalText(value.secondaryText),
        src: optionalText(value.src),
        initials: optionalText(value.initials),
        accessibleName: optionalText(value.accessibleName),
        size: value.size
    }
}

/** Return a safe image URL without interpreting provider-specific paths. */
function safeImageSource(source: string | undefined): string | null {
    if (typeof source !== "string") {
        return null
    }
    const trimmed = source.trim()
    if (
        !trimmed ||
        Array.from(trimmed).some(character => {
            const code = character.charCodeAt(0)
            return code <= 0x1f || code === 0x7f
        })
    ) {
        return null
    }
    if (
        /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|x-icon);base64,[a-z0-9+/=\s]+$/i.test(
            trimmed
        )
    ) {
        return trimmed
    }
    try {
        const url = new URL(trimmed, document.baseURI)
        if (["http:", "https:", "blob:"].includes(url.protocol)) {
            return trimmed
        }
    } catch {
        // Invalid and executable schemes both fall back to initials/text.
    }
    return null
}

function derivedInitials(name: string): string {
    const words = name.trim().split(/\s+/u).filter(Boolean)
    if (!words.length) {
        return "?"
    }
    const first = Array.from(words[0])[0] || "?"
    if (words.length === 1) {
        return first.toUpperCase()
    }
    const last = Array.from(words[words.length - 1])[0] || ""
    return `${first}${last}`.toUpperCase()
}

/** Avatar/name presentation with no user-store or provider dependencies. */
export class AvatarLabel {
    readonly dom: HTMLElement
    readonly element: HTMLElement

    private readonly imageElement: HTMLImageElement
    private readonly mediaElement: HTMLElement
    private readonly fallbackElement: HTMLElement
    private readonly nameElement: HTMLElement
    private readonly secondaryElement: HTMLElement
    private value: AvatarLabelValue
    private renderVersion = 0
    private imageListeners: Array<{
        type: "load" | "error"
        handler: EventListener
    }> = []
    private destroyed = false

    constructor(options: AvatarLabelOptions) {
        assertHost(options.dom)
        const value = normalizeValue(options)
        instances.get(options.dom)?.destroy()
        this.value = value
        this.dom = options.dom
        ensureCSS(staticUrl("css/fwtoolkit/avatar_label.css"))
        this.element = document.createElement("div")
        this.element.className = "fw-avatar-label"
        this.element.setAttribute("role", "img")
        this.element.innerHTML = `<div class="fw-avatar-label-media"><img class="fw-avatar fw-avatar-label-image" alt="" draggable="false" hidden><span class="fw-avatar-label-fallback" aria-hidden="true" hidden></span></div><div class="fw-avatar-label-text"><span class="fw-avatar-label-name"></span><span class="fw-avatar-label-secondary"></span></div>`
        this.dom.replaceChildren(this.element)
        this.mediaElement = this.element.querySelector(
            ".fw-avatar-label-media"
        ) as HTMLElement
        this.imageElement = this.element.querySelector(
            ".fw-avatar-label-image"
        ) as HTMLImageElement
        this.fallbackElement = this.element.querySelector(
            ".fw-avatar-label-fallback"
        ) as HTMLElement
        this.nameElement = this.element.querySelector(
            ".fw-avatar-label-name"
        ) as HTMLElement
        this.secondaryElement = this.element.querySelector(
            ".fw-avatar-label-secondary"
        ) as HTMLElement
        this.render()
        instances.set(this.dom, this)
    }

    getValue(): AvatarLabelValue {
        return {...this.value}
    }

    setValue(value: AvatarLabelValue): void {
        if (this.destroyed) {
            return
        }
        this.value = normalizeValue(value)
        this.render()
    }

    update(options: Partial<AvatarLabelValue>): void {
        if (this.destroyed) {
            return
        }
        this.setValue({...this.value, ...options})
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.renderVersion++
        this.clearImageListeners()
        this.imageElement.removeAttribute("src")
        this.element.remove()
        if (instances.get(this.dom) === this) {
            instances.delete(this.dom)
        }
    }

    private render(): void {
        const version = ++this.renderVersion
        const size = normalizeSize(this.value.size)
        this.element.dataset.size = size.token
        this.mediaElement.style.setProperty(
            "--fw-avatar-label-size",
            `${size.pixels}px`
        )
        this.mediaElement.style.setProperty(
            "--fw-avatar-label-font-size",
            `${Math.max(11, Math.round(size.pixels * 0.36))}px`
        )
        this.nameElement.innerHTML = escapeText(this.value.name)
        this.nameElement.hidden = this.value.name.length === 0
        this.secondaryElement.innerHTML = escapeText(
            this.value.secondaryText || ""
        )
        this.secondaryElement.hidden = !this.value.secondaryText
        this.fallbackElement.innerHTML = escapeText(
            this.value.initials ?? derivedInitials(this.value.name)
        )
        const accessibleName =
            this.value.accessibleName?.trim() ||
            [this.value.name, this.value.secondaryText]
                .filter(Boolean)
                .join(", ") ||
            gettext("Avatar")
        this.element.setAttribute("aria-label", accessibleName)

        const source = safeImageSource(this.value.src)
        this.clearImageListeners()
        this.imageElement.removeAttribute("src")
        this.imageElement.hidden = true
        this.fallbackElement.hidden = false
        if (source) {
            this.element.dataset.imageState = "loading"
            const onLoad: EventListener = () => {
                if (
                    this.destroyed ||
                    version !== this.renderVersion ||
                    this.imageElement.getAttribute("src") !== source
                ) {
                    return
                }
                this.imageElement.hidden = false
                this.fallbackElement.hidden = true
                this.element.dataset.imageState = "loaded"
            }
            const onError: EventListener = () => {
                if (
                    this.destroyed ||
                    version !== this.renderVersion ||
                    this.imageElement.getAttribute("src") !== source
                ) {
                    return
                }
                this.imageElement.hidden = true
                this.fallbackElement.hidden = false
                this.element.dataset.imageState = "error"
            }
            this.imageListeners = [
                {type: "load", handler: onLoad},
                {type: "error", handler: onError}
            ]
            this.imageElement.addEventListener("load", onLoad)
            this.imageElement.addEventListener("error", onError)
            this.imageElement.setAttribute("src", source)
        } else {
            this.element.dataset.imageState = "none"
        }
    }

    private clearImageListeners(): void {
        this.imageListeners.forEach(({type, handler}) =>
            this.imageElement.removeEventListener(type, handler)
        )
        this.imageListeners = []
    }
}
