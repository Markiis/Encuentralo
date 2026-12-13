import { formatFileSize } from "../utils/formatters.js";
import { EncuentraloDB } from "../core/database.js";
import { refreshDocuments } from "../core/document-refresh.js";

const deleteDialog = document.getElementById("delete-dialog");

const deleteDocumentName = document.getElementById("delete-document-name");

const deleteDocumentMeta = document.getElementById("delete-document-meta");

const cancelDeleteButton = document.getElementById("cancel-delete");

const confirmDeleteButton = document.getElementById("confirm-delete");

const deleteMessage = document.getElementById("delete-message");

let documentToDelete = null;

let isDeletingDocument = false;

// Abrir confirmación

function openDeleteDialog(documentData) {
    documentToDelete = documentData;

    deleteMessage.textContent = "";

    deleteDocumentName.textContent = documentData.name;

    deleteDocumentMeta.textContent =
        documentData.category + " · " + formatFileSize(documentData.fileSize);

    deleteDialog.showModal();

    cancelDeleteButton.focus();
}

// Cancelar eliminación

function closeDeleteDialog() {
    if (isDeletingDocument) {
        return;
    }

    deleteDialog.close();
}

cancelDeleteButton.addEventListener("click", closeDeleteDialog);

deleteDialog.addEventListener("cancel", (event) => {
    if (isDeletingDocument) {
        event.preventDefault();
    }
});

deleteDialog.addEventListener("close", () => {
    documentToDelete = null;

    deleteMessage.textContent = "";
});

// Confirmar eliminación

confirmDeleteButton.addEventListener("click", async () => {
    if (!documentToDelete || isDeletingDocument) {
        return;
    }

    try {
        isDeletingDocument = true;

        confirmDeleteButton.disabled = true;
        cancelDeleteButton.disabled = true;

        confirmDeleteButton.textContent = "Eliminando...";

        await EncuentraloDB.remove(documentToDelete.id);

        deleteDialog.close();

        await refreshDocuments();
    } catch (error) {
        console.error("Error al eliminar documento:", error);

        deleteMessage.textContent = "No se ha podido eliminar el documento.";
    } finally {
        isDeletingDocument = false;

        confirmDeleteButton.disabled = false;
        cancelDeleteButton.disabled = false;

        confirmDeleteButton.textContent = "Eliminar documento";
    }
});

export { openDeleteDialog };
