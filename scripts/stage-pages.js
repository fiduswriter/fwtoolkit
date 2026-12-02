import {
    cpSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync
} from "node:fs"
import {createRequire} from "node:module"
import {dirname, join, resolve} from "node:path"
import {fileURLToPath, pathToFileURL} from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))

const copyContents = (source, target) => {
    if (!existsSync(source)) {
        throw new Error(`Missing staging source: ${source}`)
    }
    mkdirSync(target, {recursive: true})
    readdirSync(source).forEach(name => {
        cpSync(join(source, name), join(target, name), {recursive: true})
    })
}

export const stagePages = (target = join(root, ".pages-build")) => {
    const output = resolve(target)
    copyContents(join(root, "demo"), output)
    copyContents(join(root, "dist"), join(output, "dist"))
    copyContents(join(root, "css"), join(output, "css"))
    copyContents(join(root, "css-scoped"), join(output, "css-scoped"))
    mkdirSync(join(output, "css", "fwtoolkit"), {recursive: true})
    readdirSync(join(root, "css"))
        .filter(name => name.endsWith(".css"))
        .forEach(name => {
            cpSync(
                join(root, "css", name),
                join(output, "css", "fwtoolkit", name)
            )
        })
    copyContents(
        join(root, "node_modules", "@fortawesome", "fontawesome-free", "css"),
        join(output, "fontawesome", "css")
    )
    copyContents(
        join(
            root,
            "node_modules",
            "@fortawesome",
            "fontawesome-free",
            "webfonts"
        ),
        join(output, "fontawesome", "webfonts")
    )
    const requireFromRoot = createRequire(join(root, "package.json"))
    const modelPackageDir = dirname(
        dirname(requireFromRoot.resolve("prosemirror-model"))
    )
    const statePackageDir = dirname(
        dirname(requireFromRoot.resolve("prosemirror-state"))
    )
    const requireFromModel = createRequire(
        join(modelPackageDir, "package.json")
    )
    const requireFromState = createRequire(
        join(statePackageDir, "package.json")
    )
    const resolveEntry = name => {
        try {
            return requireFromRoot.resolve(name)
        } catch {
            return requireFromState.resolve(name)
        }
    }
    const prosemirrorPackages = [
        "prosemirror-commands",
        "prosemirror-gapcursor",
        "prosemirror-history",
        "prosemirror-keymap",
        "prosemirror-model",
        "prosemirror-state",
        "prosemirror-transform",
        "prosemirror-view"
    ]
    prosemirrorPackages.forEach(name => {
        copyContents(
            dirname(resolveEntry(name)),
            join(output, "vendor", name, "dist")
        )
    })
    const gapCursorPackageDir = dirname(
        dirname(resolveEntry("prosemirror-gapcursor"))
    )
    copyContents(
        join(gapCursorPackageDir, "style"),
        join(output, "vendor", "prosemirror-gapcursor", "style")
    )
    const orderedMapEntry = requireFromModel.resolve("orderedmap")
    const orderedMapTarget = join(output, "vendor", "orderedmap", "index.js")
    const orderedMapSource = readFileSync(orderedMapEntry, "utf8")
    if (!orderedMapSource.includes("module.exports = OrderedMap;")) {
        throw new Error("Unsupported orderedmap browser entry")
    }
    mkdirSync(join(output, "vendor", "orderedmap"), {recursive: true})
    writeFileSync(
        orderedMapTarget,
        orderedMapSource.replace(
            "module.exports = OrderedMap;",
            "export default OrderedMap;"
        )
    )
    const keyNamePackageDir = dirname(requireFromRoot.resolve("w3c-keyname"))
    mkdirSync(join(output, "vendor", "w3c-keyname"), {recursive: true})
    cpSync(
        join(keyNamePackageDir, "index.js"),
        join(output, "vendor", "w3c-keyname", "index.js")
    )
    const diffDomEntry = requireFromRoot.resolve("diff-dom")
    mkdirSync(join(output, "vendor", "diff-dom"), {recursive: true})
    cpSync(
        join(dirname(diffDomEntry), "module.js"),
        join(output, "vendor", "diff-dom", "module.js")
    )
    const historyPackageDir = dirname(
        dirname(resolveEntry("prosemirror-history"))
    )
    const requireFromHistory = createRequire(
        join(historyPackageDir, "package.json")
    )
    const ropeSequenceEntry = requireFromHistory.resolve("rope-sequence")
    mkdirSync(join(output, "vendor", "rope-sequence"), {recursive: true})
    cpSync(
        join(dirname(ropeSequenceEntry), "index.js"),
        join(output, "vendor", "rope-sequence", "index.js")
    )
    const dataTablesEntry = requireFromRoot.resolve("simple-datatables")
    mkdirSync(join(output, "vendor", "simple-datatables"), {
        recursive: true
    })
    cpSync(
        join(dirname(dataTablesEntry), "module.js"),
        join(output, "vendor", "simple-datatables", "module.js")
    )
    return output
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
    console.log(`Staged demo site in ${stagePages(process.argv[2])}`)
}
