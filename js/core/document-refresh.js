let refreshHandler;

export function registerDocumentRefresh(handler) {
    refreshHandler = handler;
}

export async function refreshDocuments() {
    if (!refreshHandler) {
        throw new Error("Actualización de documentos no inicializada.");
    }

    await refreshHandler();
}
