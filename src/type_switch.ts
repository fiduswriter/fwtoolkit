import {ensureCSS} from "./network.js"
import {escapeText} from "./basic.js"
import {staticUrl} from "./settings.js"

export interface TypeSwitchOptions {
    dom: HTMLElement
    label1: string
    label2: string
    /**
     * "text" (default): legacy two-label sliding pill with fields beside it.
     * "icon": compact icon-thumb toggle above the fields (Design 5). Shows a
     * circular dark thumb with `icon1`/`icon2` sliding on a white track and a
     * tooltip naming the current mode.
     */
    variant?: "text" | "icon"
    /** FontAwesome classes for the thumb icon in mode 1 / mode 2 (icon variant). */
    icon1?: string
    icon2?: string
    /** Tooltip text in mode 1 / mode 2. Defaults to `label1` / `label2`. */
    tooltip1?: string
    tooltip2?: string
    render1?: () => string | HTMLElement
    render2?: () => string | HTMLElement
    initialMode?: 1 | 2
    disabled?: boolean
    beforeChange?: (mode: 1 | 2) => void
    onChange?: (mode: 1 | 2) => void
}

let iconSwitchId = 0

/**
 * A two-state toggle that switches between two rendered views.
 *
 * With `variant: "icon"` the toggle renders as a Design 5 icon-thumb switch
 * placed above its content on its own row, with a portal tooltip so it is
 * never clipped by a scrolling dialog body.
 */
export class TypeSwitch {
    dom: HTMLElement
    options: TypeSwitchOptions
    private currentMode: 1 | 2
    private switcher: HTMLElement
    private inner: HTMLElement
    private thumbIcon: HTMLElement | null = null
    private tooltipEl: HTMLElement | null = null
    private readonly tooltipId = `fw-type-switch-tip-${++iconSwitchId}`
    private readonly abort = new AbortController()

    constructor(options: TypeSwitchOptions) {
        this.options = options
        this.dom = options.dom
        this.currentMode = options.initialMode || 1
        ensureCSS(staticUrl("css/fwtoolkit/type_switch.css"))
        this.renderWrapper()
        this.switcher = this.dom.querySelector(".fw-type-switch") as HTMLElement
        this.inner = this.dom.querySelector(
            ".fw-type-switch-input-inner"
        ) as HTMLElement

        if (this.options.variant === "icon") {
            this.thumbIcon = this.switcher.querySelector(
                ".fw-icon-switch-thumb i"
            ) as HTMLElement
            const showTip = (): void => this.showTooltip()
            const hideTip = (): void => this.hideTooltip()
            this.switcher.addEventListener("mouseenter", showTip, {
                signal: this.abort.signal
            })
            this.switcher.addEventListener("mouseleave", hideTip, {
                signal: this.abort.signal
            })
            this.switcher.addEventListener("focus", showTip, {
                signal: this.abort.signal
            })
            this.switcher.addEventListener("blur", hideTip, {
                signal: this.abort.signal
            })
            // Keep tooltip anchored to the switch when page/dialog scrolls
            // (reposition rather than hide so focus-triggered scrolls don't
            // immediately dismiss a keyboard-focus tooltip).
            window.addEventListener(
                "scroll",
                () => {
                    if (this.tooltipEl) {
                        this.positionTooltip(this.tooltipEl)
                    }
                },
                {
                    capture: true,
                    signal: this.abort.signal
                }
            )
        }

        this.updateView(false)

        const activate = (): void => {
            if (this.options.disabled) {
                return
            }
            this.hideTooltip()
            this.switchMode()
        }
        this.switcher.addEventListener("click", activate, {
            signal: this.abort.signal
        })
        this.switcher.addEventListener(
            "keydown",
            event => {
                if (event.key !== "Enter" && event.key !== " ") {
                    return
                }
                event.preventDefault()
                activate()
            },
            {signal: this.abort.signal}
        )
    }

    get mode(): 1 | 2 {
        return this.currentMode
    }

    set mode(mode: 1 | 2) {
        if (mode !== this.currentMode) {
            if (this.options.beforeChange) {
                this.options.beforeChange(mode)
            }
            this.currentMode = mode
            this.updateView(true)
        }
    }

    switchMode(): void {
        if (this.options.disabled) {
            return
        }
        this.mode = this.currentMode === 1 ? 2 : 1
    }

    /**
     * The container element that holds the current mode's rendered content.
     * Host code can use this to query or further initialise sub-widgets after
     * a switch.
     */
    get innerElement(): HTMLElement {
        return this.inner
    }

    /** Remove document-level tooltip and listeners. */
    destroy(): void {
        this.hideTooltip()
        this.abort.abort()
    }

    private currentTooltipText(): string {
        return this.currentMode === 1
            ? (this.options.tooltip1 ?? this.options.label1)
            : (this.options.tooltip2 ?? this.options.label2)
    }

    private currentIcon(): string {
        return this.currentMode === 1
            ? (this.options.icon1 ?? "fa-solid fa-circle")
            : (this.options.icon2 ?? "fa-solid fa-circle")
    }

    private renderWrapper(): void {
        const iconVariant = this.options.variant === "icon"
        const disabledClass = this.options.disabled ? " fw-disabled" : ""
        const buttonClasses = iconVariant
            ? `fw-type-switch fw-type-switch--icon fw-value${this.currentMode}${disabledClass}`
            : `fw-type-switch fw-value${this.currentMode}${disabledClass}`
        const buttonInner = iconVariant
            ? `<span class="fw-icon-switch-thumb" aria-hidden="true"><i class="fa-solid"></i></span>`
            : `<span class="fw-type-switch-inner">
                   <span class="fw-type-switch-label">${escapeText(
                       this.options.label1
                   )}</span>
                   <span class="fw-type-switch-label">${escapeText(
                       this.options.label2
                   )}</span>
               </span>`
        this.dom.innerHTML = `<div class="fw-type-switch-input-wrapper${
            iconVariant ? " fw-type-switch-icon-wrapper" : ""
        }">
            <button type="button" role="switch" aria-checked="${
                this.currentMode === 2 ? "true" : "false"
            }" class="${buttonClasses}"${
                iconVariant
                    ? ` aria-label="${escapeText(
                          this.options.label1
                      )} / ${escapeText(
                          this.options.label2
                      )}" aria-describedby="${this.tooltipId}"`
                    : ""
            }${this.options.disabled ? ' aria-disabled="true"' : ""}>
                ${buttonInner}
            </button>
            <div class="fw-type-switch-input-inner"></div>
        </div>`
    }

    private updateView(notify: boolean): void {
        this.switcher.classList.remove("fw-value1", "fw-value2")
        this.switcher.classList.add(`fw-value${this.currentMode}`)

        this.switcher.setAttribute(
            "aria-checked",
            String(this.currentMode === 2)
        )
        if (this.options.variant === "icon") {
            if (this.thumbIcon) {
                this.thumbIcon.className = `${this.currentIcon()} fw-icon-switch-icon`
            }
            // Keep open tooltip text in sync if visible (e.g. keyboard focus).
            if (this.tooltipEl) {
                this.tooltipEl.textContent = this.currentTooltipText()
                this.positionTooltip(this.tooltipEl)
            }
        }

        const render =
            this.currentMode === 1 ? this.options.render1 : this.options.render2
        if (render) {
            this.setContent(render())
        }

        if (notify && this.options.onChange) {
            this.options.onChange(this.currentMode)
        }
    }

    private showTooltip(): void {
        if (this.options.variant !== "icon") {
            return
        }
        if (!this.tooltipEl) {
            const el = document.createElement("div")
            el.className = "fw-type-switch-tooltip"
            el.id = this.tooltipId
            el.setAttribute("role", "tooltip")
            el.textContent = this.currentTooltipText()
            document.body.appendChild(el)
            this.tooltipEl = el
        } else if (!this.tooltipEl.isConnected) {
            document.body.appendChild(this.tooltipEl)
        }
        this.positionTooltip(this.tooltipEl)
        this.tooltipEl.classList.add("fw-visible")
    }

    private positionTooltip(el: HTMLElement): void {
        const rect = this.switcher.getBoundingClientRect()
        const thumbWidth = 40
        const thumbOffset = this.currentMode === 1 ? 0 : 40
        const thumbCenterX = rect.left + thumbOffset + thumbWidth / 2
        const halfWidth = (el.offsetWidth || 0) / 2
        const margin = 8
        const maxLeft = Math.max(
            margin,
            window.innerWidth - (el.offsetWidth || 0) - margin
        )
        const left = Math.max(
            margin,
            Math.min(maxLeft, thumbCenterX - halfWidth)
        )
        // Thumb extends 10px below the 20px track bottom; place bubble 6px
        // below the thumb bottom (space for its arrow).
        const top = rect.bottom + 16
        el.style.left = `${left}px`
        el.style.top = `${top}px`
    }

    private hideTooltip(): void {
        if (this.tooltipEl) {
            this.tooltipEl.remove()
            this.tooltipEl = null
        }
    }

    private setContent(content: string | HTMLElement): void {
        if (typeof content === "string") {
            this.inner.innerHTML = content
        } else {
            this.inner.innerHTML = ""
            this.inner.appendChild(content)
        }
    }
}
