export function normalizeSearch(value) {
    return String(value ?? "")
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLocaleLowerCase("es");
}

// Fragmento del contenido alrededor de la primera coincidencia.
export function contentSnippet(text, words) {
    if (!text || !words.length) return "";
    const chars = [...text.normalize("NFC")];
    let normalized = "";
    const origin = [];
    chars.forEach((char, index) => {
        const part = normalizeSearch(char);
        for (let i = 0; i < part.length; i++) origin.push(index);
        normalized += part;
    });
    const hit = words.map((word) => normalized.indexOf(word)).find((position) => position >= 0);
    if (hit === undefined) return "";
    const start = Math.max(0, origin[hit] - 40);
    const end = Math.min(chars.length, origin[hit] + 80);
    return (
        (start ? "…" : "") +
        chars.slice(start, end).join("").replace(/\s+/g, " ").trim() +
        (end < chars.length ? "…" : "")
    );
}
