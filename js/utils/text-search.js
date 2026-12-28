export function normalizeSearch(value) {
    return String(value ?? "")
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLocaleLowerCase("es");
}

const BLOCK = 100;

// Fragmento del contenido alrededor de la primera coincidencia.
export function contentSnippet(text, words) {
    if (!text || !words.length) return "";
    const source = text.normalize("NFC");
    const normalized = normalizeSearch(source);
    const hit = words.map((word) => normalized.indexOf(word)).find((position) => position >= 0);
    if (hit === undefined) return "";
    // Posición en el original: se avanza por bloques y solo se afina en el último.
    let at = 0;
    let length = 0;
    while (at < source.length) {
        const next = length + normalizeSearch(source.slice(at, at + BLOCK)).length;
        if (next > hit) break;
        length = next;
        at += BLOCK;
    }
    for (const char of source.slice(at, at + BLOCK)) {
        length += normalizeSearch(char).length;
        if (length > hit) break;
        at += char.length;
    }
    const start = Math.max(0, at - 40);
    const end = Math.min(source.length, at + 80);
    return (
        (start ? "…" : "") +
        source.slice(start, end).replace(/\s+/g, " ").trim() +
        (end < source.length ? "…" : "")
    );
}
