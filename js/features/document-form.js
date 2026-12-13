import { validateFile } from "../utils/file-validation.js";
import { acceptedExtensions, formatForName } from "../utils/file-formats.js";
import { currentView, currentCategory } from "../core/navigation.js";
import { formatFileSize } from "../utils/formatters.js";
import { categoryName } from "./categories.js";
import { EncuentraloDB } from "../core/database.js";
import { refreshDocuments } from "../core/document-refresh.js";

const documentDialog = document.getElementById("document-dialog");
const documentForm = document.getElementById("document-form");

const addDocumentButton = document.getElementById("add-document-button");
const addFirstDocumentButton = document.getElementById("add-first-document-button");

const closeDialogButton = document.getElementById("close-dialog");
const cancelDialogButton = document.getElementById("cancel-dialog");

const fileInput = document.getElementById("document-file");
fileInput.accept = acceptedExtensions;
const nameInput = document.getElementById("document-name");
const categoryInput = document.getElementById("document-category");
const tagsInput = document.getElementById("document-tags");
const descriptionInput = document.getElementById("document-description");

const saveButton = document.getElementById("save-document-button");
const formMessage = document.getElementById("form-message");

const formTitle = document.getElementById("document-form-title");
const formSubtitle = document.getElementById("document-form-subtitle");
const fileHelp = document.getElementById("document-file-help");

const currentFile = document.getElementById("current-file");
const currentFileName = document.getElementById("current-file-name");
const currentFileSize = document.getElementById("current-file-size");

let editingDocument = null;
let isSavingDocument = false;

// Abrir formulario para añadir

function openDocumentDialog() {
    editingDocument = null;

    documentForm.reset();
    formMessage.textContent = "";

    formTitle.textContent = "Añadir documento";

    formSubtitle.textContent = "Guarda y organiza un nuevo documento.";

    fileHelp.textContent =
        "PDF, imágenes, Office, texto, datos, comprimidos, audio, vídeo y correo.";

    saveButton.textContent = "Guardar documento";

    fileInput.required = true;

    currentFile.hidden = true;

    // Seleccionar la categoría que estamos visitando

    if (currentView === "category") {
        categoryInput.value = currentCategory;
    }

    documentDialog.showModal();
}

addDocumentButton.addEventListener("click", openDocumentDialog);
addFirstDocumentButton.addEventListener("click", openDocumentDialog);

// Abrir formulario para editar

function openEditDocumentDialog(documentData) {
    editingDocument = documentData;

    documentForm.reset();
    formMessage.textContent = "";

    formTitle.textContent = "Editar documento";

    formSubtitle.textContent = "Modifica la información de tu documento.";

    saveButton.textContent = "Guardar cambios";

    fileInput.required = false;

    fileHelp.textContent = "Si no seleccionas otro archivo, se conservará el original.";

    currentFile.hidden = false;

    currentFileName.textContent = documentData.fileName;

    currentFileSize.textContent = formatFileSize(documentData.fileSize);

    nameInput.value = documentData.name;
    categoryInput.value = documentData.categoryId;

    tagsInput.value = (documentData.tags || []).join(", ");

    descriptionInput.value = documentData.description || "";

    documentDialog.showModal();
}

// Cerrar formulario

function closeDocumentDialog() {
    if (isSavingDocument) {
        return;
    }

    documentDialog.close();
}

closeDialogButton.addEventListener("click", closeDocumentDialog);
cancelDialogButton.addEventListener("click", closeDocumentDialog);

documentDialog.addEventListener("cancel", (event) => {
    if (isSavingDocument) {
        event.preventDefault();
    }
});

documentDialog.addEventListener("click", (event) => {
    if (event.target === documentDialog) {
        const rect = documentDialog.getBoundingClientRect();

        const isOutside =
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom;

        if (isOutside) {
            closeDocumentDialog();
        }
    }
});

// Rellenar nombre automáticamente

fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];

    if (file && !nameInput.value.trim()) {
        nameInput.value = file.name.replace(/\.[^/.]+$/, "");
    }
});

// Guardar documento nuevo o existente

documentForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (isSavingDocument) {
        return;
    }

    const isEditing = editingDocument !== null;

    const selectedFile = fileInput.files[0];

    const file = selectedFile || editingDocument?.file;

    const name = nameInput.value.trim();

    if (!file) {
        formMessage.textContent = "Selecciona un archivo.";

        return;
    }

    if (!name) {
        formMessage.textContent = "Introduce un nombre válido.";

        return;
    }

    if (selectedFile) {
        if (!formatForName(selectedFile.name)) {
            formMessage.textContent = "La extensión de este archivo no está admitida.";

            return;
        }
    }

    const documentData = {
        ...(isEditing ? editingDocument : {}),

        file: file,

        fileName: selectedFile ? selectedFile.name : editingDocument.fileName,

        fileType: selectedFile
            ? selectedFile.type || "application/octet-stream"
            : editingDocument.fileType,

        fileSize: file.size,

        name: name,

        categoryId: categoryInput.value,
        category: categoryName(categoryInput.value),

        tags: tagsInput.value
            .split(",")
            .map((tag) => tag.trim())
            .filter((tag) => tag.length > 0),

        description: descriptionInput.value.trim(),

        favorite: isEditing ? editingDocument.favorite : false,

        createdAt: isEditing ? editingDocument.createdAt : new Date().toISOString(),

        updatedAt: new Date().toISOString(),
    };

    try {
        isSavingDocument = true;

        saveButton.disabled = true;
        closeDialogButton.disabled = true;
        cancelDialogButton.disabled = true;

        saveButton.textContent = "Guardando...";

        if (selectedFile) await validateFile(file, documentData.fileName, documentData.fileType);
        if (documentData.tags.length > 100 || documentData.tags.some((tag) => tag.length > 100)) {
            throw new Error("Máximo 100 etiquetas de 100 caracteres.");
        }
        if (isEditing) {
            await EncuentraloDB.update(documentData);
        } else {
            await EncuentraloDB.save(documentData);
        }

        documentDialog.close();

        editingDocument = null;

        documentForm.reset();

        await refreshDocuments();
    } catch (error) {
        console.error("Error al guardar:", error);

        formMessage.textContent = error.message || "No se ha podido guardar el documento.";
    } finally {
        isSavingDocument = false;

        saveButton.disabled = false;
        closeDialogButton.disabled = false;
        cancelDialogButton.disabled = false;

        saveButton.textContent = isEditing ? "Guardar cambios" : "Guardar documento";
    }
});
// ==========================

export { categoryInput, openEditDocumentDialog };
