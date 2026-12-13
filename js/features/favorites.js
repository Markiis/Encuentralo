import { setIcon } from "../utils/icons.js";
import { sharedState } from "../core/state.js";
import { previewFavoriteButton } from "./preview-controls.js";
import { EncuentraloDB } from "../core/database.js";
import { refreshDocuments } from "../core/document-refresh.js";

const pendingFavoriteChanges = new Set();

// Actualizar aspecto de una estrella

function updateFavoriteButton(button, isFavorite) {
    setIcon(button, "star");

    button.classList.toggle("is-favorite", isFavorite);

    button.setAttribute("aria-pressed", String(isFavorite));

    button.setAttribute("aria-label", "Favorito");

    button.title = isFavorite ? "Quitar de favoritos" : "Añadir a favoritos";
}

// Cambiar estado de favorito

async function changeDocumentFavorite(documentData) {
    const id = documentData.id;

    if (pendingFavoriteChanges.has(id)) {
        return;
    }

    const favoriteButtons = document.querySelectorAll(`[data-favorite-id="${id}"]`);

    const favoriteActions = document.querySelectorAll(`[data-favorite-action-id="${id}"]`);

    try {
        pendingFavoriteChanges.add(id);

        favoriteButtons.forEach((button) => {
            button.disabled = true;
        });

        favoriteActions.forEach((button) => {
            button.disabled = true;
        });

        if (sharedState.currentPreviewDocument?.id === id) {
            previewFavoriteButton.disabled = true;
        }

        // Guardar cambio en IndexedDB

        const newFavoriteState = await EncuentraloDB.toggleFavorite(id);

        documentData.favorite = newFavoriteState;

        // Actualizar vista previa si está abierta

        if (sharedState.currentPreviewDocument?.id === id) {
            sharedState.currentPreviewDocument.favorite = newFavoriteState;

            updateFavoriteButton(previewFavoriteButton, newFavoriteState);
        }

        // Actualizar listado y estadísticas

        await refreshDocuments();
    } catch (error) {
        console.error("Error al actualizar favorito:", error);

        alert("No se ha podido actualizar el favorito.");
    } finally {
        pendingFavoriteChanges.delete(id);

        favoriteButtons.forEach((button) => {
            button.disabled = false;
        });

        favoriteActions.forEach((button) => {
            button.disabled = false;
        });

        if (sharedState.currentPreviewDocument?.id === id) {
            previewFavoriteButton.disabled = false;
        }
    }
}

// Cambiar favorito desde la vista previa

function initializeFavorites() {
    previewFavoriteButton.addEventListener("click", async () => {
        if (!sharedState.currentPreviewDocument) {
            return;
        }

        await changeDocumentFavorite(sharedState.currentPreviewDocument);
    });
}

export {
    initializeFavorites,
    updateFavoriteButton,
    pendingFavoriteChanges,
    changeDocumentFavorite,
};
