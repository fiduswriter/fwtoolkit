import {escapeText} from "./basic.js"
import {Dialog} from "./dialog.js"
import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"

export interface ActionChoice {
    id: string
    label: string
    description?: string
    disabled?: boolean
}

export type ActionChooserResult =
    {status: "selected"; choice: ActionChoice} | {status: "cancelled"}

export interface ActionChooserDialogOptions {
    title?: string
    description?: string
    choices: readonly ActionChoice[]
    cancelText?: string
    emptyMessage?: string
    width?: number
}

interface ActionChooserSession {
    promise: Promise<ActionChooserResult>
    resolve: (result: ActionChooserResult) => void
    dialog: Dialog
    controller: AbortController
    settled: boolean
}

let nextActionChooserId = 0

/** An accessible action list that resolves to a host-owned choice. */
export class ActionChooserDialog {
    private readonly options: ActionChooserDialogOptions
    private session: ActionChooserSession | null = null

    constructor(options: ActionChooserDialogOptions) {
        this.options = options
        ensureCSS(staticUrl("css/fwtoolkit/action_chooser_dialog.css"))
    }

    get dialog(): Dialog | null {
        return this.session?.dialog ?? null
    }

    init(): Promise<ActionChooserResult> {
        if (this.session) {
            return this.session.promise
        }
        const id = `fw-action-chooser-${++nextActionChooserId}`
        const listId = `${id}-list`
        const description = this.options.description
            ? `<p class="fw-action-chooser-description">${escapeText(this.options.description)}</p>`
            : ""
        let resolve!: (result: ActionChooserResult) => void
        const promise = new Promise<ActionChooserResult>(resolvePromise => {
            resolve = resolvePromise
        })
        const controller = new AbortController()
        const session = {} as ActionChooserSession
        const dialog = new Dialog({
            id,
            title: escapeText(
                this.options.title ?? gettext("Choose an action")
            ),
            body: `<div class="fw-action-chooser">
                ${description}
                <ul id="${listId}" class="fw-action-chooser-list" aria-label="${escapeText(this.options.title ?? gettext("Actions"))}"></ul>
                <p class="fw-action-chooser-empty"${this.options.choices.length ? " hidden" : ""}>${escapeText(this.options.emptyMessage || gettext("No actions available"))}</p>
            </div>`,
            classes: "fw-action-chooser-content",
            width: this.options.width ?? 480,
            buttons: [
                {
                    type: "cancel",
                    text: escapeText(
                        this.options.cancelText ?? gettext("Cancel")
                    ),
                    click: () => this.finish(session, {status: "cancelled"})
                }
            ],
            onClose: () => this.finish(session, {status: "cancelled"})
        })
        Object.assign(session, {
            promise,
            resolve,
            dialog,
            controller,
            settled: false
        })
        this.session = session
        dialog.open()
        const list = dialog.dialogEl.querySelector<HTMLUListElement>(
            `#${listId}`
        )!
        this.renderChoices(session, list)
        list.querySelector<HTMLButtonElement>(
            ".fw-action-chooser-choice:not(:disabled)"
        )?.focus()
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

    private renderChoices(
        session: ActionChooserSession,
        list: HTMLUListElement
    ): void {
        if (!this.options.choices.length) {
            return
        }
        list.parentElement!.querySelector<HTMLElement>(
            ".fw-action-chooser-empty"
        )!.hidden = true
        this.options.choices.forEach(choice => {
            const item = document.createElement("li")
            item.className = "fw-action-chooser-item"
            const button = document.createElement("button")
            button.type = "button"
            button.className = "fw-action-chooser-choice"
            button.disabled = !!choice.disabled
            button.dataset.actionChoice = choice.id
            const label = document.createElement("span")
            label.className = "fw-action-chooser-label"
            label.textContent = choice.label
            button.appendChild(label)
            if (choice.description) {
                const description = document.createElement("span")
                description.className = "fw-action-chooser-detail"
                description.textContent = choice.description
                button.appendChild(description)
            }
            button.addEventListener(
                "click",
                () => {
                    if (!choice.disabled) {
                        this.finish(session, {
                            status: "selected",
                            choice: {...choice}
                        })
                    }
                },
                {signal: session.controller.signal}
            )
            button.addEventListener(
                "keydown",
                event => this.navigate(event, list),
                {signal: session.controller.signal}
            )
            item.appendChild(button)
            list.appendChild(item)
        })
    }

    private navigate(event: KeyboardEvent, list: HTMLUListElement): void {
        const buttons = Array.from(
            list.querySelectorAll<HTMLButtonElement>(
                ".fw-action-chooser-choice:not(:disabled)"
            )
        )
        const current = buttons.indexOf(
            event.currentTarget as HTMLButtonElement
        )
        let next: number
        switch (event.key) {
            case "ArrowDown":
                next = (current + 1) % buttons.length
                break
            case "ArrowUp":
                next = (current - 1 + buttons.length) % buttons.length
                break
            case "Home":
                next = 0
                break
            case "End":
                next = buttons.length - 1
                break
            default:
                return
        }
        event.preventDefault()
        buttons[next]?.focus()
    }

    private finish(
        session: ActionChooserSession,
        result: ActionChooserResult
    ): void {
        if (session.settled) {
            return
        }
        session.settled = true
        session.controller.abort()
        session.resolve(result)
        session.dialog.close()
        if (this.session === session) {
            this.session = null
        }
    }
}
