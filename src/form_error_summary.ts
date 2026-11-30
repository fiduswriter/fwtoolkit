import {escapeText} from "./basic.js"
import {getFocusableElements} from "./focus.js"
import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"
import {InlineStatus, InlineStatusLive} from "./inline_status.js"

export interface FormErrorItem {
    fieldId: string
    message: string
}

export interface FormErrorSummaryOptions {
    title?: string
    live?: InlineStatusLive
    errors?: FormErrorItem[]
    focusFirstInvalid?: boolean
}

interface FieldState {
    invalid: string | null
    describedBy: string | null
}

let nextSummaryId = 0

/** An error announcement whose items link to and describe invalid fields. */
export class FormErrorSummary {
    readonly element: HTMLElement
    readonly status: InlineStatus

    private readonly listElement: HTMLElement
    private readonly title: string
    private readonly focusFirstInvalid: boolean
    private readonly fields = new Map<HTMLElement, FieldState>()
    private destroyed = false

    constructor(options: FormErrorSummaryOptions = {}) {
        ensureCSS(staticUrl("css/fwtoolkit/form_error_summary.css"))
        this.title =
            options.title ?? gettext("Please correct the following errors:")
        this.focusFirstInvalid = options.focusFirstInvalid ?? false
        const id = `fw-form-error-summary-${++nextSummaryId}`
        this.element = document.createElement("div")
        this.element.id = id
        this.element.className = "fw-form-error-summary"
        this.element.hidden = true
        this.status = new InlineStatus({
            message: this.title,
            variant: "error",
            live: options.live ?? "polite"
        })
        this.status.element.id = `${id}-status`
        this.listElement = document.createElement("ul")
        this.listElement.className = "fw-form-error-list"
        this.listElement.setAttribute(
            "aria-describedby",
            this.status.element.id
        )
        this.element.append(this.status.element, this.listElement)
        if (options.errors?.length) {
            this.setErrors(options.errors)
        }
    }

    setErrors(
        items: FormErrorItem[],
        focusFirstInvalid = this.focusFirstInvalid
    ): void {
        if (this.destroyed) {
            return
        }
        this.restoreFields()
        this.listElement.replaceChildren()
        if (!items.length) {
            this.element.hidden = true
            return
        }

        this.element.hidden = false
        this.status.setVariant("error")
        this.status.setMessage(this.title)
        const controls = getFocusableElements(document.body)
        let focused = false
        items.forEach((item, index) => {
            if (
                !item ||
                typeof item.fieldId !== "string" ||
                typeof item.message !== "string"
            ) {
                return
            }
            const itemId = `${this.element.id}-item-${index + 1}`
            const li = document.createElement("li")
            li.id = itemId
            const fieldId = item.fieldId
            const field =
                fieldId && !/\s/.test(fieldId)
                    ? document.getElementById(fieldId)
                    : null
            if (field instanceof HTMLElement) {
                this.describeField(field, itemId)
                const link = document.createElement("a")
                link.setAttribute("href", `#${escapeText(fieldId)}`)
                link.textContent = item.message
                link.addEventListener("click", event => {
                    const target = document.getElementById(fieldId)
                    if (!(target instanceof HTMLElement)) {
                        return
                    }
                    event.preventDefault()
                    const focusable = getFocusableElements(document.body)
                    const control = focusable.includes(target)
                        ? target
                        : focusable.find(item => target.contains(item))
                    if (control) {
                        control.focus()
                        control.scrollIntoView?.({block: "nearest"})
                    }
                })
                li.appendChild(link)
            } else {
                li.textContent = item.message
            }
            this.listElement.appendChild(li)
            if (!focused && focusFirstInvalid && field) {
                const control = controls.includes(field)
                    ? field
                    : controls.find(item => field.contains(item))
                if (control) {
                    control.focus()
                    control.scrollIntoView?.({block: "nearest"})
                    focused = true
                }
            }
        })
        if (!this.listElement.children.length) {
            this.element.hidden = true
        }
    }

    setMessage(message: string): void {
        if (this.destroyed) {
            return
        }
        this.restoreFields()
        this.listElement.replaceChildren()
        this.status.setVariant("error")
        this.status.setMessage(message)
        this.element.hidden = message.length === 0
    }

    clear(): void {
        this.setMessage("")
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.restoreFields()
        this.status.destroy()
        this.element.remove()
    }

    private describeField(field: HTMLElement, itemId: string): void {
        if (!this.fields.has(field)) {
            this.fields.set(field, {
                invalid: field.getAttribute("aria-invalid"),
                describedBy: field.getAttribute("aria-describedby")
            })
        }
        field.setAttribute("aria-invalid", "true")
        const state = this.fields.get(field)!
        const ids = [...(state.describedBy?.split(/\s+/) ?? []), itemId]
        field.setAttribute("aria-describedby", ids.join(" "))
    }

    private restoreFields(): void {
        this.fields.forEach((state, field) => {
            if (state.invalid === null) {
                field.removeAttribute("aria-invalid")
            } else {
                field.setAttribute("aria-invalid", state.invalid)
            }
            if (state.describedBy === null) {
                field.removeAttribute("aria-describedby")
            } else {
                field.setAttribute("aria-describedby", state.describedBy)
            }
        })
        this.fields.clear()
    }
}
