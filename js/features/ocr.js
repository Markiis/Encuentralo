// OCR local en español. El motor (unos 6 MB) solo se descarga cuando hace falta.
import { toast } from "../utils/ui.js";

const base = new URL("../../assets/vendor/tesseract", import.meta.url).href;
// Por debajo de esta confianza suele ser ruido de una foto sin texto.
const minConfidence = 40;
const loadTimeout = 120000;

let libraryPromise;
let workerPromise = null;
let announced = false;

export class OcrUnavailable extends Error {}

function loadLibrary() {
    libraryPromise ??= new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = base + "/tesseract.min.js";
        script.onload = () => resolve(globalThis.Tesseract);
        script.onerror = () => {
            libraryPromise = undefined;
            script.remove();
            reject(new Error("No se pudo cargar el OCR."));
        };
        document.head.append(script);
    });
    return libraryPromise;
}

async function createWorker() {
    const library = await loadLibrary();
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("El OCR no responde.")), loadTimeout);
    });
    const worker = library.createWorker("spa", 1, {
        workerPath: base + "/worker.min.js",
        corePath: base,
        langPath: base,
        workerBlobURL: false,
        cacheMethod: "none",
        errorHandler: (error) => console.warn("OCR:", error),
    });
    try {
        return await Promise.race([worker, timeout]);
    } finally {
        clearTimeout(timer);
    }
}

export async function recognize(canvas) {
    let worker;
    try {
        workerPromise ??= createWorker();
        worker = await workerPromise;
    } catch (error) {
        workerPromise = null;
        throw new OcrUnavailable(String(error?.message || error));
    }
    if (!announced) {
        announced = true;
        toast("Leyendo el texto de imágenes y escaneados. Puedes seguir trabajando.");
    }
    const { data } = await worker.recognize(canvas);
    return data.confidence >= minConfidence ? data.text.replace(/\s+/g, " ").trim() : "";
}

// Libera la memoria del motor cuando no queda nada por leer.
export function stopOcr() {
    const current = workerPromise;
    workerPromise = null;
    current?.then((worker) => worker.terminate()).catch(() => {});
}
