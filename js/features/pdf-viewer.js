export async function loadPdfLibrary() {
    const library = await import("../../assets/vendor/pdfjs/pdf.mjs");
    library.GlobalWorkerOptions.workerSrc = new URL(
        "../../assets/vendor/pdfjs/pdf.worker.mjs",
        import.meta.url,
    ).href;
    return library;
}

export const pdfOptions = (data) => ({
    data,
    isEvalSupported: false,
    useWasm: false,
    maxImageSize: 16000000,
    enableXfa: false,
});

// Visor local: una página a la vez para limitar el consumo de memoria.
export function mountPdfViewer(container, file) {
    const root = document.createElement("div");
    root.className = "local-pdf-viewer";
    const toolbar = document.createElement("div");
    toolbar.className = "local-pdf-toolbar";
    const status = document.createElement("span");
    status.setAttribute("role", "status");
    status.textContent = "Cargando PDF…";
    const viewport = document.createElement("div");
    viewport.className = "local-pdf-viewport";
    viewport.tabIndex = 0;
    viewport.setAttribute("aria-label", "Página del documento PDF");
    const canvas = document.createElement("canvas");
    viewport.append(canvas);
    let pdf, loadingTask, renderTask;
    let disposed = false;
    let pageNumber = 1;
    let zoom = 1;
    let revision = 0;
    let queue = Promise.resolve();
    let timer;

    function button(label, title, action) {
        const element = document.createElement("button");
        element.type = "button";
        element.textContent = label;
        element.setAttribute("aria-label", title);
        element.disabled = true;
        element.addEventListener("click", action);
        return element;
    }

    const previous = button("‹", "Página anterior", () => {
        pageNumber--;
        requestRender();
    });
    const next = button("›", "Página siguiente", () => {
        pageNumber++;
        requestRender();
    });
    const minus = button("−", "Reducir zoom", () => {
        zoom = Math.max(1, zoom - 0.25);
        requestRender();
    });
    const plus = button("+", "Ampliar zoom", () => {
        zoom = Math.min(3, zoom + 0.25);
        requestRender();
    });
    toolbar.append(previous, status, next, minus, plus);
    root.append(toolbar, viewport);
    container.append(root);

    function requestRender() {
        if (!pdf || disposed) return;
        const token = ++revision;
        previous.disabled = pageNumber <= 1;
        next.disabled = pageNumber >= pdf.numPages;
        minus.disabled = zoom <= 1;
        plus.disabled = zoom >= 3;
        status.textContent = `${pageNumber} / ${pdf.numPages}`;
        renderTask?.cancel();
        queue = queue
            .catch((error) => console.warn("Error de renderizado:", error))
            .then(async () => {
                if (disposed || token !== revision) return;
                try {
                    const page = await pdf.getPage(pageNumber);
                    if (disposed || token !== revision) return;
                    const original = page.getViewport({ scale: 1 });
                    const width = Math.max(1, viewport.clientWidth - 16);
                    const view = page.getViewport({ scale: (width / original.width) * zoom });
                    const density = Math.min(
                        window.devicePixelRatio || 1,
                        2,
                        Math.sqrt(8000000 / (view.width * view.height)),
                    );
                    canvas.width = Math.max(1, Math.floor(view.width * density));
                    canvas.height = Math.max(1, Math.floor(view.height * density));
                    canvas.style.width = `${view.width}px`;
                    canvas.style.height = `${view.height}px`;
                    renderTask = page.render({
                        canvasContext: canvas.getContext("2d"),
                        viewport: view,
                        transform: [density, 0, 0, density, 0, 0],
                    });
                    await renderTask.promise;
                } catch (error) {
                    if (
                        !disposed &&
                        token === revision &&
                        error.name !== "RenderingCancelledException"
                    ) {
                        console.error("Error al renderizar PDF:", error);
                        status.textContent = "No se pudo mostrar la página.";
                    }
                } finally {
                    renderTask = null;
                }
            });
    }

    const observer = new ResizeObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(requestRender, 120);
    });
    observer.observe(viewport);

    async function load() {
        try {
            const library = await loadPdfLibrary();
            if (disposed) return;
            if (file.size > 64 * 1024 * 1024)
                throw new Error("PDF demasiado grande para vista previa.");
            const data = await file.arrayBuffer();
            if (disposed) return;
            loadingTask = library.getDocument(pdfOptions(data));
            pdf = await loadingTask.promise;
            if (!disposed) requestRender();
        } catch (error) {
            if (!disposed) {
                console.error("Error al abrir PDF:", error);
                status.textContent = "No se pudo abrir el PDF. Puedes descargarlo.";
            }
        }
    }
    load();
    return () => {
        disposed = true;
        clearTimeout(timer);
        observer.disconnect();
        renderTask?.cancel();
        loadingTask?.destroy().catch((error) => console.warn("Error al liberar PDF:", error));
    };
}
