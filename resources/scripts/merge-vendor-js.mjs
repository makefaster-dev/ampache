// Heresy: build step that concatenates the parser-blocking vendor scripts into one file,
// Heresy: so boot-time request count stops dominating first paint on HTTP/1.1.
// Heresy: the list must stay in the same order as Gui/Asset/ScriptsView::LIBRARIES.
import { readFileSync, writeFileSync, mkdirSync, statSync, utimesSync } from "node:fs";

// Heresy: only the widget modules the app calls (dialog, sortable, autocomplete) and their
// Heresy: dependencies ride along, instead of the full widget library distribution
const UI_MODULES = [
    "version", "widget", "position", "data", "disable-selection", "focusable",
    "form-reset-mixin", "jquery-patch", "keycode", "labels", "plugin", "scroll-parent",
    "safe-active-element", "safe-blur", "tabbable", "unique-id",
    "widgets/mouse", "widgets/draggable", "widgets/resizable", "widgets/checkboxradio",
    "widgets/controlgroup", "widgets/button", "widgets/dialog", "widgets/sortable",
    "widgets/menu", "widgets/autocomplete",
].map((name) => `node_modules/jquery-ui/ui/${name}.js`);

const SOURCES = [
    "public/lib/components/jquery/jquery.min.js",
    ...UI_MODULES,
    "public/lib/modules/prettyphoto/js/jquery.prettyPhoto.min.js",
    "public/lib/components/tag-it/js/tag-it.min.js",
    "public/lib/components/js-cookie/js.cookie.js",
    "public/lib/components/jscroll/jquery.jscroll.min.js",
    "public/lib/components/filepond/filepond.min.js",
    "public/lib/components/jquery-contextmenu/jquery.contextMenu.js",
];

const { minify } = await import("uglify-js");

const bundle = SOURCES
    .map((path) => {
        const source = readFileSync(path, "utf8");
        // Heresy: sources that ship unminified get minified here; .min files pass through untouched
        if (/\.min\.js$/.test(path)) {
            return source;
        }
        const result = minify(source);
        if (result.error) {
            throw new Error(`minify failed for ${path}: ${result.error}`);
        }
        return result.code;
    })
    // Heresy: the joining semicolon protects against missing trailing semicolons between files
    .join("\n;\n");

mkdirSync("public/dist", { recursive: true });
writeFileSync("public/dist/vendor.js", bundle);
// Heresy: the bundle carries the newest source mtime, so its cache-busting version and
// Heresy: freshness heuristics track the sources instead of the build wall clock
const newest = Math.max(...SOURCES.map((path) => statSync(path).mtime.getTime()));
utimesSync("public/dist/vendor.js", new Date(newest), new Date(newest));
console.log(`merged ${SOURCES.length} vendor scripts into public/dist/vendor.js (${(bundle.length / 1024).toFixed(1)}KB)`);
