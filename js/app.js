import { registerDocumentRefresh } from "./core/document-refresh.js";
import { initializeNavigation } from "./core/navigation.js";
import { EncuentraloDB } from "./core/database.js";
import { settingsOperationBusy } from "./core/state.js";
import { initializeDocuments, loadDocuments, showRoute } from "./features/documents.js";
import "./features/backup.js";
import { initializeFavorites } from "./features/favorites.js";
import { initializeSettings } from "./features/settings.js";
import { initializeCategories, refreshCategories } from "./features/categories.js";
import { initializeDocumentForm } from "./features/document-form.js";
import "./core/pwa.js";

async function start() {
    registerDocumentRefresh(loadDocuments);
    initializeSettings();
    initializeFavorites();
    initializeDocumentForm();
    initializeDocuments();
    try {
        await initializeCategories();
        await EncuentraloDB.purgeTrash();
    } catch (error) {
        console.error("Error al preparar los datos:", error);
    }
    initializeNavigation(showRoute);
    // Al volver a la pestaña se muestran los cambios hechos en otras.
    document.addEventListener("visibilitychange", async () => {
        if (document.hidden || settingsOperationBusy()) return;
        await refreshCategories();
        await loadDocuments();
    });
}
start();
