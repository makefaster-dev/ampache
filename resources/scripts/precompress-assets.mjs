// Heresy: build step that writes .br and .gz siblings next to static text assets
// Heresy: so the web server can serve precompressed bytes instead of compressing per request.
import { readdirSync, readFileSync, writeFileSync, statSync, utimesSync } from "node:fs";
import { join, extname } from "node:path";
import { brotliCompressSync, gzipSync, constants } from "node:zlib";

const ROOTS = ["public/lib", "public/templates", "public/themes", "public/dist"];
const EXTENSIONS = new Set([".css", ".js", ".svg", ".json", ".mjs"]);
const MIN_BYTES = 512;

let files = 0;
let saved = 0;

function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
            walk(path);
            continue;
        }
        if (!EXTENSIONS.has(extname(entry.name))) {
            continue;
        }
        const source = readFileSync(path);
        if (source.length < MIN_BYTES) {
            continue;
        }
        const br = brotliCompressSync(source, {
            params: {
                [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
                [constants.BROTLI_PARAM_SIZE_HINT]: source.length,
            },
        });
        const gz = gzipSync(source, { level: constants.Z_BEST_COMPRESSION });
        // Heresy: only keep siblings that actually shrink the payload; siblings keep the
        // Heresy: source mtime so validators and heuristic freshness match the original
        const { atime, mtime } = statSync(path);
        if (br.length < source.length) {
            writeFileSync(`${path}.br`, br);
            utimesSync(`${path}.br`, atime, mtime);
        }
        if (gz.length < source.length) {
            writeFileSync(`${path}.gz`, gz);
            utimesSync(`${path}.gz`, atime, mtime);
        }
        files++;
        saved += source.length - Math.min(br.length, source.length);
    }
}

for (const root of ROOTS) {
    try {
        statSync(root);
    } catch {
        continue;
    }
    walk(root);
}

console.log(`precompressed ${files} assets (${(saved / 1024).toFixed(1)}KB saved vs identity via brotli)`);
