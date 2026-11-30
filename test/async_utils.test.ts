import {jest} from "@jest/globals"
import {
    ProgressCancelledError,
    runWithProgress,
    waitForElement,
    WaitForElementAbortError,
    WaitForElementTimeoutError
} from "../src/async_utils.js"

const flushMicrotasks = async (): Promise<void> => {
    for (let index = 0; index < 10; index += 1) {
        await Promise.resolve()
    }
}

describe("waitForElement", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
        jest.useRealTimers()
    })

    afterEach(() => {
        jest.useRealTimers()
        jest.restoreAllMocks()
    })

    test("resolves immediately with a typed element when already present", async () => {
        const input = document.createElement("input")
        input.id = "existing"
        document.body.appendChild(input)
        await expect(
            waitForElement<HTMLInputElement>("#existing")
        ).resolves.toBe(input)
    })

    test("observes later insertions and disconnects after resolving", async () => {
        jest.useFakeTimers()
        const disconnect = jest.spyOn(MutationObserver.prototype, "disconnect")
        const promise = waitForElement("#later", {timeout: 100})
        const later = document.createElement("div")
        later.id = "later"
        document.body.appendChild(later)
        await expect(promise).resolves.toBe(later)
        expect(disconnect).toHaveBeenCalledTimes(1)
        expect(jest.getTimerCount()).toBe(0)
    })

    test("also observes attribute selector changes", async () => {
        const element = document.createElement("div")
        document.body.appendChild(element)
        const promise = waitForElement("[data-ready='yes']")
        element.setAttribute("data-ready", "yes")
        await expect(promise).resolves.toBe(element)
    })

    test("supports a scoped root rather than matching elsewhere", async () => {
        const outside = document.createElement("div")
        outside.id = "outside"
        document.body.appendChild(outside)
        const root = document.createElement("section")
        document.body.appendChild(root)
        const promise = waitForElement("#outside", {root})
        const inside = document.createElement("div")
        inside.id = "outside"
        root.appendChild(inside)
        await expect(promise).resolves.toBe(inside)
    })

    test("times out with a typed error and cleans observer and timer", async () => {
        jest.useFakeTimers()
        const disconnect = jest.spyOn(MutationObserver.prototype, "disconnect")
        const promise = waitForElement("#missing", {timeout: 25})
        const assertion = expect(promise).rejects.toMatchObject({
            name: "WaitForElementTimeoutError",
            selector: "#missing",
            timeout: 25
        })
        jest.advanceTimersByTime(25)
        await assertion
        await expect(promise).rejects.toBeInstanceOf(WaitForElementTimeoutError)
        expect(disconnect).toHaveBeenCalledTimes(1)
        expect(jest.getTimerCount()).toBe(0)
    })

    test("a pre-aborted signal rejects without creating an observer", async () => {
        const controller = new AbortController()
        controller.abort("host stopped")
        const observe = jest.spyOn(MutationObserver.prototype, "observe")
        await expect(
            waitForElement("#never", {signal: controller.signal})
        ).rejects.toMatchObject({
            name: "WaitForElementAbortError",
            reason: "host stopped"
        })
        expect(observe).not.toHaveBeenCalled()
    })

    test("aborting a pending lookup disconnects and clears its timeout", async () => {
        jest.useFakeTimers()
        const disconnect = jest.spyOn(MutationObserver.prototype, "disconnect")
        const controller = new AbortController()
        const promise = waitForElement("#never", {signal: controller.signal})
        const assertion = expect(promise).rejects.toBeInstanceOf(
            WaitForElementAbortError
        )
        controller.abort()
        await assertion
        expect(disconnect).toHaveBeenCalledTimes(1)
        expect(jest.getTimerCount()).toBe(0)
    })

    test("rejects invalid timeout values", async () => {
        await expect(
            waitForElement("#x", {timeout: -1})
        ).rejects.toBeInstanceOf(RangeError)
        await expect(
            waitForElement("#x", {timeout: Infinity})
        ).rejects.toBeInstanceOf(RangeError)
    })
})

describe("runWithProgress", () => {
    beforeEach(() => {
        document.body.innerHTML = ""
        jest.useFakeTimers()
    })

    afterEach(() => {
        jest.runOnlyPendingTimers()
        jest.useRealTimers()
        jest.restoreAllMocks()
    })

    test("returns work results and forwards progress to ProgressTask", async () => {
        const onProgress = jest.fn()
        const result = await runWithProgress(
            async ({report}) => {
                report(20, "Preparing")
                report(75, "Almost done")
                return "finished"
            },
            {title: "Export", message: "Starting", onProgress}
        )
        expect(result).toBe("finished")
        expect(onProgress).toHaveBeenNthCalledWith(1, 20, "Preparing")
        expect(onProgress).toHaveBeenNthCalledWith(2, 75, "Almost done")
        const item = document.querySelector(".fw-progress-task") as HTMLElement
        expect(item?.classList.contains("fw-closing")).toBe(true)
        jest.runAllTimers()
        expect(document.querySelector(".fw-progress-task")).toBeNull()
    })

    test("passes an AbortSignal and clamps progress through the existing task", async () => {
        let signal: AbortSignal | undefined
        await runWithProgress(
            async progress => {
                signal = progress.signal
                progress.report(150)
                progress.report(-10)
            },
            {title: "Clamped"}
        )
        expect(signal).toBeInstanceOf(AbortSignal)
        expect(signal?.aborted).toBe(false)
        jest.runAllTimers()
    })

    test("UI cancellation aborts work and rejects with a typed error", async () => {
        const onCancel = jest.fn()
        let workSignal: AbortSignal | undefined
        const promise = runWithProgress(
            ({signal}) => {
                workSignal = signal
                return new Promise<never>((_resolve, reject) => {
                    signal.addEventListener(
                        "abort",
                        () => reject(signal.reason),
                        {once: true}
                    )
                })
            },
            {title: "Cancel me", cancelable: true, onCancel}
        )
        const assertion = expect(promise).rejects.toBeInstanceOf(
            ProgressCancelledError
        )
        ;(
            document.querySelector(".fw-progress-cancel") as HTMLButtonElement
        ).click()
        await assertion
        expect(onCancel).toHaveBeenCalledTimes(1)
        expect(workSignal?.aborted).toBe(true)
        jest.runAllTimers()
        expect(document.querySelector(".fw-progress-task")).toBeNull()
    })

    test("cancellation settles even when work ignores its signal", async () => {
        let rejectWork: (error: Error) => void = () => {}
        const work = new Promise<never>((_resolve, reject) => {
            rejectWork = reject
        })
        const promise = runWithProgress(() => work, {
            title: "Stubborn work",
            cancelable: true
        })
        const assertion = expect(promise).rejects.toBeInstanceOf(
            ProgressCancelledError
        )
        ;(
            document.querySelector(".fw-progress-cancel") as HTMLButtonElement
        ).click()
        await assertion
        rejectWork(new Error("late work failure"))
        await flushMicrotasks()
        jest.runAllTimers()
        expect(document.querySelector(".fw-progress-task")).toBeNull()
    })

    test("external cancellation is propagated before work starts", async () => {
        const controller = new AbortController()
        controller.abort("external stop")
        const work = jest.fn(async () => "never")
        await expect(
            runWithProgress(work, {
                title: "External",
                signal: controller.signal
            })
        ).rejects.toMatchObject({
            name: "ProgressCancelledError",
            reason: "external stop"
        })
        expect(work).not.toHaveBeenCalled()
        expect(document.querySelector(".fw-progress-task")).toBeNull()
    })

    test("external cancellation while running cleans up the progress task", async () => {
        const controller = new AbortController()
        let signal: AbortSignal | undefined
        const promise = runWithProgress(
            async progress => {
                signal = progress.signal
                await new Promise<never>((_resolve, reject) => {
                    progress.signal.addEventListener(
                        "abort",
                        () => reject(progress.signal.reason),
                        {once: true}
                    )
                })
            },
            {title: "External running", signal: controller.signal}
        )
        await flushMicrotasks()
        const assertion = expect(promise).rejects.toBeInstanceOf(
            ProgressCancelledError
        )
        controller.abort()
        await assertion
        expect(signal?.aborted).toBe(true)
        jest.runAllTimers()
        expect(document.querySelector(".fw-progress-task")).toBeNull()
    })

    test("work failures reject unchanged and always close the task", async () => {
        const error = new Error("work failed")
        await expect(
            runWithProgress(
                async () => {
                    throw error
                },
                {title: "Failure"}
            )
        ).rejects.toBe(error)
        jest.runAllTimers()
        expect(document.querySelector(".fw-progress-task")).toBeNull()
    })

    test("dismissing a non-cancelable task does not abort the work", async () => {
        let finish: (value: string) => void = () => {}
        let signal: AbortSignal | undefined
        const promise = runWithProgress(
            async progress => {
                signal = progress.signal
                return new Promise<string>(resolve => {
                    finish = resolve
                })
            },
            {title: "Dismissable"}
        )
        await flushMicrotasks()
        ;(
            document.querySelector(".fw-progress-cancel") as HTMLButtonElement
        ).click()
        expect(signal?.aborted).toBe(false)
        finish("done")
        await expect(promise).resolves.toBe("done")
        jest.runAllTimers()
        expect(document.querySelector(".fw-progress-task")).toBeNull()
    })
})
