import { mountTextPreview, mountMediaPreview } from "./media-preview.js";
import { documentFormat, formatForName } from "../utils/file-formats.js";
import { mountPdfViewer } from "./pdf-viewer.js";
import { sharedState } from "../core/state.js";
import { updateFavoriteButton } from "./favorites.js";
import { formatFileSize, formatDocumentDate } from "../utils/formatters.js";
import { dueInfo } from "../utils/due-dates.js";
import { createDocumentElement } from "../utils/dom.js";
import { paintThumbnail } from "./thumbnails.js";
import { openEditDocumentDialog } from "./document-form.js";
import { trashDocuments, restoreDocuments, deleteForever } from "./document-actions.js";

const previewDialog = document.getElementById("preview-dialog");
const previewContent = document.getElementById("preview-content");

const previewIcon = document.getElementById("preview-icon");
const previewName = document.getElementById("preview-name");
const previewSubtitle = document.getElementById("preview-subtitle");

const previewFilename = document.getElementById("preview-filename");
const previewCategory = document.getElementById("preview-category");
const previewSize = document.getElementById("preview-size");
const previewDate = document.getElementById("preview-date");
const previewTags = document.getElementById("preview-tags");
const previewDescription = document.getElementById("preview-description");
const previewDue = document.getElementById("preview-due");
const previewFavoriteButton = document.getElementById("preview-favorite");
const editButton = document.getElementById("preview-edit");
const deleteButton = document.getElementById("preview-delete");

const closePreviewButton = document.getElementById("close-preview");
const downloadDocument = document.getElementById("download-document");

const navigation = document.getElementById("preview-navigation");
const position = document.getElementById("preview-position");
const navigationButtons = Array.from(navigation.querySelectorAll("button"));
let previewDocuments = [];
let previewIndex = 0;

function updatePreviewNavigation() {
    navigation.hidden = previewDocuments.length < 2;
    position.textContent = `${previewIndex + 1} / ${previewDocuments.length}`;
    navigationButtons.forEach((button) => {
        const atEnd =
            button.dataset.direction === "previous"
                ? previewIndex === 0
                : previewIndex === previewDocuments.length - 1;
        button.setAttribute("aria-disabled", String(atEnd));
    });
}

function navigatePreview(direction) {
    const targets = { previous: previewIndex - 1, next: previewIndex + 1 };
    const target = targets[direction];
    if (
        !previewDialog.open ||
        target < 0 ||
        target >= previewDocuments.length ||
        target === previewIndex
    )
        return;
    previewIndex = target;
    renderDocumentPreview(previewDocuments[previewIndex]);
    updatePreviewNavigation();
    previewDialog.scrollTop = 0;
}

navigationButtons.forEach((button) => {
    button.addEventListener("click", () => navigatePreview(button.dataset.direction));
});
navigation.addEventListener("keydown", (event) => {
    const directions = { ArrowLeft: "previous", ArrowRight: "next" };
    if (!Object.hasOwn(directions, event.key)) return;
    event.preventDefault();
    navigatePreview(directions[event.key]);
});

let currentPreviewURL = null;
let disposePdfViewer = null;
let disposeExtraViewer = null;
let safePreviewURL = null;

// Liberar la URL temporal

function clearDocumentPreview() {
    disposeExtraViewer?.();
    disposeExtraViewer = null;
    disposePdfViewer?.();
    disposePdfViewer = null;
    previewContent.replaceChildren();
    sharedState.currentPreviewDocument = null;

    downloadDocument.removeAttribute("href");
    downloadDocument.removeAttribute("download");

    if (safePreviewURL) {
        URL.revokeObjectURL(safePreviewURL);
        safePreviewURL = null;
    }

    if (currentPreviewURL) {
        URL.revokeObjectURL(currentPreviewURL);

        currentPreviewURL = null;
    }
}

// Abrir vista previa

function openDocumentPreview(documentData, documents = [documentData]) {
    previewDocuments = [...documents];
    previewIndex = previewDocuments.findIndex((entry) => entry.id === documentData.id);
    if (previewIndex < 0) {
        previewDocuments = [documentData];
        previewIndex = 0;
    }
    updatePreviewNavigation();
    renderDocumentPreview(previewDocuments[previewIndex]);
    previewDialog.scrollTop = 0;
}

function renderDocumentPreview(documentData) {
    clearDocumentPreview();

    sharedState.currentPreviewDocument = documentData;

    updateFavoriteButton(previewFavoriteButton, documentData.favorite === true);

    const trashed = !!documentData.deletedAt;
    previewFavoriteButton.hidden = trashed;
    editButton.lastChild.textContent = trashed ? "Restaurar" : "Editar";
    deleteButton.lastChild.textContent = trashed
        ? "Eliminar definitivamente"
        : "Mover a la papelera";
    const due = dueInfo(documentData.dueDate);
    previewDue.className = due?.level || "";
    previewDue.textContent = due
        ? formatDocumentDate(documentData.dueDate + "T12:00:00") + " · " + due.label
        : "Sin fecha";

    const file = documentData.file;

    const fileType = documentData.fileType || file?.type || "";

    const format = documentFormat(documentData);
    const isPdf = format.id === "pdf";

    const isImage = format.id === "image";

    // CABECERA

    paintThumbnail(previewIcon, documentData);

    previewName.textContent = documentData.name;

    previewSubtitle.textContent =
        documentData.category + " · " + formatFileSize(documentData.fileSize);

    // INFORMACIÓN

    previewFilename.textContent = documentData.fileName;

    previewCategory.textContent = documentData.category;

    previewSize.textContent = formatFileSize(documentData.fileSize);

    previewDate.textContent = formatDocumentDate(documentData.createdAt);

    previewDescription.textContent = documentData.description || "Sin descripción.";

    // ETIQUETAS

    previewTags.replaceChildren();

    if (documentData.tags && documentData.tags.length > 0) {
        documentData.tags.forEach((tag) => {
            const tagElement = createDocumentElement("span", "tag", tag);

            previewTags.appendChild(tagElement);
        });
    } else {
        previewTags.textContent = "Sin etiquetas.";
    }

    // COMPROBAR ARCHIVO

    if (!(file instanceof Blob)) {
        previewContent.textContent = "No se ha podido recuperar el archivo original.";

        downloadDocument.hidden = true;

        if (!previewDialog.open) previewDialog.showModal();

        return;
    }

    // CREAR URL TEMPORAL

    currentPreviewURL = URL.createObjectURL(file);

    let useLocalPdf = false;

    // VISUALIZAR PDF

    if (isPdf) {
        useLocalPdf = true;

        // VISUALIZAR IMAGEN
    } else if (isImage) {
        const image = document.createElement("img");

        const imageTypes = {
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            png: "image/png",
            webp: "image/webp",
            gif: "image/gif",
            bmp: "image/bmp",
        };
        const extension = documentData.fileName.toLowerCase().split(".").pop();
        const type = formatForName(documentData.fileName) ? imageTypes[extension] : fileType;
        safePreviewURL = URL.createObjectURL(
            file.slice(0, file.size, type || "application/octet-stream"),
        );
        image.src = safePreviewURL;

        image.alt = documentData.name;

        image.addEventListener("error", () => {
            if (image.parentNode === previewContent) {
                previewContent.textContent = "No se ha podido visualizar esta imagen.";
            }
        });

        previewContent.appendChild(image);
    } else if (format.id === "text" || format.id === "data") {
        disposeExtraViewer = mountTextPreview(previewContent, file);
    } else if (format.id === "audio" || format.id === "video") {
        disposeExtraViewer = mountMediaPreview(
            previewContent,
            file,
            documentData.fileName,
            format.id,
        );
    } else {
        const message = createDocumentElement(
            "p",
            "preview-unavailable",
            "Vista previa no disponible para este formato. Puedes descargar el archivo original.",
        );

        previewContent.appendChild(message);
    }

    // DESCARGAR ARCHIVO

    downloadDocument.href = currentPreviewURL;

    downloadDocument.download = documentData.fileName;

    downloadDocument.hidden = false;

    // MOSTRAR VENTANA

    if (!previewDialog.open) previewDialog.showModal();

    if (useLocalPdf) {
        disposePdfViewer = mountPdfViewer(previewContent, file);
    }
}

// Cerrar vista previa

function closeDocumentPreview() {
    previewDialog.close();
}

closePreviewButton.addEventListener("click", closeDocumentPreview);

editButton.addEventListener("click", () => {
    const current = sharedState.currentPreviewDocument;
    if (!current) return;
    closeDocumentPreview();
    if (current.deletedAt) restoreDocuments([current.id]);
    else openEditDocumentDialog(current);
});

deleteButton.addEventListener("click", () => {
    const current = sharedState.currentPreviewDocument;
    if (!current) return;
    closeDocumentPreview();
    if (current.deletedAt) deleteForever([current]);
    else trashDocuments([current]);
});

// Cerrar al pulsar fuera

previewDialog.addEventListener("click", (event) => {
    if (event.target !== previewDialog) {
        return;
    }

    const rect = previewDialog.getBoundingClientRect();

    const isOutside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;

    if (isOutside) {
        closeDocumentPreview();
    }
});

// Liberar recursos al cerrar

previewDialog.addEventListener("close", () => {
    clearDocumentPreview();
    previewDocuments = [];
    previewIndex = 0;
    navigation.hidden = true;
});

export { openDocumentPreview };
