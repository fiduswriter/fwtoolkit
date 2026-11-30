import {InlineStatus} from "../src/inline_status.js"

describe("InlineStatus", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("exposes a stable safe element with polite live defaults", () => {
        const status = new InlineStatus({
            message: '<img src=x onerror="alert(1)"> & text',
            className: "  custom-status\tsecondary  "
        })
        document.body.appendChild(status.element)
        expect(status.element).toBeInstanceOf(HTMLElement)
        expect(status.element.classList.contains("fw-inline-status")).toBe(true)
        expect(status.element.classList.contains("custom-status")).toBe(true)
        expect(status.element.classList.contains("secondary")).toBe(true)
        expect(status.element.dataset.variant).toBe("neutral")
        expect(status.element.getAttribute("role")).toBe("status")
        expect(status.element.getAttribute("aria-live")).toBe("polite")
        expect(status.element.getAttribute("aria-atomic")).toBe("true")
        expect(
            status.element.querySelector(".fw-inline-status-message")
                ?.textContent
        ).toBe('<img src=x onerror="alert(1)"> & text')
        expect(status.element.querySelector("img")).toBeNull()
        expect(
            status.element
                .querySelector(".fw-inline-status-icon")
                ?.getAttribute("aria-hidden")
        ).toBe("true")
        expect(
            document.querySelector(
                'link[href="css/fwtoolkit/inline_status.css"]'
            )
        ).not.toBeNull()
        status.destroy()
    })

    test("sets every variant and can turn announcements off", () => {
        const status = new InlineStatus({variant: "success", message: "Saved"})
        expect(status.element.dataset.variant).toBe("success")
        expect(
            status.element.querySelector(".fw-inline-status-icon")?.textContent
        ).toBe("i")
        status.setVariant("warning")
        expect(status.element.dataset.variant).toBe("warning")
        expect(
            status.element.querySelector(".fw-inline-status-icon")?.textContent
        ).toBe("!")
        status.setVariant("error")
        expect(status.element.dataset.variant).toBe("error")
        status.setVariant("neutral")
        expect(status.element.dataset.variant).toBe("neutral")

        status.setLive("assertive")
        expect(status.element.getAttribute("role")).toBe("alert")
        expect(status.element.getAttribute("aria-live")).toBe("assertive")
        status.setLive("off")
        expect(status.element.hasAttribute("role")).toBe(false)
        expect(status.element.hasAttribute("aria-live")).toBe(false)
        expect(status.element.getAttribute("aria-atomic")).toBe("true")
        status.destroy()
    })

    test("updates fields independently without replacing the element", () => {
        const status = new InlineStatus({
            message: "Initial",
            variant: "neutral",
            live: "polite"
        })
        const element = status.element
        status.setMessage("Next")
        expect(status.element).toBe(element)
        expect(
            element.querySelector(".fw-inline-status-message")?.textContent
        ).toBe("Next")
        expect(element.dataset.variant).toBe("neutral")
        status.update({variant: "success"})
        expect(element.dataset.variant).toBe("success")
        expect(
            element.querySelector(".fw-inline-status-message")?.textContent
        ).toBe("Next")
        status.update({message: "Failed", variant: "error", live: "assertive"})
        expect(
            element.querySelector(".fw-inline-status-message")?.textContent
        ).toBe("Failed")
        expect(element.dataset.variant).toBe("error")
        expect(element.getAttribute("aria-live")).toBe("assertive")
        status.destroy()
    })

    test("destroy is idempotent and later updates are harmless", () => {
        const status = new InlineStatus({message: "Remove me"})
        document.body.appendChild(status.element)
        status.destroy()
        status.destroy()
        expect(status.element.isConnected).toBe(false)
        expect(() => {
            status.setMessage("ignored")
            status.setVariant("error")
            status.setLive("assertive")
            status.update({message: "ignored"})
        }).not.toThrow()
        expect(
            status.element.querySelector(".fw-inline-status-message")
                ?.textContent
        ).toBe("Remove me")
    })
})
