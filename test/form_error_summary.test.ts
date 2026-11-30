import {FormErrorItem, FormErrorSummary} from "../src/form_error_summary.js"
import {InlineStatus} from "../src/inline_status.js"
import {activateWithKeyboard, focus} from "./helpers.js"

const addField = (id: string): HTMLInputElement => {
    const field = document.createElement("input")
    field.id = id
    field.type = "text"
    document.body.appendChild(field)
    return field
}

describe("FormErrorSummary", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("composes InlineStatus and starts hidden and empty", () => {
        const summary = new FormErrorSummary()
        document.body.appendChild(summary.element)
        expect(summary.status).toBeInstanceOf(InlineStatus)
        expect(summary.status.element.dataset.variant).toBe("error")
        expect(summary.status.element.getAttribute("aria-live")).toBe("polite")
        expect(summary.element.hidden).toBe(true)
        expect(
            summary.element.querySelector(".fw-form-error-list")?.children
        ).toHaveLength(0)
        expect(
            document.querySelector(
                'link[href="css/fwtoolkit/form_error_summary.css"]'
            )
        ).not.toBeNull()
        summary.destroy()
    })

    test("safely renders errors and links hostile field IDs without injecting markup", () => {
        const hostileId = 'field"><img/src=x/onerror="alert(1)">'
        const field = addField(hostileId)
        const hostileMessage = '<script>alert("message")</script> & "quoted"'
        const summary = new FormErrorSummary({
            title: hostileMessage,
            errors: [
                {fieldId: hostileId, message: hostileMessage},
                {fieldId: "missing", message: "Missing field"},
                {fieldId: "", message: "No identifier"},
                {fieldId: "white space", message: "Invalid identifier"}
            ]
        })
        document.body.appendChild(summary.element)
        expect(summary.element.hidden).toBe(false)
        expect(
            summary.status.element.querySelector(".fw-inline-status-message")
                ?.textContent
        ).toBe(hostileMessage)
        expect(summary.element.querySelector("script, img")).toBeNull()
        const items = Array.from(summary.element.querySelectorAll("li"))
        expect(items).toHaveLength(4)
        expect(items[0].querySelector("a")?.textContent).toBe(hostileMessage)
        expect(items[0].querySelector("a")?.getAttribute("href")).toBe(
            `#${hostileId.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")}`
        )
        expect(items[0].querySelector("a")?.hasAttribute("onclick")).toBe(false)
        expect(items.slice(1).every(item => !item.querySelector("a"))).toBe(
            true
        )
        expect(field.getAttribute("aria-invalid")).toBe("true")
        summary.destroy()
    })

    test("routine updates do not move focus, while explicit validation focuses the first invalid control", () => {
        const first = addField("first")
        const second = addField("second")
        const outside = document.createElement("button")
        document.body.appendChild(outside)
        focus(outside)
        const summary = new FormErrorSummary()
        document.body.appendChild(summary.element)
        summary.setErrors([
            {fieldId: "missing", message: "Missing"},
            {fieldId: "first", message: "First error"},
            {fieldId: "second", message: "Second error"}
        ])
        expect(document.activeElement).toBe(outside)
        summary.setErrors([{fieldId: "second", message: "Updated"}])
        expect(document.activeElement).toBe(outside)
        summary.setErrors([{fieldId: "second", message: "Updated"}], true)
        expect(document.activeElement).toBe(second)
        expect(first.hasAttribute("aria-invalid")).toBe(false)
        expect(second.getAttribute("aria-invalid")).toBe("true")
        summary.destroy()
    })

    test("activates links by keyboard and focuses controls inside a field container", () => {
        const group = document.createElement("fieldset")
        group.id = "group"
        const field = document.createElement("input")
        group.appendChild(field)
        document.body.appendChild(group)
        const summary = new FormErrorSummary({
            errors: [{fieldId: "group", message: "Group error"}]
        })
        document.body.appendChild(summary.element)
        const link = summary.element.querySelector<HTMLAnchorElement>("a")!
        activateWithKeyboard(link, "Enter")
        expect(document.activeElement).toBe(field)
        expect(group.getAttribute("aria-invalid")).toBe("true")
        summary.destroy()
    })

    test("preserves existing accessibility attributes and restores them on clear and destroy", () => {
        const field = addField("existing")
        field.setAttribute("aria-invalid", "false")
        field.setAttribute("aria-describedby", "hint")
        const hint = document.createElement("span")
        hint.id = "hint"
        document.body.appendChild(hint)
        const summary = new FormErrorSummary()
        document.body.appendChild(summary.element)
        summary.setErrors([{fieldId: "existing", message: "Wrong"}])
        expect(field.getAttribute("aria-invalid")).toBe("true")
        expect(field.getAttribute("aria-describedby")).toMatch(
            /^hint fw-form-error-summary-/
        )
        const firstDescription = field.getAttribute("aria-describedby")
        summary.setErrors([{fieldId: "existing", message: "Still wrong"}])
        expect(field.getAttribute("aria-describedby")).toBe(firstDescription)
        expect(
            field.getAttribute("aria-describedby")?.split(/\s+/)
        ).toHaveLength(2)
        summary.status.setVariant("success")
        summary.setMessage("General failure")
        expect(summary.element.hidden).toBe(false)
        expect(summary.status.element.dataset.variant).toBe("error")
        expect(summary.element.querySelector("a")).toBeNull()
        expect(field.getAttribute("aria-invalid")).toBe("false")
        expect(field.getAttribute("aria-describedby")).toBe("hint")
        summary.setErrors([{fieldId: "existing", message: "Wrong again"}])
        summary.destroy()
        summary.destroy()
        expect(summary.element.isConnected).toBe(false)
        expect(field.getAttribute("aria-invalid")).toBe("false")
        expect(field.getAttribute("aria-describedby")).toBe("hint")
    })

    test("clear hides the summary and invalid-only input hides it without links", () => {
        const summary = new FormErrorSummary({
            errors: [{fieldId: "missing", message: "Error"}]
        })
        document.body.appendChild(summary.element)
        summary.clear()
        expect(summary.element.hidden).toBe(true)
        expect(
            summary.status.element.querySelector(".fw-inline-status-message")
                ?.textContent
        ).toBe("")
        summary.setMessage("Visible")
        expect(summary.element.hidden).toBe(false)
        summary.setErrors([])
        expect(summary.element.hidden).toBe(true)
        summary.destroy()
    })

    test("supports assertive announcements and constructor focus policy", () => {
        const field = addField("focus-me")
        const summary = new FormErrorSummary({
            live: "assertive",
            focusFirstInvalid: true,
            errors: [{fieldId: "focus-me", message: "Invalid"}]
        })
        expect(summary.status.element.getAttribute("role")).toBe("alert")
        expect(document.activeElement).toBe(field)
        summary.destroy()
    })

    test("finds controls added after the summary was rendered", () => {
        const summary = new FormErrorSummary({
            errors: [{fieldId: "late", message: "Late error"}]
        })
        document.body.appendChild(summary.element)
        expect(summary.element.querySelector("a")).toBeNull()
        const late = addField("late")
        summary.setErrors([{fieldId: "late", message: "Late error"}])
        summary.element.querySelector<HTMLAnchorElement>("a")!.click()
        expect(document.activeElement).toBe(late)
        summary.destroy()
    })

    test("ignores malformed runtime items without exposing untrusted objects", () => {
        const summary = new FormErrorSummary()
        document.body.appendChild(summary.element)
        const malformed = [
            null,
            {fieldId: 4, message: "bad"},
            {fieldId: "ok", message: {toString: () => "bad"}}
        ] as unknown as FormErrorItem[]
        expect(() => summary.setErrors(malformed)).not.toThrow()
        expect(summary.element.hidden).toBe(true)
        expect(summary.element.querySelector("li")).toBeNull()
        summary.destroy()
    })
})
