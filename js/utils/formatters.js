const units = ["B", "KB", "MB", "GB", "TB"];

function formatFileSize(bytes) {
    let value = bytes,
        unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit++;
    }
    return value.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " " + units[unit];
}

// Formatear fecha
function formatDocumentDate(date) {
    return new Date(date).toLocaleDateString("es-ES", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

export { formatFileSize, formatDocumentDate };
