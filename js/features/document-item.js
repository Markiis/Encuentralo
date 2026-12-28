import { createDocumentElement as element } from "../utils/dom.js";
import { createIcon, setIcon } from "../utils/icons.js";
import { formatFileSize, formatDocumentDate } from "../utils/formatters.js";
import { dueInfo } from "../utils/due-dates.js";
import { sharedState } from "../core/state.js";
import { trashDaysLeft } from "../core/database.js";
import { highlightSearchName, searchSnippet } from "./search.js";
import { paintThumbnail } from "./thumbnails.js";
import { openDocumentPreview } from "./document-preview.js";
import { openEditDocumentDialog } from "./document-form.js";
import { changeDocumentFavorite, updateFavoriteButton } from "./favorites.js";
import { toggleSelected } from "./selection.js";
import {
    closeDocumentMenus,
    downloadOriginalDocument,
    trashDocuments,
    restoreDocuments,
    deleteForever,
} from "./document-actions.js";

function categoryChip(documentData) {
    const chip = element("span", "document-category");
    const dot = element("span", "category-dot");
    const category = sharedState.categories.find((c) => c.id === documentData.categoryId);
    dot.style.backgroundColor = category?.color || "#a0a7b5";
    chip.append(dot, documentData.category);
    return chip;
}

function statusChip(documentData) {
    if (documentData.deletedAt) {
        const days = trashDaysLeft(documentData.deletedAt);
        return element(
            "span",
            "due-chip later",
            days === 1 ? "Se elimina en 1 día" : `Se elimina en ${days} días`,
        );
    }
    const due = dueInfo(documentData.dueDate);
    return element("span", "due-chip " + (due?.level || "none"), due?.label || "");
}

function actionMenu(documentData, previewDocuments) {
    const actions = element("div", "document-actions");
    const toggle = element("button", "icon-button small document-actions-toggle");
    toggle.type = "button";
    setIcon(toggle, "more");
    toggle.setAttribute("aria-label", "Acciones de " + documentData.name);
    toggle.setAttribute("aria-expanded", "false");
    const menu = element("div", "document-actions-menu");
    menu.id = "document-actions-" + documentData.id;
    menu.hidden = true;
    toggle.setAttribute("aria-controls", menu.id);
    const add = (label, icon, action, className = "") => {
        const button = element("button", "document-action " + className);
        button.type = "button";
        button.append(createIcon(icon), label);
        button.addEventListener("click", () => {
            closeDocumentMenus();
            action();
        });
        menu.append(button);
    };
    add("Ver documento", "files", () => openDocumentPreview(documentData, previewDocuments));
    if (documentData.deletedAt) {
        add("Restaurar", "restore", () => restoreDocuments([documentData.id]));
        add("Descargar", "download", () => downloadOriginalDocument(documentData));
        add("Eliminar definitivamente", "trash", () => deleteForever([documentData]), "danger");
    } else {
        add("Editar", "edit", () => openEditDocumentDialog(documentData));
        add(documentData.favorite ? "Quitar de favoritos" : "Añadir a favoritos", "star", () =>
            changeDocumentFavorite(documentData),
        );
        add("Descargar", "download", () => downloadOriginalDocument(documentData));
        add("Seleccionar", "check", () => toggleSelected(documentData.id));
        add("Mover a la papelera", "trash", () => trashDocuments([documentData]), "danger");
    }
    toggle.addEventListener("click", () => {
        const wasOpen = !menu.hidden;
        closeDocumentMenus();
        if (wasOpen) return;
        menu.classList.remove("up");
        menu.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
        // Abrir hacia arriba cuando no cabe debajo.
        const bottom = document.getElementById("main-scroll").getBoundingClientRect().bottom;
        menu.classList.toggle("up", menu.getBoundingClientRect().bottom > bottom - 8);
    });
    actions.append(toggle, menu);
    return actions;
}

export function createDocumentItem(documentData, previewDocuments) {
    const item = element("article", "document");
    item.dataset.id = documentData.id;

    const check = element("input", "select-box");
    check.type = "checkbox";
    check.setAttribute("aria-label", "Seleccionar " + documentData.name);
    check.addEventListener("change", () => toggleSelected(documentData.id));

    const main = element("button", "document-main");
    main.type = "button";
    const status = statusChip(documentData);
    main.setAttribute(
        "aria-label",
        ["Abrir documento: " + documentData.name, documentData.category, status.textContent]
            .filter(Boolean)
            .join(", "),
    );
    const thumb = element("span", "doc-thumb");
    paintThumbnail(thumb, documentData);
    thumb.dataset.thumb = documentData.id;
    const info = element("span", "document-info");
    const name = element("span", "document-name");
    name.title = documentData.name;
    highlightSearchName(name, documentData.name);
    info.append(name);
    const snippet = searchSnippet(documentData);
    if (snippet) info.append(element("span", "document-snippet", snippet));
    else if (documentData.tags?.length) {
        const tags = element("span", "tags");
        tags.append(...documentData.tags.slice(0, 4).map((t) => element("span", "tag", t)));
        info.append(tags);
    }
    main.append(
        thumb,
        info,
        categoryChip(documentData),
        status,
        element("span", "document-size", formatFileSize(documentData.fileSize)),
        element("span", "document-date", formatDocumentDate(documentData.createdAt)),
    );
    main.addEventListener("click", () => {
        if (sharedState.selecting) toggleSelected(documentData.id);
        else openDocumentPreview(documentData, previewDocuments);
    });

    const controls = element("div", "document-controls");
    if (!documentData.deletedAt) {
        const favorite = element("button", "icon-button small favorite-button");
        favorite.type = "button";
        updateFavoriteButton(favorite, documentData.favorite === true);
        favorite.addEventListener("click", () => {
            closeDocumentMenus();
            changeDocumentFavorite(documentData);
        });
        controls.append(favorite);
    }
    controls.append(actionMenu(documentData, previewDocuments));
    item.append(check, main, controls);
    return item;
}
