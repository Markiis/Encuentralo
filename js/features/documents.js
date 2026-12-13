import { documentFormat } from "../utils/file-formats.js";
import { renderRecentCarousel } from "./recent-carousel.js";
import { setIcon } from "../utils/icons.js";
import { createDocumentElement } from "../utils/dom.js";
import { formatFileSize, formatDocumentDate } from "../utils/formatters.js";
import {
    highlightSearchName,
    searchIsActive,
    applyDocumentSearch,
    updateSearchControls,
} from "./search.js";
import { openDocumentPreview } from "./document-preview.js";
import { closeDocumentMenus, downloadOriginalDocument } from "./document-actions.js";
import { openEditDocumentDialog } from "./document-form.js";
import { changeDocumentFavorite, updateFavoriteButton } from "./favorites.js";
import { openDeleteDialog } from "./document-delete.js";
import {
    currentView,
    HOME_DOCUMENT_LIMIT,
    RECENT_DOCUMENT_DAYS,
    currentCategory,
} from "../core/navigation.js";
import { categoryName } from "./categories.js";
import { EncuentraloDB } from "../core/database.js";
import { sharedState } from "../core/state.js";

// ==========================
// VISUALIZACIÓN DE DOCUMENTOS
// ==========================

const documentsList = document.getElementById("documents-list");
const emptyState = document.getElementById("empty-state");
const documentsError = document.getElementById("documents-error");

const totalDocuments = document.getElementById("total-documents");
const totalCategories = document.getElementById("total-categories");
const totalFavorites = document.getElementById("total-favorites");
const visibleDocumentsCount = document.getElementById("visible-documents-count");
const emptyStateIcon = document.getElementById("empty-state-icon");
const emptyStateTitle = document.getElementById("empty-state-title");
const emptyStateDescription = document.getElementById("empty-state-description");

// Formatear tamaño del archivo

// Crear documento visual
function createDocumentItem(documentData, previewDocuments) {
    const item = createDocumentElement("article", "document-item");

    item.dataset.id = documentData.id;

    // Icono del archivo
    const format = documentFormat(documentData);
    const icon = createDocumentElement("div", "document-icon " + format.id, format.badge);

    // Información del documento
    const info = createDocumentElement("div", "document-info");

    const name = createDocumentElement("h3", "document-name", documentData.name);

    name.title = documentData.name;

    // Categoría y tamaño
    const meta = createDocumentElement("div", "document-meta");

    const category = createDocumentElement("span", "document-category", documentData.category);

    const size = createDocumentElement(
        "span",
        "document-size",
        formatFileSize(documentData.fileSize),
    );

    meta.append(category, size);
    info.append(name, meta);

    // Etiquetas
    if (documentData.tags && documentData.tags.length > 0) {
        const tags = createDocumentElement("div", "document-tags");

        documentData.tags.forEach((tag) => {
            const tagElement = createDocumentElement("span", "document-tag", "#" + tag);

            tags.appendChild(tagElement);
        });

        info.appendChild(tags);
    }

    // Fecha de incorporación
    const date = createDocumentElement(
        "span",
        "document-date",
        formatDocumentDate(documentData.createdAt),
    );

    // Zona principal del documento

    const mainButton = createDocumentElement("button", "document-main");

    mainButton.type = "button";

    mainButton.setAttribute("aria-label", "Abrir documento: " + documentData.name);

    // Utilizar elementos compatibles con un botón
    const buttonIcon = document.createElement("span");
    buttonIcon.className = icon.className;
    buttonIcon.textContent = icon.textContent;

    const buttonInfo = document.createElement("span");
    buttonInfo.className = info.className;

    const buttonName = document.createElement("span");
    buttonName.className = name.className;
    buttonName.style.display = "block";
    highlightSearchName(buttonName, documentData.name);

    const buttonMeta = document.createElement("span");
    buttonMeta.className = meta.className;
    buttonMeta.append(category, size);

    buttonInfo.append(buttonName, buttonMeta);

    if (documentData.tags && documentData.tags.length > 0) {
        const buttonTags = createDocumentElement("span", "document-tags");

        documentData.tags.forEach((tag) => {
            buttonTags.appendChild(createDocumentElement("span", "document-tag", "#" + tag));
        });

        buttonInfo.appendChild(buttonTags);
    }

    mainButton.append(buttonIcon, buttonInfo, date);

    mainButton.addEventListener("click", () => {
        openDocumentPreview(documentData, previewDocuments);
    });

    // Menú de acciones

    const actions = createDocumentElement("div", "document-actions");

    const actionsToggle = createDocumentElement("button", "document-actions-toggle");
    setIcon(actionsToggle, "more");

    actionsToggle.type = "button";

    actionsToggle.setAttribute("aria-label", "Acciones de " + documentData.name);

    actionsToggle.setAttribute("aria-expanded", "false");

    const actionsMenu = createDocumentElement("div", "document-actions-menu");

    actionsMenu.id = "document-actions-" + documentData.id;

    actionsToggle.setAttribute("aria-controls", actionsMenu.id);

    actionsMenu.hidden = true;

    // Ver documento

    const viewAction = createDocumentElement("button", "document-action", "Ver documento");

    viewAction.type = "button";

    viewAction.addEventListener("click", () => {
        closeDocumentMenus();

        openDocumentPreview(documentData, previewDocuments);
    });

    // Editar documento

    const editAction = createDocumentElement("button", "document-action", "Editar documento");

    editAction.type = "button";

    editAction.addEventListener("click", () => {
        closeDocumentMenus();

        openEditDocumentDialog(documentData);
    });

    // Descargar documento

    const downloadAction = createDocumentElement("button", "document-action", "Descargar archivo");

    downloadAction.type = "button";

    downloadAction.addEventListener("click", () => {
        closeDocumentMenus();

        downloadOriginalDocument(documentData);
    });

    // Añadir o quitar de favoritos

    const favoriteAction = createDocumentElement(
        "button",
        "document-action",
        documentData.favorite === true ? "Quitar de favoritos" : "Añadir a favoritos",
    );

    favoriteAction.type = "button";

    favoriteAction.dataset.favoriteActionId = documentData.id;

    favoriteAction.addEventListener("click", async () => {
        closeDocumentMenus();

        await changeDocumentFavorite(documentData);
    });

    // Eliminar documento

    const deleteAction = createDocumentElement(
        "button",
        "document-action delete-action",
        "Eliminar documento",
    );

    deleteAction.type = "button";

    deleteAction.addEventListener("click", () => {
        closeDocumentMenus();

        openDeleteDialog(documentData);
    });

    // Abrir y cerrar menú

    actionsToggle.addEventListener("click", () => {
        const wasOpen = !actionsMenu.hidden;

        closeDocumentMenus();

        if (!wasOpen) {
            actionsMenu.hidden = false;

            actionsToggle.setAttribute("aria-expanded", "true");
        }
    });

    actionsMenu.append(viewAction, editAction, favoriteAction, downloadAction, deleteAction);

    actions.append(actionsToggle, actionsMenu);

    // Botón de favorito

    const favoriteButton = createDocumentElement("button", "favorite-button");

    favoriteButton.type = "button";

    favoriteButton.dataset.favoriteId = documentData.id;

    updateFavoriteButton(favoriteButton, documentData.favorite === true);

    favoriteButton.addEventListener("click", async () => {
        closeDocumentMenus();

        await changeDocumentFavorite(documentData);
    });

    // Agrupar acciones del documento

    const controls = createDocumentElement("div", "document-controls");

    controls.append(favoriteButton, actions);

    item.append(mainButton, controls);

    return item;
}

// Actualizar estadísticas
function updateStatistics(documents) {
    totalDocuments.textContent = documents.length;

    const categorySelect = document.getElementById("document-category");

    totalCategories.textContent = Array.from(categorySelect.options).filter(
        (option) => option.value !== "",
    ).length;

    totalFavorites.textContent = documents.filter(
        (documentData) => documentData.favorite === true,
    ).length;
}

// ==========================
// FILTRADO POR SECCIÓN
// ==========================

function getVisibleDocuments(documents) {
    const sortedDocuments = [...documents].sort((a, b) => {
        return new Date(b.createdAt) - new Date(a.createdAt);
    });

    switch (currentView) {
        case "home":
            return searchIsActive()
                ? sortedDocuments
                : sortedDocuments.slice(0, HOME_DOCUMENT_LIMIT);

        case "all":
            return sortedDocuments;

        case "favorites":
            return sortedDocuments.filter((documentData) => {
                return documentData.favorite === true;
            });

        case "recent": {
            const now = Date.now();

            const limit = now - RECENT_DOCUMENT_DAYS * 24 * 60 * 60 * 1000;

            return sortedDocuments.filter((documentData) => {
                const date = new Date(documentData.createdAt).getTime();

                return date >= limit && date <= now;
            });
        }

        case "category":
            return sortedDocuments.filter((documentData) => {
                return documentData.categoryId === currentCategory;
            });

        default:
            return sortedDocuments;
    }
}

// Personalizar el mensaje cuando no hay documentos

function updateEmptyState() {
    const emptyButton = document.getElementById("add-first-document-button");

    emptyButton.hidden = false;

    emptyButton.textContent = "Añadir documento";

    setIcon(emptyStateIcon, "files");

    if (searchIsActive()) {
        setIcon(emptyStateIcon, "search");
        emptyStateTitle.textContent = "No se encontraron documentos";
        emptyStateDescription.textContent = "Prueba otras palabras o cambia los filtros.";
        emptyButton.hidden = true;
        return;
    }

    switch (currentView) {
        case "favorites":
            setIcon(emptyStateIcon, "star");

            emptyStateTitle.textContent = "Aún no tienes favoritos";

            emptyStateDescription.textContent =
                "Pulsa la estrella de cualquier documento para añadirlo a tus favoritos.";

            emptyButton.hidden = true;

            break;

        case "recent":
            setIcon(emptyStateIcon, "clock");

            emptyStateTitle.textContent = "No tienes documentos recientes";

            emptyStateDescription.textContent =
                "No has añadido documentos durante los últimos 30 días.";

            break;

        case "category":
            emptyStateTitle.textContent = "Esta categoría está vacía";

            emptyStateDescription.textContent =
                "Añade documentos a la categoría " + categoryName(currentCategory) + ".";

            break;

        default:
            emptyStateTitle.textContent = "Aún no tienes documentos";

            emptyStateDescription.textContent =
                "Empieza añadiendo tu primera factura, contrato o documento importante.";

            emptyButton.textContent = "Añadir mi primer documento";

            break;
    }
}

// Mostrar documentos de la sección actual

function renderDocuments(documents) {
    const selectedId = documentsList.querySelector(".recent-carousel")?.dataset.selectedId;
    documentsList.replaceChildren();

    const visibleDocuments = applyDocumentSearch(getVisibleDocuments(documents));

    const count = visibleDocuments.length;

    visibleDocumentsCount.textContent = count + (count === 1 ? " documento" : " documentos");

    visibleDocumentsCount.hidden =
        (currentView === "home" && !searchIsActive()) || (count === 0 && !searchIsActive());

    if (count === 0) {
        updateEmptyState();

        emptyState.hidden = false;

        documentsList.hidden = true;

        return;
    }

    emptyState.hidden = true;

    documentsList.hidden = false;

    if (currentView === "home" && !searchIsActive()) {
        renderRecentCarousel(
            documentsList,
            visibleDocuments,
            (entry) => createDocumentItem(entry, visibleDocuments),
            closeDocumentMenus,
            selectedId,
        );
        return;
    }

    visibleDocuments.forEach((documentData) => {
        const item = createDocumentItem(documentData, visibleDocuments);

        documentsList.appendChild(item);
    });
}
// Cargar documentos desde IndexedDB

let latestDocumentsRequest = 0;

async function loadDocuments() {
    const requestId = ++latestDocumentsRequest;

    try {
        documentsError.hidden = true;

        const documents = await EncuentraloDB.getAll();

        if (requestId !== latestDocumentsRequest) {
            return;
        }

        sharedState.searchDocumentsCache = documents;
        updateSearchControls();
        updateStatistics(documents);

        renderDocuments(documents);
    } catch (error) {
        if (requestId !== latestDocumentsRequest) {
            return;
        }

        console.error("Error al cargar documentos:", error);

        emptyState.hidden = true;

        documentsList.hidden = true;

        visibleDocumentsCount.hidden = true;

        documentsError.hidden = false;
    }
}

export { loadDocuments, totalCategories, emptyState, documentsError, renderDocuments };
