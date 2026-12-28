import { setIcon } from "../utils/icons.js";
import { sharedState } from "../core/state.js";
import { EncuentraloDB } from "../core/database.js";
import { refreshDocuments } from "../core/document-refresh.js";
import { toast } from "../utils/ui.js";

const previewFavoriteButton = document.getElementById("preview-favorite");
const pendingFavoriteChanges = new Set();

function updateFavoriteButton(button, isFavorite) {
    setIcon(button, "star");
    button.classList.toggle("is-favorite", isFavorite);
    button.setAttribute("aria-pressed", String(isFavorite));
    button.setAttribute("aria-label", "Favorito");
    button.title = isFavorite ? "Quitar de favoritos" : "Añadir a favoritos";
}

async function changeDocumentFavorite(documentData) {
    const { id } = documentData;
    if (pendingFavoriteChanges.has(id)) return;
    pendingFavoriteChanges.add(id);
    try {
        documentData.favorite = await EncuentraloDB.toggleFavorite(id);
        if (sharedState.currentPreviewDocument?.id === id) {
            sharedState.currentPreviewDocument.favorite = documentData.favorite;
            updateFavoriteButton(previewFavoriteButton, documentData.favorite);
        }
        await refreshDocuments();
    } catch (error) {
        console.error("Error al actualizar favorito:", error);
        toast("No se ha podido actualizar el favorito.");
    } finally {
        pendingFavoriteChanges.delete(id);
    }
}

function initializeFavorites() {
    previewFavoriteButton.addEventListener("click", async () => {
        if (sharedState.currentPreviewDocument)
            await changeDocumentFavorite(sharedState.currentPreviewDocument);
    });
}

export { initializeFavorites, updateFavoriteButton, changeDocumentFavorite };
