import {escapeText} from "./basic.js"
import {Dialog, DialogButtonSpec} from "./dialog.js"
import {FormErrorItem, FormErrorSummary} from "./form_error_summary.js"
import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"

export interface ActionFieldAdapter<T> {
    /** A detached element that is moved into the dialog for each session. */
    element: HTMLElement
    read: () => T
    setDisabled?: (disabled: boolean) => void
    cleanup?: () => void
}

export type ActionDialogRenderer = (body: HTMLElement) => void | (() => void)
export type ActionDialogReader<T> = (body: HTMLElement) => T
export type ActionDialogDisabler = (
    body: HTMLElement,
    disabled: boolean
) => void

export type ActionSubmitResult<T> =
    | {ok: true; value: T}
    | {ok: false; message?: string; errors?: FormErrorItem[]}

export type ActionDialogResult<T> =
    {status: "submitted"; value: T} | {status: "cancelled"} | {status: "closed"}

interface ActionDialogBaseOptions<T> {
    title?: string
    description?: string
    submitText?: string
    cancelText?: string
    busyText?: string
    errorMessage?: string
    width?: number
    onSubmit: (
        values: T
    ) => ActionSubmitResult<T> | Promise<ActionSubmitResult<T>>
}

export type ActionDialogOptions<T> = ActionDialogBaseOptions<T> &
    (
        | {
              fields: ActionFieldAdapter<T>
              render?: never
              read?: never
              setDisabled?: never
          }
        | {
              fields?: never
              render: ActionDialogRenderer
              read: ActionDialogReader<T>
              setDisabled?: ActionDialogDisabler
          }
    )

interface ActionSession<T> {
    promise: Promise<ActionDialogResult<T>>
    resolve: (result: ActionDialogResult<T>) => void
    dialog: Dialog
    controller: AbortController
    summary: FormErrorSummary
    fieldsElement: HTMLElement
    submitButton: HTMLButtonElement
    cleanup: (() => void) | null
    disabledStates: Map<
        HTMLElement,
        {disabled: boolean | null; ariaDisabled: string | null}
    >
    busy: boolean
}

let nextActionId = 0

/** Generic asynchronous form shell. The host owns fields and the submit operation. */
export class ActionDialog<T> {
    private readonly options: ActionDialogOptions<T>
    private session: ActionSession<T> | null = null

    constructor(options: ActionDialogOptions<T>) {
        ensureCSS(staticUrl("css/fwtoolkit/dialog_presets.css"))
        this.options = options
    }

    get dialog(): Dialog | null {
        return this.session?.dialog ?? null
    }

    init(): Promise<ActionDialogResult<T>> {
        if (this.session) {
            return this.session.promise
        }
        const id = `fw-action-${++nextActionId}`
        const fieldsId = `${id}-fields`
        const description = this.options.description
            ? `<p class="fw-dialog-preset-description">${escapeText(this.options.description)}</p>`
            : ""
        let resolve!: (result: ActionDialogResult<T>) => void
        const promise = new Promise<ActionDialogResult<T>>(resolvePromise => {
            resolve = resolvePromise
        })
        const controller = new AbortController()
        const session = {} as ActionSession<T>
        const dialog = new Dialog({
            id,
            title: escapeText(this.options.title ?? gettext("Edit")),
            body: `<div class="fw-dialog-preset fw-action-dialog">
                ${description}
                <div id="${fieldsId}" class="fw-action-dialog-fields"></div>
                <div class="fw-action-dialog-errors"></div>
            </div>`,
            classes: "fw-dialog-preset-content fw-action-dialog-content",
            width: this.options.width ?? 520,
            buttons: this.buttons(session),
            onClose: () => this.finish(session, {status: "closed"})
        })
        session.promise = promise
        session.resolve = resolve
        session.dialog = dialog
        session.controller = controller
        session.cleanup = null
        session.disabledStates = new Map()
        session.busy = false
        this.session = session
        dialog.open()

        const root =
            dialog.dialogEl.querySelector<HTMLElement>(".fw-action-dialog")!
        const fieldsElement = root.querySelector<HTMLElement>(`#${fieldsId}`)!
        const summary = new FormErrorSummary({live: "polite"})
        root.querySelector<HTMLElement>(
            ".fw-action-dialog-errors"
        )!.appendChild(summary.element)
        const submitButton =
            dialog.dialogEl.querySelectorAll<HTMLButtonElement>(
                ".fw-dialog-buttonset button"
            )[1]
        Object.assign(session, {summary, fieldsElement, submitButton})
        this.renderFields(session)
        this.bind(session)

        const initialField = fieldsElement.querySelector<HTMLElement>(
            "input:not([type='hidden']), select, textarea, [contenteditable='true']"
        )
        if (initialField && !initialField.matches(":disabled")) {
            initialField.focus()
        }
        return promise
    }

    cancel(): void {
        if (this.session) {
            this.finish(this.session, {status: "cancelled"})
        }
    }

    close(): void {
        this.session?.dialog.close()
    }

    destroy(): void {
        this.cancel()
    }

    private buttons(session: ActionSession<T>): DialogButtonSpec[] {
        return [
            {
                type: "cancel",
                text: escapeText(this.options.cancelText ?? gettext("Cancel")),
                click: () => this.finish(session, {status: "cancelled"})
            },
            {
                type: "ok",
                text: escapeText(this.options.submitText ?? gettext("Save")),
                click: () => void this.submit(session)
            }
        ]
    }

    private renderFields(session: ActionSession<T>): void {
        if (this.options.fields) {
            session.fieldsElement.appendChild(this.options.fields.element)
            session.cleanup = this.options.fields.cleanup ?? null
            return
        }
        const cleanup = this.options.render(session.fieldsElement)
        if (typeof cleanup === "function") {
            session.cleanup = cleanup
        }
    }

    private bind(session: ActionSession<T>): void {
        const {signal} = session.controller
        session.fieldsElement.addEventListener(
            "submit",
            event => {
                event.preventDefault()
                void this.submit(session)
            },
            {signal}
        )
        session.fieldsElement.addEventListener(
            "input",
            () => session.summary.clear(),
            {signal}
        )
        session.dialog.dialogEl.addEventListener(
            "keydown",
            event => {
                if (
                    event.key === "Enter" &&
                    !event.isComposing &&
                    event.target instanceof HTMLInputElement &&
                    ![
                        "button",
                        "checkbox",
                        "file",
                        "radio",
                        "range",
                        "reset",
                        "submit"
                    ].includes(event.target.type)
                ) {
                    event.preventDefault()
                    void this.submit(session)
                }
            },
            {signal}
        )
    }

    private read(session: ActionSession<T>): T {
        return this.options.fields
            ? this.options.fields.read()
            : this.options.read(session.fieldsElement)
    }

    private async submit(session: ActionSession<T>): Promise<void> {
        if (this.session !== session || session.busy) {
            return
        }
        let values: T
        try {
            values = this.read(session)
        } catch {
            this.showMessage(
                session,
                this.options.errorMessage ??
                    gettext("The form could not be read. Please try again.")
            )
            return
        }
        session.busy = true
        session.summary.clear()
        this.setBusy(session, true)
        let result: ActionSubmitResult<T>
        try {
            result = await this.options.onSubmit(values)
        } catch (error) {
            if (this.session !== session) {
                return
            }
            this.setBusy(session, false)
            this.showMessage(
                session,
                error instanceof Error && error.message
                    ? error.message
                    : (this.options.errorMessage ??
                          gettext(
                              "The changes could not be saved. Please try again."
                          ))
            )
            return
        }
        if (this.session !== session) {
            return
        }
        if (result.ok) {
            this.finish(session, {status: "submitted", value: result.value})
            return
        }
        this.setBusy(session, false)
        if (result.errors?.length) {
            session.summary.setErrors(result.errors, true)
        } else {
            this.showMessage(
                session,
                result.message ??
                    this.options.errorMessage ??
                    gettext("The changes could not be saved. Please try again.")
            )
        }
    }

    private showMessage(session: ActionSession<T>, message: string): void {
        session.summary.setMessage(message)
    }

    private setBusy(session: ActionSession<T>, busy: boolean): void {
        session.busy = busy
        session.fieldsElement.setAttribute("aria-busy", String(busy))
        session.submitButton.disabled = busy
        session.submitButton.textContent = busy
            ? (this.options.busyText ?? gettext("Saving…"))
            : (this.options.submitText ?? gettext("Save"))
        if (this.options.fields?.setDisabled || this.options.setDisabled) {
            if (this.options.fields?.setDisabled) {
                this.options.fields.setDisabled(busy)
            } else {
                this.options.setDisabled!(session.fieldsElement, busy)
            }
            return
        }
        const controls = Array.from(
            session.fieldsElement.querySelectorAll<HTMLElement>(
                "input, select, textarea, button, fieldset"
            )
        )
        controls.forEach(control => {
            if (!session.disabledStates.has(control)) {
                session.disabledStates.set(control, {
                    disabled:
                        "disabled" in control
                            ? (control as HTMLInputElement).disabled
                            : null,
                    ariaDisabled: control.getAttribute("aria-disabled")
                })
            }
            if ("disabled" in control) {
                ;(control as HTMLInputElement).disabled = busy
            } else {
                control.setAttribute("aria-disabled", String(busy))
            }
        })
        if (!busy) {
            session.disabledStates.forEach((state, control) => {
                if (state.disabled !== null && "disabled" in control) {
                    ;(control as HTMLInputElement).disabled = state.disabled
                }
                if (state.ariaDisabled === null) {
                    control.removeAttribute("aria-disabled")
                } else {
                    control.setAttribute("aria-disabled", state.ariaDisabled)
                }
            })
            session.disabledStates.clear()
        }
    }

    private finish(
        session: ActionSession<T>,
        result: ActionDialogResult<T>
    ): void {
        if (this.session !== session) {
            return
        }
        this.session = null
        session.controller.abort()
        this.setBusy(session, false)
        session.cleanup?.()
        session.cleanup = null
        session.summary.destroy()
        session.fieldsElement.replaceChildren()
        session.resolve(result)
        session.dialog.close()
    }
}
