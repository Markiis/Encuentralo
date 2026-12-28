import { EncuentraloDB } from "../core/database.js";
import { sharedState, settingsOperationBusy } from "../core/state.js";
import { documentFormat } from "../utils/file-formats.js";
import { loadZipLibrary } from "../utils/backup-zip.js";
import { isOfficeDocument, officeText } from "../utils/office-text.js";
import { loadPdfLibrary, pdfOptions } from "./pdf-viewer.js";
import { paintThumbnail } from "./thumbnails.js";

const textLimit = 200000;
// Al subirla, los documentos ya guardados se vuelven a analizar.
const indexVersion = 2;
const thumbWidth = 360;
const attempted = new Set();
let running = false;

const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.8));

async function analyzePdf(file) {
    if (file.size > 40 * 1024 * 1024) return {};
    const library = await loadPdfLibrary();
    const task = library.getDocument(pdfOptions(await file.arrayBuffer()));
    try {
        const pdf = await task.promise;
        const first = await pdf.getPage(1);
        const base = first.getViewport({ scale: 1 });
        const viewport = first.getViewport({ scale: thumbWidth / base.width });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.min(Math.floor(viewport.height), thumbWidth * 2);
        // "print" no depende de requestAnimationFrame: avanza con la pestaña oculta.
        await first.render({
            canvasContext: canvas.getContext("2d"),
            viewport,
            intent: "print",
        }).promise;
        const thumb = await toBlob(canvas);
        let searchText = "";
        for (let n = 1; n <= Math.min(pdf.numPages, 200) && searchText.length < textLimit; n++) {
            const content = await (await pdf.getPage(n)).getTextContent();
            searchText += content.items.map((item) => item.str || "").join(" ") + " ";
        }
        return { thumb, searchText: searchText.slice(0, textLimit).trim() };
    } finally {
        await task.destroy();
    }
}

async function analyzeImage(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, thumbWidth / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.min(thumbWidth * 2, Math.round(bitmap.height * scale)));
    canvas
        .getContext("2d")
        .drawImage(bitmap, 0, 0, canvas.width, Math.round(bitmap.height * scale));
    bitmap.close();
    return { thumb: await toBlob(canvas) };
}

async function analyze(documentData) {
    const { id } = documentFormat(documentData);
    const { file } = documentData;
    if (id === "pdf") return analyzePdf(file);
    if (id === "image") return analyzeImage(file);
    if (id === "text" || id === "data")
        return { searchText: (await file.slice(0, textLimit * 4).text()).slice(0, textLimit) };
    if (isOfficeDocument(documentData.fileName))
        return { searchText: await officeText(file, await loadZipLibrary(), textLimit) };
    return {};
}

const keyOf = (d) => `${d.id}:${d.updatedAt}:${d.fileSize}`;

// Extrae texto y miniatura de los documentos pendientes, de uno en uno.
export async function scheduleIndexing() {
    if (running) return;
    running = true;
    try {
        let pending;
        while (
            !settingsOperationBusy() &&
            (pending = sharedState.documents.find(
                (d) => d.indexed !== indexVersion && !d.deletedAt && !attempted.has(keyOf(d)),
            ))
        ) {
            attempted.add(keyOf(pending));
            let result = {};
            try {
                result = await analyze(pending);
            } catch (error) {
                console.warn("No se pudo analizar un documento.", error);
            }
            const changes = { searchText: "", thumb: null, ...result, indexed: indexVersion };
            if (!(await EncuentraloDB.patch(pending.id, changes, pending.updatedAt))) continue;
            // La lista puede haberse recargado mientras se analizaba.
            const current = sharedState.documents.find((d) => d.id === pending.id);
            if (!current) continue;
            Object.assign(current, changes);
            for (const element of document.querySelectorAll(`[data-thumb="${current.id}"]`))
                paintThumbnail(element, current);
        }
    } catch (error) {
        console.warn("Indexación interrumpida.", error);
    } finally {
        running = false;
    }
}
