import { documentFormat } from "../utils/file-formats.js";

const cache = new Map();

// Miniatura si ya está indexada; si no, la sigla del formato.
export function paintThumbnail(element, documentData) {
    const format = documentFormat(documentData);
    element.className = "doc-thumb " + format.id;
    if (!(documentData.thumb instanceof Blob)) {
        element.textContent = format.badge;
        return;
    }
    const key = documentData.updatedAt + ":" + documentData.thumb.size;
    let entry = cache.get(documentData.id);
    if (entry?.key !== key) {
        if (entry) URL.revokeObjectURL(entry.url);
        entry = { key, url: URL.createObjectURL(documentData.thumb) };
        cache.set(documentData.id, entry);
    }
    const image = document.createElement("img");
    image.alt = "";
    image.loading = "lazy";
    image.src = entry.url;
    element.replaceChildren(image);
}

export function releaseThumbnails(documents) {
    const alive = new Set(documents.map((d) => d.id));
    for (const [id, entry] of cache)
        if (!alive.has(id)) {
            URL.revokeObjectURL(entry.url);
            cache.delete(id);
        }
}
