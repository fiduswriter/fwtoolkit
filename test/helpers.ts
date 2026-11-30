export const dispatchKeyboard = (
    target: EventTarget,
    key: string,
    options: KeyboardEventInit = {}
): KeyboardEvent => {
    const event = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...options
    })
    target.dispatchEvent(event)
    return event
}

export const pressTab = (
    target: EventTarget = document.activeElement ?? document.body,
    shiftKey = false
): KeyboardEvent => dispatchKeyboard(target, "Tab", {shiftKey})

export const activateWithKeyboard = (
    target: HTMLElement,
    key: "Enter" | " " = "Enter"
): KeyboardEvent => {
    const event = dispatchKeyboard(target, key)
    if (!event.defaultPrevented) {
        target.click()
    }
    return event
}

export const focus = (element: HTMLElement): void => {
    element.focus()
}

export const getLiveRegions = (
    container: ParentNode = document
): HTMLElement[] =>
    Array.from(
        container.querySelectorAll<HTMLElement>(
            "[aria-live], [role='status'], [role='alert'], [role='log']"
        )
    )

export const flushAsync = async (): Promise<void> => {
    await new Promise(resolve => setTimeout(resolve, 0))
}

export const waitFor = async (
    assertion: () => void,
    timeout = 1000
): Promise<void> => {
    const deadline = Date.now() + timeout
    let lastError: unknown
    while (Date.now() < deadline) {
        try {
            assertion()
            return
        } catch (error) {
            lastError = error
            await new Promise(resolve => setTimeout(resolve, 10))
        }
    }
    throw lastError
}
