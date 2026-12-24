import {TypeSwitch} from "../src/type_switch.js"

describe("TypeSwitch", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders initial mode 1 content", () => {
        const dom = document.createElement("div")
        const ts = new TypeSwitch({
            dom,
            label1: "A",
            label2: "B",
            render1: () => "<input class='mode1-input'>",
            render2: () => "<input class='mode2-input'>"
        })
        expect(ts.mode).toBe(1)
        expect(dom.querySelector(".mode1-input")).not.toBeNull()
        expect(dom.querySelector(".mode2-input")).toBeNull()
    })

    test("switchMode toggles content and calls onChange", () => {
        const calls: (1 | 2)[] = []
        const onChange = (mode: 1 | 2) => calls.push(mode)
        const dom = document.createElement("div")
        const ts = new TypeSwitch({
            dom,
            label1: "A",
            label2: "B",
            render1: () => "<span>one</span>",
            render2: () => "<span>two</span>",
            onChange
        })
        ts.switchMode()
        expect(ts.mode).toBe(2)
        expect(dom.textContent).toContain("two")
        expect(calls).toEqual([2])
    })

    test("mode setter ignores repeated values", () => {
        const calls: (1 | 2)[] = []
        const onChange = (mode: 1 | 2) => calls.push(mode)
        const dom = document.createElement("div")
        const ts = new TypeSwitch({
            dom,
            label1: "A",
            label2: "B",
            render1: () => "",
            render2: () => "",
            onChange
        })
        ts.mode = 1
        expect(calls).toEqual([])
    })

    describe("icon variant", () => {
        test("renders icon thumb switch above full-width content without text labels", () => {
            const dom = document.createElement("div")
            const ts = new TypeSwitch({
                dom,
                variant: "icon",
                label1: "Person",
                label2: "Organization",
                icon1: "fa-regular fa-user",
                icon2: "fa-regular fa-building",
                render1: () => "<input class='given'>",
                render2: () => "<input class='org'>"
            })
            const button = dom.querySelector(
                "button.fw-type-switch--icon"
            ) as HTMLButtonElement
            const icon = dom.querySelector(
                ".fw-icon-switch-thumb i"
            ) as HTMLElement
            expect(button).not.toBeNull()
            expect(button.type).toBe("button")
            expect(button.classList.contains("fw-value1")).toBe(true)
            expect(button.getAttribute("aria-label")).toBe(
                "Person / Organization"
            )
            expect(button.getAttribute("role")).toBe("switch")
            expect(button.getAttribute("aria-checked")).toBe("false")
            expect(icon.classList.contains("fa-user")).toBe(true)
            expect(dom.querySelector(".fw-type-switch-label")).toBeNull()
            expect(
                dom
                    .querySelector(".fw-type-switch-input-wrapper")
                    ?.classList.contains("fw-type-switch-icon-wrapper")
            ).toBe(true)
            expect(ts.innerElement.querySelector(".given")).not.toBeNull()

            ts.destroy()
        })

        test("click switches mode, icon, tooltip label and content", () => {
            const calls: (1 | 2)[] = []
            const dom = document.createElement("div")
            const ts = new TypeSwitch({
                dom,
                variant: "icon",
                label1: "Person",
                label2: "Organization",
                icon1: "fa-regular fa-user",
                icon2: "fa-regular fa-building",
                onChange: mode => {
                    calls.push(mode)
                    ts.innerElement.innerHTML =
                        mode === 1
                            ? "<div class='p'>p</div>"
                            : "<div class='o'>o</div>"
                }
            })
            ts.innerElement.innerHTML = "<div class='p'>p</div>"
            const button = dom.querySelector(
                "button.fw-type-switch--icon"
            ) as HTMLButtonElement

            button.click()
            expect(ts.mode).toBe(2)
            expect(calls).toEqual([2])
            expect(button.classList.contains("fw-value2")).toBe(true)
            expect(button.classList.contains("fw-value1")).toBe(false)
            expect(button.getAttribute("aria-label")).toBe(
                "Person / Organization"
            )
            expect(button.getAttribute("aria-checked")).toBe("true")
            expect(
                dom.querySelector(".fw-icon-switch-thumb i")?.className
            ).toContain("fa-building")
            expect(ts.innerElement.querySelector(".o")).not.toBeNull()

            button.click()
            expect(ts.mode).toBe(1)
            expect(calls).toEqual([2, 1])
            expect(button.getAttribute("aria-label")).toBe(
                "Person / Organization"
            )
            expect(button.getAttribute("aria-checked")).toBe("false")

            // Enter and Space toggle the switch without relying on a click.
            button.dispatchEvent(
                new KeyboardEvent("keydown", {key: "Enter", bubbles: true})
            )
            expect(ts.mode).toBe(2)
            expect(button.getAttribute("aria-checked")).toBe("true")
            button.dispatchEvent(
                new KeyboardEvent("keydown", {key: " ", bubbles: true})
            )
            expect(ts.mode).toBe(1)

            ts.destroy()
        })

        test("tooltip follows current mode and tooltip overrides", () => {
            const dom = document.createElement("div")
            const ts = new TypeSwitch({
                dom,
                variant: "icon",
                label1: "From list",
                label2: "Custom",
                icon1: "fa-solid fa-list",
                icon2: "fa-solid fa-pen",
                tooltip2: "Type your own",
                disabled: true
            })
            const button = dom.querySelector(
                "button.fw-type-switch--icon"
            ) as HTMLButtonElement

            button.dispatchEvent(new MouseEvent("mouseenter", {bubbles: true}))
            let tip = document.body.querySelector(
                ".fw-type-switch-tooltip.fw-visible"
            )
            expect(tip?.textContent).toBe("From list")

            // Tooltip updates when mode changes even while open (disabled
            // switch still allows programmatic label/tooltip verification).
            ts.mode = 2
            tip = document.body.querySelector(
                ".fw-type-switch-tooltip.fw-visible"
            )
            expect(tip?.textContent).toBe("Type your own")

            button.dispatchEvent(new MouseEvent("mouseleave", {bubbles: true}))
            expect(
                document.body.querySelector(".fw-type-switch-tooltip")
            ).toBeNull()

            ts.destroy()
        })

        test("disabled icon switch does not switch on click and keeps restriction", () => {
            const calls: (1 | 2)[] = []
            const dom = document.createElement("div")
            const ts = new TypeSwitch({
                dom,
                variant: "icon",
                label1: "From list",
                label2: "Custom",
                icon1: "fa-solid fa-list",
                icon2: "fa-solid fa-pen",
                disabled: true,
                onChange: mode => calls.push(mode)
            })
            const button = dom.querySelector(
                "button.fw-type-switch--icon"
            ) as HTMLButtonElement
            expect(button.getAttribute("aria-disabled")).toBe("true")
            expect(button.classList.contains("fw-disabled")).toBe(true)

            button.click()
            ts.switchMode()
            expect(ts.mode).toBe(1)
            expect(calls).toEqual([])

            // Hover tooltip still explains the state.
            button.dispatchEvent(new MouseEvent("mouseenter", {bubbles: true}))
            expect(
                document.body.querySelector(".fw-type-switch-tooltip")
                    ?.textContent
            ).toBe("From list")

            ts.destroy()
            expect(
                document.body.querySelector(".fw-type-switch-tooltip")
            ).toBeNull()
        })
    })
})
