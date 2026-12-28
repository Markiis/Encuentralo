// Texto de documentos Office y OpenDocument: son archivos ZIP con XML dentro.
const PARTS =
    /^(word\/(document|footnotes|endnotes|header\d+|footer\d+)\.xml|xl\/sharedStrings\.xml|ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml|content\.xml)$/;
// Tope de XML descomprimido: un archivo pequeño puede expandirse sin límite.
const MAX_XML = 20 * 1024 * 1024;
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export const isOfficeDocument = (name) => /\.(docx|xlsx|pptx|odt|ods|odp)$/i.test(name);

function decodeEntity(all, code) {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? all;
    const point = Number(code[1].toLowerCase() === "x" ? "0" + code.slice(1) : code.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : all;
}

export function xmlToText(xml) {
    return (
        xml
            // Solo párrafos, celdas y saltos separan palabras: Word parte una palabra en trozos.
            .replace(
                /<\/(w:p|a:p|text:p|text:h|si|table:table-cell)>|<(w:tab|w:br|text:tab|text:s|text:line-break)\b[^>]*>/g,
                " ",
            )
            .replace(/<[^>]*>/g, "")
            .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, decodeEntity)
            .replace(/\s+/g, " ")
            .trim()
    );
}

export async function officeText(file, zip, limit) {
    const reader = new zip.ZipReader(new zip.BlobReader(file), { useWebWorkers: false });
    try {
        const entries = (await reader.getEntries())
            .filter((entry) => PARTS.test(entry.filename))
            .sort((a, b) => a.filename.localeCompare(b.filename, "es", { numeric: true }));
        let text = "";
        let budget = MAX_XML;
        for (const entry of entries) {
            if (text.length >= limit) break;
            const chunks = [];
            const sink = new WritableStream({
                write(chunk) {
                    budget -= chunk.length;
                    if (budget < 0) throw new Error("Documento demasiado grande para analizar.");
                    chunks.push(chunk);
                },
            });
            await entry.getData(sink, { useWebWorkers: false });
            text += xmlToText(await new Blob(chunks).text()) + " ";
        }
        return text.slice(0, limit).trim();
    } finally {
        await reader.close();
    }
}
