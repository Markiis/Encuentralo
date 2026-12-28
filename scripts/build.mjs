import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";
import wawoff2 from "wawoff2";

const root = fileURLToPath(new URL("../", import.meta.url));
const dist = join(root, "dist");
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
for (const name of ["assets", "index.html", "manifest.json"]) {
    await cp(join(root, name), join(dist, name), { recursive: true });
}
const css = await readFile(join(root, "css/styles.css"), "utf8");
const imports = [...css.matchAll(/@import\s+"\.\/([\w-]+\.css)";/g)];
if (
    !imports.length ||
    css
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/@import\s+"\.\/[\w-]+\.css";/g, "")
        .trim()
) {
    throw new Error("Revisar el punto de entrada CSS antes de compilar.");
}
const parts = await Promise.all(imports.map((m) => readFile(join(root, "css", m[1]), "utf8")));
if (parts.some((part) => /@import\b/.test(part)))
    throw new Error("Importación CSS anidada no admitida.");
await mkdir(join(dist, "css"));
// Conservar la fuente original en desarrollo y convertirla solo para producción.
const font = await readFile(join(root, "assets/fonts/dm-sans.ttf"));
const woff = Buffer.from(await wawoff2.compress(font));
if (woff.subarray(0, 4).toString() !== "wOF2") {
    throw new Error("La conversión WOFF2 no es válida.");
}
await writeFile(join(dist, "assets/fonts/dm-sans.woff2"), woff);
await rm(join(dist, "assets/fonts/dm-sans.ttf"));
const optimizedCss = await transform(
    parts.join("\n").replace('dm-sans.ttf") format("truetype")', 'dm-sans.woff2") format("woff2")'),
    { loader: "css", minify: true },
);
await writeFile(join(dist, "css/styles.css"), optimizedCss.code);

// El bundle queda a la misma profundidad que los módulos que usan import.meta.url.
// PDF.js permanece externo para conservar su carga diferida y su worker local.
await build({
    entryPoints: [join(root, "js/app.js")],
    outfile: join(dist, "js/core/app.bundle.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    minify: true,
    external: ["../../assets/vendor/pdfjs/pdf.mjs"],
    legalComments: "eof",
});
const html = await readFile(join(root, "index.html"), "utf8");
if (!html.includes('src="js/app.js"')) throw new Error("Punto de entrada HTML no encontrado.");
await writeFile(
    join(dist, "index.html"),
    html
        .replace('src="js/app.js"', 'src="js/core/app.bundle.js"')
        .replace(
            '<link rel="stylesheet" href="css/styles.css" />',
            '<link rel="stylesheet" href="css/styles.css" />\n        <link rel="preload" href="assets/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin />',
        ),
);
async function files(dir, prefix = "") {
    const result = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
        const path = prefix + entry.name;
        if (entry.isDirectory()) result.push(...(await files(join(dir, entry.name), path + "/")));
        else if (entry.isFile()) result.push(path);
    }
    return result.sort();
}
// El OCR no se precarga (ver sw.js).
const assets = (await files(dist)).filter(
    (path) => !/LICENSE|OFL\.txt$/.test(path) && !path.startsWith("assets/vendor/tesseract/"),
);
const hash = createHash("sha256");
for (const path of assets) hash.update(path).update(await readFile(join(dist, path)));
const sw = await readFile(join(root, "sw.js"), "utf8");
hash.update(sw);
const revision = hash.digest("hex").slice(0, 16);
await writeFile(
    join(dist, "sw.js"),
    sw
        .replace(/const CACHE = PREFIX \+ "[^"]+";/, `const CACHE = PREFIX + "${revision}";`)
        .replace(
            /const ASSETS = \[[\s\S]*?\];/,
            `const ASSETS = ${JSON.stringify(assets, null, 4)};`,
        ),
);
console.log(`Compilación lista: dist/ (${assets.length} recursos, revisión ${revision}).`);
