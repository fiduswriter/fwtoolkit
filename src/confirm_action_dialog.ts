import {escapeText} from "./basic.js"
import {Dialog} from "./dialog.js"
import {ensureCSS} from "./network.js"
import {gettext, interpolate, staticUrl} from "./settings.js"

export interface ConfirmActionDialogOptions {
    title?: string
    message?: string
    detail?: string
    itemCount?: number
    itemName?: string
    itemNamePlural?: string
    confirmText?: string
    cancelText?: string
    destructive?: boolean
    irreversible?: boolean
    irreversibleWarning?: string
}

export interface ConfirmActionDialogResult {
    confirmed: boolean
    reason: "submit" | "cancel" | "close"
}

interface ConfirmSession {
    promise: Promise<ConfirmActionDialogResult>
    resolve: (result: ConfirmActionDialogResult) => void
    dialog: Dialog
}

let nextConfirmId = 0

/** A confirmation preset; Dialog continues to own all close and focus behavior. */
export class ConfirmActionDialog {
    private readonly options: ConfirmActionDialogOptions
    private session: ConfirmSession | null = null

    constructor(options: ConfirmActionDialogOptions = {}) {
        ensureCSS(staticUrl("css/fwtoolkit/dialog_presets.css"))
        this.options = {...options}
    }

    get dialog(): Dialog | null {
        return this.session?.dialog ?? null
    }

    init(): Promise<ConfirmActionDialogResult> {
        if (this.session) {
            return this.session.promise
        }
        const {options} = this
        const destructive = options.destructive ?? false
        const irreversible = options.irreversible ?? false
        const count = options.itemCount
        const itemName = options.itemName ?? gettext("item")
        const itemNamePlural = options.itemNamePlural ?? gettext("items")
        const countText =
            count === undefined
                ? ""
                : count === 1
                  ? interpolate(gettext("%s %s selected"), [count, itemName])
                  : interpolate(gettext("%s %s selected"), [
                        count,
                        itemNamePlural
                    ])
        const message =
            options.message ??
            (destructive
                ? count === 1
                    ? gettext(
                          "Are you sure you want to permanently delete the selected item?"
                      )
                    : gettext(
                          "Are you sure you want to permanently delete the selected items?"
                      )
                : gettext("Are you sure you want to continue?"))
        const warning =
            options.irreversibleWarning ??
            (destructive || irreversible
                ? gettext("This action cannot be undone.")
                : "")
        const id = `fw-confirm-${++nextConfirmId}`
        const body = `<div class="fw-dialog-preset fw-confirm-dialog${destructive ? " fw-confirm-destructive" : ""}">
            <p class="fw-dialog-preset-message">${escapeText(message)}</p>
            ${count === undefined ? "" : `<p class="fw-dialog-preset-count">${escapeText(countText)}</p>`}
            ${options.detail ? `<p class="fw-dialog-preset-detail">${escapeText(options.detail)}</p>` : ""}
            ${warning ? `<p class="fw-dialog-preset-warning">${escapeText(warning)}</p>` : ""}
        </div>`
        let resolve!: (result: ConfirmActionDialogResult) => void
        const promise = new Promise<ConfirmActionDialogResult>(
            resolvePromise => {
                resolve = resolvePromise
            }
        )
        const session = {} as ConfirmSession
        const dialog = new Dialog({
            id,
            title: escapeText(
                options.title ??
                    (destructive
                        ? gettext("Confirm deletion")
                        : gettext("Confirm action"))
            ),
            body,
            classes: "fw-dialog-preset-content fw-confirm-dialog-content",
            width: 480,
            buttons: [
                {
                    type: "cancel",
                    text: escapeText(options.cancelText ?? gettext("Cancel")),
                    click: () =>
                        this.finish(session, {
                            confirmed: false,
                            reason: "cancel"
                        })
                },
                {
                    type: "ok",
                    text: escapeText(
                        options.confirmText ??
                            (destructive
                                ? gettext("Delete permanently")
                                : gettext("Continue"))
                    ),
                    classes: destructive
                        ? "fw-orange fw-dialog-button-primary fw-dialog-button-destructive"
                        : undefined,
                    click: () =>
                        this.finish(session, {
                            confirmed: true,
                            reason: "submit"
                        })
                }
            ],
            onClose: () =>
                this.finish(session, {confirmed: false, reason: "close"})
        })
        session.promise = promise
        session.resolve = resolve
        session.dialog = dialog
        this.session = session
        dialog.open()
        return promise
    }

    cancel(): void {
        if (this.session) {
            this.finish(this.session, {confirmed: false, reason: "cancel"})
        }
    }

    close(): void {
        this.session?.dialog.close()
    }

    destroy(): void {
        this.cancel()
    }

    private finish(
        session: ConfirmSession,
        result: ConfirmActionDialogResult
    ): void {
        if (this.session !== session) {
            return
        }
        this.session = null
        session.resolve(result)
        session.dialog.close()
    }
}
