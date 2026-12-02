import {execFileSync} from "node:child_process"
import {
    existsSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync
} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"

const root = process.cwd()
const script = join(root, "scripts", "stage-pages.js")

const cssFiles = () =>
    readdirSync(join(root, "css")).filter(name => name.endsWith(".css"))

const listHtmlFiles = (directory = ""): string[] =>
    readdirSync(join(root, "demo", directory), {withFileTypes: true}).flatMap(
        entry => {
            const path = join(directory, entry.name)
            if (entry.isDirectory()) {
                return listHtmlFiles(path)
            }
            return entry.name.endsWith(".html") ? [path] : []
        }
    )

describe("demo staging", () => {
    let output: string

    beforeAll(() => {
        execFileSync("npm", ["run", "build"], {
            cwd: root,
            stdio: "inherit"
        })
        output = mkdtempSync(join(tmpdir(), "fwtoolkit-pages-"))
        execFileSync(process.execPath, [script, output], {
            cwd: root,
            stdio: "pipe"
        })
    }, 180000)

    afterAll(() => {
        if (output) {
            rmSync(output, {recursive: true, force: true})
        }
    })

    test("packages every component sheet at both CSS paths", () => {
        cssFiles().forEach(name => {
            const source = readFileSync(join(root, "css", name), "utf8")
            expect(readFileSync(join(output, "css", name), "utf8")).toBe(source)
            expect(
                readFileSync(join(output, "css", "fwtoolkit", name), "utf8")
            ).toBe(source)
        })
    })

    test("includes scoped CSS for embedded demo variants", () => {
        cssFiles().forEach(name => {
            expect(existsSync(join(output, "css-scoped", name))).toBe(true)
        })
    })

    test("includes compiled modules, local icons and the component demo template", () => {
        expect(existsSync(join(output, "dist", "index.js"))).toBe(true)
        expect(existsSync(join(output, "dist", "focus.js"))).toBe(true)
        expect(
            existsSync(join(output, "fontawesome", "css", "all.min.css"))
        ).toBe(true)
        expect(existsSync(join(output, "ui", "focus-scope.html"))).toBe(true)
    })

    test("stages local ProseMirror modules for the subpath demo", () => {
        expect(
            existsSync(join(output, "dist", "prosemirror", "next_selection.js"))
        ).toBe(true)
        expect(
            existsSync(
                join(
                    output,
                    "vendor",
                    "prosemirror-gapcursor",
                    "dist",
                    "index.js"
                )
            )
        ).toBe(true)
        expect(
            existsSync(
                join(output, "vendor", "prosemirror-keymap", "dist", "index.js")
            )
        ).toBe(true)
        const orderedMap = readFileSync(
            join(output, "vendor", "orderedmap", "index.js"),
            "utf8"
        )
        expect(orderedMap).toContain("export default OrderedMap;")
        expect(orderedMap).not.toContain("module.exports = OrderedMap;")
        expect(
            existsSync(join(output, "vendor", "w3c-keyname", "index.js"))
        ).toBe(true)
        expect(
            existsSync(join(output, "vendor", "diff-dom", "module.js"))
        ).toBe(true)
    })

    test("stages every dependency of the full fwtoolkit module graph", () => {
        ;[
            "prosemirror-commands",
            "prosemirror-gapcursor",
            "prosemirror-history",
            "prosemirror-keymap",
            "prosemirror-model",
            "prosemirror-state",
            "prosemirror-transform",
            "prosemirror-view"
        ].forEach(name => {
            expect(
                existsSync(join(output, "vendor", name, "dist", "index.js"))
            ).toBe(true)
        })
        expect(
            existsSync(join(output, "vendor", "orderedmap", "index.js"))
        ).toBe(true)
        expect(
            existsSync(join(output, "vendor", "rope-sequence", "index.js"))
        ).toBe(true)
        expect(
            existsSync(join(output, "vendor", "simple-datatables", "module.js"))
        ).toBe(true)
    })

    test("no demo page depends on a CDN", () => {
        listHtmlFiles().forEach(name => {
            const html = readFileSync(join(root, "demo", name), "utf8")
            expect(html).not.toContain("https://esm.sh/")
            expect(html).not.toContain("https://cdn.")
            expect(html).not.toContain("https://unpkg.com/")
        })
    })

    test("component demos resolve browser dependencies locally", () => {
        const demoFiles = listHtmlFiles().filter(name =>
            readFileSync(join(root, "demo", name), "utf8").includes(
                "initDemoSettings"
            )
        )
        expect(demoFiles.length).toBeGreaterThan(0)
        demoFiles.forEach(name => {
            const html = readFileSync(join(root, "demo", name), "utf8")
            expect(html).toContain(
                '"w3c-keyname": "../vendor/w3c-keyname/index.js"'
            )
            expect(html).not.toContain("https://esm.sh/")
            expect(html).not.toContain('"../../')
            expect(html).toContain(
                'import {initDemoSettings} from "../demo-settings.js"'
            )
            expect(html).not.toContain("initSettings(")
        })
    })

    test("stages the shared settings helper within the site root", () => {
        const helper = readFileSync(
            join(root, "demo", "demo-settings.js"),
            "utf8"
        )
        expect(helper).toContain('from "./dist/settings.js"')
        expect(existsSync(join(output, "demo-settings.js"))).toBe(true)
    })

    test("maps the remaining browser-only modules locally", () => {
        const exportDemo = readFileSync(
            join(root, "demo", "menus", "export-registry.html"),
            "utf8"
        )
        const selectionDemo = readFileSync(
            join(root, "demo", "editor", "prosemirror-next-selection.html"),
            "utf8"
        )
        expect(exportDemo).toContain(
            '"diff-dom": "../vendor/diff-dom/module.js"'
        )
        expect(exportDemo).toContain('id="fw-overview-menu"')
        expect(selectionDemo).toContain(
            '"prosemirror-keymap": "../vendor/prosemirror-keymap/dist/index.js"'
        )
    })
})
