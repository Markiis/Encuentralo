import { isSafeMime } from "./file-validation.js";
import { formatForName } from "./file-formats.js";
import { normalizeCategory } from "../core/database.js";
import { zipLimit } from "./backup-zip.js";
import { isValidDueDate } from "./due-dates.js";

export const backupLimits = Object.freeze({
    categories: 1000,
    documents: 10000,
    tags: 100,
    tagLength: 100,
    legacyBytes: 150 * 1024 * 1024,
});
const limit = backupLimits.legacyBytes;

const fail = () => {
    throw new Error("La copia contiene datos inválidos o incompatibles.");
};
const str = (v, max) => typeof v === "string" && v.length <= max;
function decode(encoded, size) {
    if (!Number.isSafeInteger(size) || size < 0 || size > limit) fail();
    if (encoded.length !== 4 * Math.ceil(size / 3)) fail();
    if (/[^A-Za-z0-9+/=]/.test(encoded)) fail();
    const padding = (3 - (size % 3)) % 3;
    if (encoded.indexOf("=") !== (padding ? encoded.length - padding : -1)) fail();
    if (padding && !encoded.endsWith("=".repeat(padding))) fail();
    const parts = [];
    // Cada bloque termina en un límite de cuatro caracteres Base64.
    for (let offset = 0; offset < encoded.length; offset += 65536) {
        const block = encoded.slice(offset, offset + 65536);
        const binary = atob(block);
        if (btoa(binary) !== block) fail();
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        parts.push(bytes);
    }
    const blob = new Blob(parts);
    if (blob.size !== size) fail();
    return blob;
}
export function validateBackup(raw, binary = false) {
    if (
        raw?.format !== "encuentralo-backup" ||
        raw.version !== (binary ? 2 : 1) ||
        !Array.isArray(raw.categories) ||
        !Array.isArray(raw.documents) ||
        raw.categories.length > backupLimits.categories ||
        raw.documents.length > backupLimits.documents
    )
        fail();
    const ids = new Set(),
        names = new Set();
    const categories = raw.categories.map((c) => {
        if (
            !c ||
            typeof c !== "object" ||
            Array.isArray(c) ||
            !str(c.id, 200) ||
            !c.id ||
            !str(c.name, 40) ||
            !c.name.trim() ||
            !str(c.color, 7) ||
            !/^#[0-9a-f]{6}$/i.test(c.color) ||
            ids.has(c.id)
        )
            fail();
        const name = c.name.trim(),
            normalizedName = normalizeCategory(name);
        if (names.has(normalizedName)) fail();
        ids.add(c.id);
        names.add(normalizedName);
        return { id: c.id, name, color: c.color, normalizedName };
    });
    if (!categories.some((c) => c.id === "otros" && c.name === "Otros")) fail();
    let total = 0;
    const documents = raw.documents.map((d) => {
        if (!d || typeof d !== "object" || Array.isArray(d)) fail();
        if (d.updatedAt === undefined || d.updatedAt === null || d.updatedAt === "") {
            d = { ...d, updatedAt: d.createdAt };
        }
        if (
            !d ||
            typeof d !== "object" ||
            Array.isArray(d) ||
            !str(d.name, 100) ||
            !d.name.trim() ||
            !str(d.fileName, 4096) ||
            !d.fileName ||
            !str(d.fileType, 200) ||
            !formatForName(d.fileName) ||
            /[/\\]/.test(d.fileName) ||
            Array.from(d.fileName).some(
                (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
            ) ||
            !isSafeMime(d.fileName, d.fileType) ||
            !ids.has(d.categoryId) ||
            !Array.isArray(d.tags) ||
            d.tags.length > backupLimits.tags ||
            !d.tags.every((t) => str(t, backupLimits.tagLength) && t.trim()) ||
            !str(d.description, 500) ||
            (d.dueDate !== undefined && d.dueDate !== "" && !isValidDueDate(d.dueDate)) ||
            typeof d.favorite !== "boolean" ||
            !str(d.createdAt, 100) ||
            !str(d.updatedAt, 100) ||
            !Number.isFinite(Date.parse(d.createdAt)) ||
            !Number.isFinite(Date.parse(d.updatedAt)) ||
            (!binary && typeof d.encoded !== "string") ||
            !Number.isSafeInteger(d.fileSize) ||
            d.fileSize < 0 ||
            d.fileSize > zipLimit
        )
            fail();
        total += d.fileSize;
        if (total > (binary ? zipLimit : limit)) fail();
        const decoded = binary ? null : decode(d.encoded, d.fileSize);
        return {
            name: d.name,
            fileName: d.fileName,
            fileType: d.fileType,
            fileSize: d.fileSize,
            categoryId: d.categoryId,
            tags: d.tags,
            description: d.description,
            favorite: d.favorite,
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
            ...(d.dueDate && { dueDate: d.dueDate }),
            file: binary ? null : new Blob([decoded], { type: d.fileType }),
        };
    });
    return { categories, documents };
}
