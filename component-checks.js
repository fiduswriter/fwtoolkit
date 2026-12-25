;(() => {
    const errors = []
    let status = null

    const report = message => {
        errors.push(message)
        if (status) {
            status.dataset.state = "error"
            status.textContent = message
        }
    }

    window.addEventListener(
        "error",
        event => {
            if (event.target instanceof HTMLElement) {
                if (
                    event.target instanceof HTMLImageElement &&
                    event.target.dataset.expectedError === "true"
                ) {
                    return
                }
                const resource = event.target.src || event.target.href
                const label = resource?.startsWith("data:")
                    ? "inline resource"
                    : resource || event.target.tagName
                report(`Resource failed to load: ${label}`)
            } else {
                report(event.message || "An uncaught error occurred.")
            }
        },
        true
    )
    window.addEventListener("unhandledrejection", event => {
        report(`Unhandled promise rejection: ${String(event.reason)}`)
    })

    for (const level of ["warn", "error"]) {
        const original = console[level].bind(console)
        console[level] = (...args) => {
            report(`Console ${level}: ${args.map(String).join(" ")}`)
            original(...args)
        }
    }

    if ("PerformanceObserver" in window) {
        const observer = new PerformanceObserver(list => {
            list.getEntries().forEach(entry => {
                if (entry.responseStatus >= 400) {
                    report(
                        `Resource returned HTTP ${entry.responseStatus}: ${entry.name}`
                    )
                }
            })
        })
        observer.observe({type: "resource", buffered: true})
    }

    window.initComponentChecks = element => {
        status = element
        if (errors.length) {
            report(errors[errors.length - 1])
        }
    }
    window.__FW_DEMO_ERRORS__ = errors
})()
