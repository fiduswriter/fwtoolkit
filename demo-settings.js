import {initSettings} from "./dist/settings.js"

export const initDemoSettings = () => {
    const scoped = new URLSearchParams(location.search).has("scoped")
    initSettings({
        apiUrl: url => url,
        getCsrfToken: () => "",
        gettext: text => text,
        interpolate: (format, values) =>
            format.replace(/%s/g, () => String(values.shift())),
        staticUrl: path =>
            "../" +
            (scoped && path.startsWith("css/fwtoolkit/")
                ? path.replace("css/fwtoolkit/", "css-scoped/")
                : path)
    })
    return scoped
}
