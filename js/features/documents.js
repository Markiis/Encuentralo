import { createDocumentElement as element } from "../utils/dom.js";
import { setIcon } from "../utils/icons.js";
import { formatFileSize } from "../utils/formatters.js";
import { dueInfo, buildCalendar } from "../utils/due-dates.js";
import { confirmDialog, download, toast } from "../utils/ui.js";
import { sharedState, categoryName } from "../core/state.js";
import { EncuentraloDB } from "../core/database.js";
import { createDocumentItem } from "./document-item.js";
import { openDocumentPreview } from "./document-preview.js";
import { closeDocumentMenus } from "./document-actions.js";
import {
    initializeSearch,
    applyDocumentSearch,
    searchIsActive,
    resetSearchControls,
    updateSearchControls,
} from "./search.js";
import { initializeSelection, updateSelection, setSelecting } from "./selection.js";
import { releaseThumbnails, paintThumbnail } from "./thumbnails.js";
import { scheduleIndexing } from "./indexer.js";
import { updateBackupReminder, refreshSettingsStorage } from "./settings.js";

const $ = (id) => document.getElementById(id);
const list = $("documents-list");
const emptyState = $("empty-state");
const HOME_LIMIT = 8;
const RECENT_DAYS = 30;
// Con miles de documentos, pintarlos todos bloquea cada pulsación de la búsqueda.
const PAGE = 100;
let pageLimit = PAGE;

const views = {
    home: ["Inicio", "Añadidos recientemente"],
    all: ["Documentos", "Todos los documentos"],
    due: ["Vencimientos", "Con fecha de vencimiento"],
    favorites: ["Favoritos", "Documentos destacados"],
    recent: ["Recientes", "Añadidos en los últimos 30 días"],
    trash: ["Papelera", "Eliminados"],
    category: ["", "En esta categoría"],
};
const emptyMessages = {
    home: [
        "files",
        "Aún no tienes documentos",
        "Arrastra aquí tus facturas, contratos o garantías.",
    ],
    all: [
        "files",
        "Aún no tienes documentos",
        "Arrastra aquí tus facturas, contratos o garantías.",
    ],
    due: [
        "calendar",
        "Sin vencimientos",
        "Añade una fecha de vencimiento al guardar o editar un documento.",
    ],
    favorites: ["star", "Aún no tienes favoritos", "Pulsa la estrella de cualquier documento."],
    recent: ["clock", "Nada reciente", "No has añadido documentos en los últimos 30 días."],
    trash: ["trash", "La papelera está vacía", "Lo que elimines se guarda aquí durante 30 días."],
    category: ["files", "Categoría vacía", "Añade documentos o muévelos a esta categoría."],
    search: ["search", "Sin resultados", "Prueba otras palabras o cambia los filtros."],
};

const byCreated = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);
const liveDocuments = () => sharedState.documents.filter((d) => !d.deletedAt).sort(byCreated);
const withDue = (docs) =>
    docs.filter((d) => dueInfo(d.dueDate)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

function viewDocuments(live) {
    switch (sharedState.view) {
        case "due":
            return withDue(live);
        case "favorites":
            return live.filter((d) => d.favorite === true);
        case "recent": {
            const limit = Date.now() - RECENT_DAYS * 86400000;
            return live.filter((d) => Date.parse(d.createdAt) >= limit);
        }
        case "trash":
            return sharedState.documents
                .filter((d) => d.deletedAt)
                .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
        case "category":
            return live.filter((d) => d.categoryId === sharedState.category);
        default:
            return live;
    }
}

function updateCounts(live) {
    const counts = {
        all: live.length,
        due: withDue(live).filter((d) => dueInfo(d.dueDate).level !== "later").length,
        favorites: live.filter((d) => d.favorite).length,
        trash: sharedState.documents.length - live.length,
    };
    for (const c of sharedState.categories)
        counts["cat:" + c.id] = live.filter((d) => d.categoryId === c.id).length;
    for (const badge of document.querySelectorAll("[data-count]"))
        badge.textContent = counts[badge.dataset.count] || "";
    const size = sharedState.documents.reduce((n, d) => n + (d.file?.size || 0), 0);
    $("sidebar-storage").textContent = sharedState.documents.length
        ? `${formatFileSize(size)} guardados solo en este dispositivo`
        : "Guardado solo en este dispositivo";
}

function updateActiveLinks() {
    for (const link of document.querySelectorAll("a[data-view]")) {
        const active =
            link.dataset.view === sharedState.view &&
            (sharedState.view !== "category" || link.dataset.category === sharedState.category);
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    }
}

function renderDueStrip(live, show) {
    const upcoming = show ? withDue(live).filter((d) => dueInfo(d.dueDate).level !== "later") : [];
    $("due-strip").hidden = !upcoming.length;
    $("due-cards").replaceChildren(
        ...upcoming.slice(0, 4).map((d) => {
            const due = dueInfo(d.dueDate);
            const card = element("button", "due-card " + due.level);
            card.type = "button";
            const thumb = element("span", "doc-thumb");
            paintThumbnail(thumb, d);
            thumb.dataset.thumb = d.id;
            const text = element("span", "due-card-text");
            text.append(
                element("span", "due-card-name", d.name),
                element("span", "due-card-label", due.label),
            );
            card.append(thumb, text);
            card.addEventListener("click", () => openDocumentPreview(d, upcoming));
            return card;
        }),
    );
}

const groupTitles = { overdue: "Vencidos", soon: "Próximos 30 días", later: "Más adelante" };

function renderList(documents, grouped) {
    const items = [];
    let group = null;
    for (const d of documents.slice(0, pageLimit)) {
        const level = grouped && dueInfo(d.dueDate).level;
        if (level && level !== group) {
            group = level;
            items.push(element("h3", "group-title", groupTitles[level]));
        }
        items.push(createDocumentItem(d, documents));
    }
    const hidden = documents.length - pageLimit;
    if (hidden > 0) {
        const more = element("button", "button show-more", `Mostrar más (${hidden})`);
        more.type = "button";
        more.addEventListener("click", () => {
            const shown = pageLimit;
            pageLimit += PAGE;
            render();
            list.querySelectorAll(".document-main")[shown]?.focus();
        });
        items.push(more);
    }
    list.replaceChildren(...items);
}

function renderEmpty(key) {
    const [icon, title, description] = emptyMessages[key];
    setIcon($("empty-state-icon"), icon);
    $("empty-state-title").textContent = title;
    $("empty-state-description").textContent = description;
    $("add-first-document-button").hidden = key === "search" || key === "trash";
}

function render() {
    const { view } = sharedState;
    updateActiveLinks();
    const live = liveDocuments();
    updateCounts(live);
    updateBackupReminder();
    const settings = view === "settings";
    $("documents-dashboard").hidden = settings;
    $("settings-page").hidden = !settings;
    if (settings) {
        setSelecting(false);
        return;
    }

    const searching = searchIsActive();
    const home = view === "home";
    let [title, sectionTitle] = views[view];
    if (view === "category") title = categoryName(sharedState.category);
    $("page-title").textContent = title;
    $("documents-section-title").textContent = searching ? "Resultados" : sectionTitle;
    $("page-description").textContent =
        view === "trash"
            ? "Se eliminan definitivamente a los 30 días."
            : live.length === 1
              ? "1 documento guardado en este dispositivo."
              : `${live.length} documentos guardados en este dispositivo.`;

    const source = viewDocuments(live);
    const keepOrder = (home && !searching) || view === "due" || view === "trash";
    let documents = applyDocumentSearch(source, { keepOrder });
    if (home && !searching) documents = documents.slice(0, HOME_LIMIT);

    $("view-all-documents").hidden = !home || searching || live.length <= HOME_LIMIT;
    $("export-calendar").hidden = view !== "due" || !source.length;
    $("empty-trash").hidden = view !== "trash" || !source.length;
    $("visible-documents-count").textContent =
        home && !searching ? "" : documents.length === 1 ? "1" : String(documents.length);
    renderDueStrip(live, home && !searching);

    emptyState.hidden = documents.length > 0;
    list.hidden = !documents.length;
    $("select-toggle").hidden = !documents.length;
    if (!documents.length) renderEmpty(searching ? "search" : view);
    renderList(documents, view === "due");
    updateSelection();
}

let latestRequest = 0;

async function loadDocuments() {
    const request = ++latestRequest;
    try {
        const documents = await EncuentraloDB.getAll();
        if (request !== latestRequest) return;
        $("documents-error").hidden = true;
        sharedState.documents = documents;
        releaseThumbnails(documents);
        render();
        scheduleIndexing();
    } catch (error) {
        if (request !== latestRequest) return;
        console.error("Error al cargar documentos:", error);
        list.hidden = true;
        emptyState.hidden = true;
        $("documents-error").hidden = false;
    }
}

// Cambio de sección: se descartan búsqueda y selección.
async function showRoute() {
    pageLimit = PAGE;
    resetSearchControls();
    sharedState.selecting = false;
    sharedState.selected.clear();
    closeDocumentMenus();
    updateSearchControls();
    await loadDocuments();
    if (sharedState.view === "settings") await refreshSettingsStorage();
}

function setLayout(layout) {
    list.classList.toggle("is-grid", layout === "grid");
    for (const button of document.querySelectorAll("[data-layout]"))
        button.setAttribute("aria-pressed", String(button.dataset.layout === layout));
    try {
        localStorage.setItem("encuentralo-layout", layout);
    } catch (error) {
        console.warn("No se pudo recordar la presentación.", error);
    }
}

async function emptyTrash() {
    const trashed = sharedState.documents.filter((d) => d.deletedAt);
    const accepted = await confirmDialog({
        title: "¿Vaciar la papelera?",
        message: `Se eliminarán definitivamente ${trashed.length === 1 ? "1 documento" : trashed.length + " documentos"}.`,
        confirmLabel: "Vaciar",
        danger: true,
    });
    if (!accepted) return;
    try {
        await EncuentraloDB.removeMany(trashed.map((d) => d.id));
        await loadDocuments();
    } catch (error) {
        console.error(error);
        toast("No se pudo vaciar la papelera.");
    }
}

function initializeDocuments() {
    initializeSearch(() => {
        pageLimit = PAGE;
        closeDocumentMenus();
        render();
    });
    // Antes que la selección: «Todos» debe incluir también lo que aún no se ha pintado.
    $("selection-all").addEventListener("click", () => {
        pageLimit = Infinity;
        render();
    });
    initializeSelection();
    for (const button of document.querySelectorAll("[data-layout]"))
        button.addEventListener("click", () => setLayout(button.dataset.layout));
    let layout = "list";
    try {
        layout = localStorage.getItem("encuentralo-layout") === "grid" ? "grid" : "list";
    } catch (error) {
        console.warn("No se pudo leer la presentación.", error);
    }
    setLayout(layout);
    $("empty-trash").addEventListener("click", emptyTrash);
    $("export-calendar").addEventListener("click", () => {
        const calendar = buildCalendar(liveDocuments());
        download(new Blob([calendar], { type: "text/calendar" }), "encuentralo-vencimientos.ics");
        toast("Calendario descargado. Ábrelo para importar los avisos.");
    });
    $("reminder-backup").addEventListener("click", () => {
        $("backup-export").click();
    });
    $("reminder-dismiss").addEventListener("click", () => {
        sharedState.reminderDismissed = true;
        updateBackupReminder();
    });
}

export { initializeDocuments, loadDocuments, showRoute, render };
