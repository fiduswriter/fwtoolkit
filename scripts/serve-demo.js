#!/usr/bin/env node
// Stage the demo site the same way it is deployed to git-pages and serve it
// locally for development. Usage: npm run demo [-- --port 8080]
import {spawn} from "node:child_process"
import {createServer} from "node:http"
import {createReadStream} from "node:fs"
import {stat} from "node:fs/promises"
import {extname, join, normalize} from "node:path"
import {fileURLToPath} from "node:url"
import {stagePages} from "./stage-pages.js"

const root = fileURLToPath(new URL("..", import.meta.url))

const MIME_TYPES = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".map": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".eot": "application/vnd.ms-fontobject",
    ".ogg": "audio/ogg",
    ".webmanifest": "application/manifest+json",
    ".gz": "application/gzip"
}

const parsePort = () => {
    const index = process.argv.indexOf("--port")
    const value =
        index !== -1 ? process.argv[index + 1] : (process.env.PORT ?? "8080")
    const port = Number.parseInt(value, 10)
    if (Number.isNaN(port) || port < 1 || port > 65535) {
        throw new Error(`Invalid port: ${value}`)
    }
    return port
}

const build = () =>
    new Promise((resolvePromise, rejectPromise) => {
        const child = spawn("npm", ["run", "build"], {
            stdio: "inherit",
            cwd: root,
            shell: process.platform === "win32"
        })
        child.on("close", code => {
            if (code === 0) {
                resolvePromise()
            } else {
                rejectPromise(
                    new Error(`npm run build failed with exit code ${code}`)
                )
            }
        })
    })

const serve = (directory, port) => {
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? "/", "http://localhost")
        const pathname = decodeURIComponent(url.pathname)
        let filePath = normalize(join(directory, pathname))
        if (!filePath.startsWith(directory)) {
            response.writeHead(403)
            response.end("Forbidden")
            return
        }
        stat(filePath)
            .then(stats => {
                if (stats.isDirectory()) {
                    filePath = join(filePath, "index.html")
                    return stat(filePath)
                }
                return stats
            })
            .then(stats => {
                if (!stats.isFile()) {
                    throw new Error("Not a file")
                }
                const type =
                    MIME_TYPES[extname(filePath).toLowerCase()] ??
                    "application/octet-stream"
                response.writeHead(200, {
                    "Content-Type": type,
                    "Cache-Control": "no-cache"
                })
                createReadStream(filePath).pipe(response)
            })
            .catch(() => {
                response.writeHead(404)
                response.end("Not found")
            })
    })
    server.listen(port, () => {
        console.log(`Demo server running at http://localhost:${port}/`)
        console.log("Press Ctrl+C to stop.")
    })
}

const main = async () => {
    if (!process.argv.includes("--no-build")) {
        await build()
    }
    const directory = stagePages()
    serve(directory, parsePort())
}

main().catch(error => {
    console.error(error.message)
    process.exit(1)
})
