import { formatForName } from "./file-formats.js";

const mime = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    bmp: "image/bmp image/x-ms-bmp",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    rtf: "application/rtf text/rtf",
    odt: "application/vnd.oasis.opendocument.text",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ods: "application/vnd.oasis.opendocument.spreadsheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    odp: "application/vnd.oasis.opendocument.presentation",
    txt: "text/plain",
    md: "text/plain text/markdown text/x-markdown",
    csv: "text/plain text/csv application/csv application/vnd.ms-excel",
    json: "text/plain application/json",
    xml: "text/plain application/xml text/xml",
    zip: "application/zip application/x-zip-compressed",
    rar: "application/vnd.rar application/x-rar-compressed",
    "7z": "application/x-7z-compressed",
    mp3: "audio/mpeg audio/mp3",
    wav: "audio/wav audio/x-wav audio/wave audio/vnd.wave",
    ogg: "audio/ogg application/ogg",
    m4a: "audio/mp4 audio/x-m4a audio/m4a",
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    eml: "message/rfc822 text/plain",
    msg: "application/vnd.ms-outlook",
};
const extension = (name) => name.split(".").pop().toLowerCase();
export function isSafeMime(name, type) {
    return (
        typeof name === "string" &&
        Boolean(formatForName(name)) &&
        typeof type === "string" &&
        (!type ||
            type === "application/octet-stream" ||
            mime[extension(name)]?.split(" ").includes(type.toLowerCase()))
    );
}
export async function validateFile(file, name, type) {
    if (
        !(file instanceof Blob) ||
        !isSafeMime(name, type) ||
        /[/\\]/.test(name) ||
        Array.from(name).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
    )
        throw new Error("Nombre, extensión o tipo de archivo no admitido.");
    if (file.size > 512 * 1024 * 1024) throw new Error("El archivo supera 512 MiB.");
    const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    const at = (offset, ...signature) => signature.every((v, i) => bytes[offset + i] === v);
    const ascii = (offset, value) => at(offset, ...Array.from(value, (c) => c.charCodeAt(0)));
    const zip = at(0, 80, 75, 3, 4) || at(0, 80, 75, 5, 6);
    const ole = at(0, 208, 207, 17, 224, 161, 177, 26, 225);
    const ext = extension(name);
    const checks = {
        pdf: ascii(0, "%PDF-"),
        jpg: at(0, 255, 216, 255),
        jpeg: at(0, 255, 216, 255),
        png: at(0, 137, 80, 78, 71, 13, 10, 26, 10),
        gif: ascii(0, "GIF87a") || ascii(0, "GIF89a"),
        bmp: ascii(0, "BM"),
        webp: ascii(0, "RIFF") && ascii(8, "WEBP"),
        doc: ole,
        xls: ole,
        ppt: ole,
        msg: ole,
        docx: zip,
        xlsx: zip,
        pptx: zip,
        odt: zip,
        ods: zip,
        odp: zip,
        zip,
        rar: at(0, 82, 97, 114, 33, 26, 7),
        "7z": at(0, 55, 122, 188, 175, 39, 28),
        rtf: ascii(0, "{\\rtf"),
        wav: ascii(0, "RIFF") && ascii(8, "WAVE"),
        ogg: ascii(0, "OggS"),
        mp3: ascii(0, "ID3") || (bytes[0] === 255 && (bytes[1] & 224) === 224),
        mp4: ascii(4, "ftyp"),
        m4a: ascii(4, "ftyp"),
        mov: ascii(4, "ftyp") || ascii(4, "moov") || ascii(4, "mdat") || ascii(4, "wide"),
        webm: at(0, 26, 69, 223, 163),
    };
    if (Object.hasOwn(checks, ext) && !checks[ext])
        throw new Error("La firma del archivo no coincide con su extensión.");
}
