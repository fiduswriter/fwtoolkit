import {ContentMenu} from "../src/content_menu.js"
import {FocusScope} from "../src/focus.js"
import {flushAsync} from "./helpers.js"

describe("ContentMenu z-index", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    it("opens above a dialog whose z-index comes from the stylesheet", () => {
        // Regression: .fw-dialog carries z-index 1000 in the stylesheet, not
        // inline. Reading the inline style only made the menu land at 102,
        // under the dialog it was opened from, so its items could never be
        // clicked in a host with a dialog open.
        const style = document.createElement("style")
        style.textContent = ".fw-dialog { position: absolute; z-index: 1000; }"
        document.head.appendChild(style)
        const dialog = document.createElement("div")
        dialog.className = "fw-dialog"
        document.body.appendChild(dialog)

        const menu = new ContentMenu({
            menu: {
                content: [{type: "action", title: "Run", action: () => {}}]
            }
        })
        menu.open()

        const menuEl = document.querySelector(
            "div.fw-content-menu"
        ) as HTMLElement
        expect(menuEl).not.toBeNull()
        expect(Number.parseInt(menuEl.style.zIndex)).toBeGreaterThan(1000)

        menu.close()
        style.remove()
        dialog.remove()
    })
})

describe("ContentMenu over a modal FocusScope", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    it("keeps the menu and backdrop interactive above an open modal", async () => {
        // Regression (desktop export menu, and the same class of bug as the
        // Nextcloud image picker): a modal FocusScope marks every unprotected
        // <body> child inert, and the ContentMenu is appended straight to
        // <body> — so it was getting inert too and its items were unclickable.
        const modalRoot = document.createElement("div")
        const modalButton = document.createElement("button")
        modalRoot.appendChild(modalButton)
        document.body.appendChild(modalRoot)
        const scope = new FocusScope({element: modalRoot, modal: true})
        scope.activate()

        const menu = new ContentMenu({
            menu: {
                content: [{type: "action", title: "Export", action: () => {}}]
            }
        })
        menu.open()
        await flushAsync()

        expect(menu.dialogEl.hasAttribute("inert")).toBe(false)
        expect(menu.backdropEl.hasAttribute("inert")).toBe(false)
        expect(menu.dialogEl.closest("[inert]")).toBeNull()

        menu.close()
        scope.destroy()
    })
})
