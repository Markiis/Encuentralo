// Copias ZIP v2: entradas sin compresión para limitar el coste de restauración.
export const zipLimit = 2 * 1024 * 1024 * 1024;
const metadataLimit = 8 * 1024 * 1024;
const maxDocuments = 10000;
const pathFor = (index) => `documents/${index}.bin`;

let libraryPromise;

export function loadZipLibrary() {
    if (globalThis.zip) return Promise.resolve(globalThis.zip);
    if (!libraryPromise) {
        libraryPromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = new URL("../../assets/vendor/zipjs/zip.min.js", import.meta.url).href;
            script.onload = () => {
                if (globalThis.zip) resolve(globalThis.zip);
                else reject(new Error("Biblioteca ZIP no disponible."));
            };
            script.onerror = () => reject(new Error("No se pudo cargar la biblioteca ZIP local."));
            document.head.append(script);
        }).catch((error) => {
            libraryPromise = undefined;
            throw error;
        });
    }
    return libraryPromise;
}

export async function exportZip(data, progress) {
    const z = await loadZipLibrary();
    const documents = data.documents.map(({ file, ...meta }) => ({ ...meta, fileSize: file.size }));
    const manifest = new Blob([
        JSON.stringify({
            format: "encuentralo-backup",
            version: 2,
            exportedAt: new Date().toISOString(),
            categories: data.categories,
            documents,
        }),
    ]);
    if (
        documents.length > maxDocuments ||
        manifest.size > metadataLimit ||
        documents.reduce((sum, d) => sum + d.fileSize, manifest.size) > zipLimit
    )
        throw new Error("La colección supera los límites de la copia ZIP.");
    const writer = new z.ZipWriter(new z.BlobWriter("application/zip"), { useWebWorkers: false });
    await writer.add("manifest.json", new z.BlobReader(manifest), { level: 0 });
    for (let i = 0; i < documents.length; i++) {
        await writer.add(pathFor(i), new z.BlobReader(data.documents[i].file), { level: 0 });
        progress(i + 1, documents.length);
    }
    const result = await writer.close();
    if (result.size > zipLimit) throw new Error("La copia ZIP supera 2 GiB.");
    return result;
}

// ZIP corriente con los archivos originales, para descargar una selección.
export async function zipFiles(documents) {
    if (documents.reduce((sum, d) => sum + d.file.size, 0) > zipLimit)
        throw new Error("La selección supera 2 GiB.");
    const z = await loadZipLibrary();
    const writer = new z.ZipWriter(new z.BlobWriter("application/zip"), { useWebWorkers: false });
    const used = new Set();
    for (const { fileName, file } of documents) {
        const dot = fileName.lastIndexOf(".");
        let name = fileName;
        for (let n = 2; used.has(name.toLowerCase()); n++)
            name = `${fileName.slice(0, dot)} (${n})${fileName.slice(dot)}`;
        used.add(name.toLowerCase());
        await writer.add(name, new z.BlobReader(file), { level: 0 });
    }
    return writer.close();
}

export async function readZip(file, validate, progress) {
    if (file.size > zipLimit) throw new Error("La copia ZIP supera 2 GiB.");
    const z = await loadZipLibrary();
    const reader = new z.ZipReader(new z.BlobReader(file), { useWebWorkers: false });
    try {
        const entries = new Map();
        let total = 0;
        for await (const entry of reader.getEntriesGenerator()) {
            if (
                entries.size >= maxDocuments + 1 ||
                entry.directory ||
                entry.encrypted ||
                entries.has(entry.filename) ||
                !/^(manifest\.json|documents\/(0|[1-9]\d*)\.bin)$/.test(entry.filename) ||
                entry.compressionMethod !== 0 ||
                !Number.isSafeInteger(entry.uncompressedSize) ||
                entry.uncompressedSize < 0 ||
                entry.compressedSize !== entry.uncompressedSize
            )
                throw new Error("Entrada ZIP no admitida o inválida.");
            total += entry.uncompressedSize;
            if (total > zipLimit) throw new Error("La copia supera el límite de extracción.");
            entries.set(entry.filename, entry);
        }
        const manifest = entries.get("manifest.json");
        if (!manifest || manifest.uncompressedSize > metadataLimit)
            throw new Error("Manifiesto inválido.");
        const extract = async (entry) => {
            const blob = await entry.getData(new z.BlobWriter(), {
                checkSignature: true,
                useWebWorkers: false,
            });
            if (blob.size !== entry.uncompressedSize)
                throw new Error("Tamaño de entrada incorrecto.");
            return blob;
        };
        const raw = JSON.parse(await (await extract(manifest)).text());
        if (
            raw?.version !== 2 ||
            !Array.isArray(raw.documents) ||
            raw.documents.length + 1 !== entries.size
        )
            throw new Error("Manifiesto incompatible.");
        const data = validate(raw, true);
        for (let i = 0; i < data.documents.length; i++) {
            const d = data.documents[i];
            const entry = entries.get(pathFor(i));
            if (!entry || entry.uncompressedSize !== d.fileSize)
                throw new Error("Documento ausente o inválido.");
            d.file = new Blob([await extract(entry)], { type: d.fileType });
            progress(i + 1, data.documents.length);
        }
        return data;
    } finally {
        await reader.close();
    }
}

// Huella por bloques de tamaño fijo: evita cargar un vídeo completo en un ArrayBuffer.
export async function fingerprint(blob) {
    const hashes = [];
    for (let offset = 0; offset < blob.size; offset += 1024 * 1024) {
        const bytes = await blob.slice(offset, offset + 1024 * 1024).arrayBuffer();
        hashes.push(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
    }
    const digest = await crypto.subtle.digest("SHA-256", await new Blob(hashes).arrayBuffer());
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(
        "",
    );
}
