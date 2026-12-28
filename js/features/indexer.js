import { EncuentraloDB } from "../core/database.js";
import { sharedState, settingsOperationBusy } from "../core/state.js";
import { documentFormat } from "../utils/file-formats.js";
import { loadZipLibrary } from "../utils/backup-zip.js";
import { isOfficeDocument, officeText } from "../utils/office-text.js";
import { loadPdfLibrary, pdfOptions } from "./pdf-viewer.js";
import { paintThumbnail } from "./thumbnails.js";
import { recognize, stopOcr, OcrUnavailable } from "./ocr.js";

const textLimit = 200000;
// Al subirla, los documentos ya guardados se vuelven a analizar.
const indexVersion = 3;
const ocrPages = 10;
const ocrWidth = 1700;
const ocrSide = 2500;
const thumbWidth = 360;
const attempted = new Set();
let running = false;

const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.8));

function createCanvas(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
}

async function renderPage(page, width, maxHeight) {
    const scale = width / page.getViewport({ scale: 1 }).width;
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(viewport.width, Math.min(viewport.height, maxHeight));
    // "print" no depende de requestAnimationFrame: avanza con la pestaña oculta.
    await page.render({ canvasContext: canvas.getContext("2d"), viewport, intent: "print" })
        .promise;
    return canvas;
}

async function analyzePdf(file, save) {
    if (file.size > 40 * 1024 * 1024) return {};
    const library = await loadPdfLibrary();
    const task = library.getDocument(pdfOptions(await file.arrayBuffer()));
    try {
        const pdf = await task.promise;
        const thumbCanvas = await renderPage(await pdf.getPage(1), thumbWidth, thumbWidth * 2);
        await save({ thumb: await toBlob(thumbCanvas) });
        const pages = [];
        let length = 0;
        for (let n = 1; n <= Math.min(pdf.numPages, 200) && length < textLimit; n++) {
            const content = await (await pdf.getPage(n)).getTextContent();
            const text = content.items.map((item) => item.str || "").join(" ");
            pages.push(text);
            length += text.length;
        }
        const searchText = () => pages.join(" ").slice(0, textLimit).trim();
        await save({ searchText: searchText() });
        // Las páginas sin texto son escaneos: se leen por OCR.
        let scanned = 0;
        for (let i = 0; i < pages.length && scanned < ocrPages; i++) {
            if (pages[i].replace(/\s/g, "").length >= 20) continue;
            scanned++;
            const canvas = await renderPage(await pdf.getPage(i + 1), ocrWidth, ocrWidth * 2);
            pages[i] += " " + (await recognize(canvas));
        }
        return { searchText: searchText() };
    } finally {
        await task.destroy();
    }
}

function drawImage(bitmap, scale, maxHeight = Infinity) {
    const canvas = createCanvas(bitmap.width * scale, Math.min(bitmap.height * scale, maxHeight));
    const context = canvas.getContext("2d");
    // Fondo blanco: el texto negro sobre transparente no se podría leer.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, bitmap.height * scale);
    return canvas;
}

async function analyzeImage(file, save) {
    const bitmap = await createImageBitmap(file);
    try {
        const small = drawImage(bitmap, Math.min(1, thumbWidth / bitmap.width), thumbWidth * 2);
        await save({ thumb: await toBlob(small) });
        const scale = Math.min(1, ocrSide / Math.max(bitmap.width, bitmap.height));
        return { searchText: await recognize(drawImage(bitmap, scale)) };
    } finally {
        bitmap.close();
    }
}

async function analyze(documentData, save) {
    const { id } = documentFormat(documentData);
    const { file } = documentData;
    if (id === "pdf") return analyzePdf(file, save);
    if (id === "image") return analyzeImage(file, save);
    if (id === "text" || id === "data")
        return { searchText: (await file.slice(0, textLimit * 4).text()).slice(0, textLimit) };
    if (isOfficeDocument(documentData.fileName))
        return { searchText: await officeText(file, await loadZipLibrary(), textLimit) };
    return {};
}

const keyOf = (d) => `${d.id}:${d.updatedAt}:${d.fileSize}`;

// Guarda lo analizado y lo refleja en la lista. Falso si el documento ya cambió.
async function store(documentData, changes) {
    const { id, updatedAt } = documentData;
    if (!(await EncuentraloDB.patch(id, changes, updatedAt))) return false;
    // La lista puede haberse recargado mientras se analizaba.
    const current = sharedState.documents.find((d) => d.id === id);
    if (!current) return true;
    Object.assign(current, changes);
    if ("thumb" in changes)
        for (const element of document.querySelectorAll(`[data-thumb="${id}"]`))
            paintThumbnail(element, current);
    return true;
}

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
            const saved = {};
            const save = (partial) => store(pending, Object.assign(saved, partial));
            let result = {};
            try {
                result = await analyze(pending, save);
            } catch (error) {
                console.warn("No se pudo analizar un documento.", error);
                // Sin OCR (p. ej. sin conexión) se vuelve a intentar al abrir la aplicación.
                if (error instanceof OcrUnavailable) continue;
            }
            await store(pending, {
                searchText: "",
                thumb: null,
                ...saved,
                ...result,
                indexed: indexVersion,
            });
        }
    } catch (error) {
        console.warn("Indexación interrumpida.", error);
    } finally {
        running = false;
        stopOcr();
    }
}
