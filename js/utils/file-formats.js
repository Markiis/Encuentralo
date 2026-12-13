// Formatos admitidos: clasificación por extensión, no verificación del contenido.
export const fileFormats = [
    { id: "pdf", label: "PDF", badge: "PDF", extensions: "pdf" },
    { id: "image", label: "Imágenes", badge: "IMG", extensions: "jpg jpeg png webp gif bmp" },
    { id: "word", label: "Word", badge: "DOC", extensions: "doc docx rtf odt" },
    { id: "sheet", label: "Hojas de cálculo", badge: "XLS", extensions: "xls xlsx ods" },
    { id: "slides", label: "Presentaciones", badge: "PPT", extensions: "ppt pptx odp" },
    { id: "text", label: "Texto", badge: "TXT", extensions: "txt md" },
    { id: "data", label: "Datos", badge: "DATA", extensions: "csv json xml" },
    { id: "archive", label: "Comprimidos", badge: "ZIP", extensions: "zip rar 7z" },
    { id: "audio", label: "Audio", badge: "AUD", extensions: "mp3 wav ogg m4a" },
    { id: "video", label: "Vídeo", badge: "VID", extensions: "mp4 webm mov" },
    { id: "mail", label: "Correo", badge: "MAIL", extensions: "eml msg" },
];

export function formatForName(name) {
    const extension = String(name)
        .toLowerCase()
        .match(/\.([^.]+)$/)?.[1];
    return fileFormats.find((format) => format.extensions.split(" ").includes(extension));
}

export function documentFormat(documentData) {
    return (
        formatForName(documentData.fileName) ||
        fileFormats.find(
            (format) =>
                format.id ===
                (documentData.fileType === "application/pdf"
                    ? "pdf"
                    : documentData.fileType?.startsWith("image/")
                      ? "image"
                      : "other"),
        ) || { id: "other", label: "Otros", badge: "DOC" }
    );
}

export const acceptedExtensions = fileFormats
    .flatMap((format) => format.extensions.split(" ").map((extension) => "." + extension))
    .join(",");
