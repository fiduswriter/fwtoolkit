import {ensureCSS, getCookie} from "../src/network.js"

describe("network helpers", () => {
    test("getCookie returns the value of an existing cookie", () => {
        document.cookie = "testcookie=testvalue; path=/"
        expect(getCookie("testcookie")).toBe("testvalue")
    })

    test("getCookie returns null for a missing cookie", () => {
        expect(getCookie("nonexistent")).toBeNull()
    })

    test("ensureCSS deduplicates a stylesheet before it finishes loading", () => {
        const url = "/assets/fwtoolkit-test.css"
        expect(ensureCSS(url)).toBe(true)
        expect(ensureCSS(url)).toBe(false)
        expect(document.querySelectorAll(`link[href="${url}"]`).length).toBe(1)
        document.querySelector(`link[href="${url}"]`)?.remove()
    })
})
