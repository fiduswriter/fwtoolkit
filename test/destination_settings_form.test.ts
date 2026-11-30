import {jest} from "@jest/globals"
import {
    DestinationSettingsForm,
    SettingsFieldDescriptor
} from "../src/destination_settings_form.js"
import {activateWithKeyboard, flushAsync} from "./helpers.js"

const fields: SettingsFieldDescriptor[] = [
    {
        id: "name",
        type: "text",
        label: "Name",
        required: true,
        validate: value =>
            String(value).includes("<") ? "Names cannot contain <." : null
    },
    {
        id: "token",
        type: "password",
        label: "Token",
        description: "Kept only in this form until submission."
    }
]

const createForm = (
    options: Partial<
        ConstructorParameters<typeof DestinationSettingsForm>[0]
    > = {}
) => {
    const dom = document.createElement("div")
    document.body.appendChild(dom)
    const form = new DestinationSettingsForm({dom, fields, ...options})
    return {dom, form}
}

const input = (
    form: DestinationSettingsForm,
    id: string,
    value: string
): void => {
    const control = form.element.querySelector<HTMLInputElement>(
        `[name="${id}"]`
    )!
    control.value = value
    control.dispatchEvent(new Event("input", {bubbles: true}))
}

const submit = (form: DestinationSettingsForm): void => {
    form.element.dispatchEvent(
        new Event("submit", {bubbles: true, cancelable: true})
    )
}

describe("DestinationSettingsForm", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
    })

    test("renders initial values and provider-neutral native fields", () => {
        const {form} = createForm({
            values: {name: "Example", token: "transient"},
            fields: [
                ...fields,
                {
                    id: "kind",
                    type: "select",
                    label: "Kind",
                    options: [
                        {value: "self", label: "Self-hosted"},
                        {value: "hosted", label: "Hosted"}
                    ]
                },
                {id: "enabled", type: "checkbox", label: "Enabled"}
            ]
        })
        expect(form.getValues()).toEqual({
            name: "Example",
            token: "transient",
            kind: "",
            enabled: false
        })
        const token =
            form.element.querySelector<HTMLInputElement>("[name='token']")!
        expect(token.type).toBe("password")
        expect(token.autocomplete).toBe("new-password")
        expect(token.spellcheck).toBe(false)
        expect(
            form.element.querySelector("[name='name']")?.labels?.[0]
                ?.textContent
        ).toBe("Name")
    })

    test("conditional fields receive all current values but hidden secrets are omitted", () => {
        const {form} = createForm({
            fields: [
                {
                    id: "token",
                    type: "password",
                    label: "Token",
                    visible: values => values.mode === "remote"
                },
                {
                    id: "mode",
                    type: "select",
                    label: "Mode",
                    options: [
                        {value: "local", label: "Local"},
                        {value: "remote", label: "Remote"}
                    ]
                }
            ],
            values: {mode: "local", token: "hidden-secret"}
        })
        expect(form.getValues()).toEqual({mode: "local"})
        const mode =
            form.element.querySelector<HTMLSelectElement>("[name='mode']")!
        mode.value = "remote"
        mode.dispatchEvent(new Event("input", {bubbles: true}))
        expect(form.getValues()).toEqual({
            mode: "remote",
            token: "hidden-secret"
        })
        expect(
            form.element
                .querySelector("[name='token']")
                ?.closest(".fw-settings-field")?.hidden
        ).toBe(false)
    })

    test("validation links errors to fields and blocks submission", () => {
        const onSubmit = jest.fn()
        const {form} = createForm({onSubmit})
        submit(form)
        expect(onSubmit).not.toHaveBeenCalled()
        const error = form.element.querySelector(".fw-settings-field-error")
        expect(error?.textContent).toBe("This field is required.")
        expect(
            form.element
                .querySelector("[name='name']")
                ?.getAttribute("aria-invalid")
        ).toBe("true")
        expect(
            form.element.querySelector(".fw-form-error-list a")?.textContent
        ).toBe("This field is required.")
        input(form, "name", "Valid")
        expect(
            form.element.querySelector(".fw-form-error-summary")?.hidden
        ).toBe(true)
        expect(
            form.element
                .querySelector("[name='name']")
                ?.hasAttribute("aria-invalid")
        ).toBe(false)
        submit(form)
        expect(onSubmit).toHaveBeenCalledWith({name: "Valid", token: ""})
    })

    test("host validation messages and unsafe values remain text", () => {
        const hostile = '<img src=x onerror="alert(1)">'
        const {dom, form} = createForm({
            fields: [
                {
                    id: "name",
                    type: "text",
                    label: hostile,
                    description: hostile,
                    validate: () => hostile
                },
                {
                    id: "choice",
                    type: "select",
                    label: "Choice",
                    options: [{value: hostile, label: hostile}]
                }
            ]
        })
        input(form, "name", hostile)
        submit(form)
        expect(dom.querySelector("img")).toBeNull()
        expect(
            form.element.querySelector(".fw-settings-field-error")?.textContent
        ).toBe(hostile)
        expect(
            form.element.querySelector(".fw-form-error-list")?.textContent
        ).toContain(hostile)
    })

    test("busy state prevents duplicate submissions and failures hide exception details", async () => {
        let resolveSubmit: (result: void) => void = () => {}
        const onSubmit = jest.fn(
            () =>
                new Promise<void>(resolve => {
                    resolveSubmit = resolve
                })
        )
        const {form} = createForm({values: {name: "Ready"}, onSubmit})
        submit(form)
        submit(form)
        expect(onSubmit).toHaveBeenCalledTimes(1)
        expect(form.element.getAttribute("aria-busy")).toBe("true")
        expect(
            form.element.querySelector<HTMLButtonElement>(
                "button[type='submit']"
            )?.disabled
        ).toBe(true)
        resolveSubmit()
        await flushAsync()
        expect(form.element.getAttribute("aria-busy")).toBe("false")

        const failing = createForm({
            values: {name: "Ready"},
            onSubmit: () => {
                throw new Error("private provider response and token")
            }
        }).form
        submit(failing)
        await flushAsync()
        expect(failing.element.textContent).toContain(
            "Settings could not be saved."
        )
        expect(failing.element.textContent).not.toContain(
            "private provider response"
        )
    })

    test("host field errors map descriptor ids to accessible controls", async () => {
        const {form} = createForm({
            values: {name: "Ready"},
            onSubmit: () => ({
                ok: false as const,
                errors: [{fieldId: "token", message: "Token rejected"}]
            })
        })
        submit(form)
        await flushAsync()
        expect(
            form.element
                .querySelector("[name='token']")
                ?.getAttribute("aria-invalid")
        ).toBe("true")
        expect(
            form.element
                .querySelector(".fw-form-error-list a")
                ?.getAttribute("href")
        ).toBe(`#${form.getFieldId("token")}`)
    })

    test("reset, keyboard checkbox input, disabled state and teardown work", () => {
        const onChange = jest.fn()
        const {dom, form} = createForm({
            values: {name: "Initial", token: "temporary"},
            fields: [
                ...fields,
                {id: "enabled", type: "checkbox", label: "Enabled"}
            ],
            onChange
        })
        input(form, "name", "Changed")
        form.reset()
        expect(form.getFieldValue("name")).toBe("Initial")
        const checkbox =
            form.element.querySelector<HTMLInputElement>("[name='enabled']")!
        activateWithKeyboard(checkbox, " ")
        expect(checkbox.checked).toBe(true)
        expect(onChange).toHaveBeenLastCalledWith({
            name: "Initial",
            token: "temporary",
            enabled: true
        })
        form.setDisabled(true)
        expect(checkbox.disabled).toBe(true)
        form.destroy()
        expect(dom.children).toHaveLength(0)
        expect(form.getValues()).toEqual({})
    })
})
