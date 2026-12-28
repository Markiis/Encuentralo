import { sharedState } from "../core/state.js";
import { EncuentraloDB } from "../core/database.js";
import { refreshDocuments } from "../core/document-refresh.js";
import { toast } from "../utils/ui.js";
import {
    downloadDocuments,
    trashDocuments,
    restoreDocuments,
    deleteForever,
    closeDocumentMenus,
} from "./document-actions.js";

const $ = (id) => document.getElementById(id);
const list = $("documents-list");
const bar = $("selection-bar");
const move = $("selection-move");

const selectedDocuments = () => sharedState.documents.filter((d) => sharedState.selected.has(d.id));
const visibleIds = () => [...list.querySelectorAll(".document")].map((e) => Number(e.dataset.id));

function updateSelection() {
    // Lo que deja de verse (filtro, borrado) deja de estar seleccionado.
    const visible = new Set(visibleIds());
    for (const id of sharedState.selected) if (!visible.has(id)) sharedState.selected.delete(id);
    const n = sharedState.selected.size;
    const trash = sharedState.view === "trash";
    list.classList.toggle("is-selecting", sharedState.selecting);
    $("select-toggle").setAttribute("aria-pressed", String(sharedState.selecting));
    for (const item of list.querySelectorAll(".document")) {
        const checked = sharedState.selected.has(Number(item.dataset.id));
        item.classList.toggle("is-selected", checked);
        item.querySelector(".select-box").checked = checked;
    }
    bar.hidden = !sharedState.selecting;
    $("selection-count").textContent = n === 1 ? "1 seleccionado" : `${n} seleccionados`;
    move.hidden = trash;
    $("selection-restore").hidden = !trash;
    for (const id of ["selection-download", "selection-restore", "selection-delete"])
        $(id).disabled = !n;
    move.disabled = !n;
}

function setSelecting(value) {
    sharedState.selecting = value;
    if (!value) sharedState.selected.clear();
    closeDocumentMenus();
    updateSelection();
}

function toggleSelected(id) {
    sharedState.selecting = true;
    if (!sharedState.selected.delete(id)) sharedState.selected.add(id);
    updateSelection();
}

function refreshSelectionCategories() {
    move.replaceChildren(
        new Option("Mover a…", ""),
        ...sharedState.categories.map((c) => new Option(c.name, c.id)),
    );
}

async function finish(operation) {
    const documents = selectedDocuments();
    if (!documents.length) return;
    await operation(documents);
    if (!selectedDocuments().some((d) => d.deletedAt) || sharedState.view !== "trash")
        setSelecting(false);
    else updateSelection();
}

function initializeSelection() {
    $("select-toggle").addEventListener("click", () => setSelecting(!sharedState.selecting));
    $("selection-cancel").addEventListener("click", () => setSelecting(false));
    $("selection-all").addEventListener("click", () => {
        sharedState.selected = new Set(visibleIds());
        updateSelection();
    });
    $("selection-download").addEventListener("click", () => finish(downloadDocuments));
    $("selection-restore").addEventListener("click", () =>
        finish((docs) => restoreDocuments(docs.map((d) => d.id))),
    );
    $("selection-delete").addEventListener("click", () =>
        finish(sharedState.view === "trash" ? deleteForever : trashDocuments),
    );
    move.addEventListener("change", () => {
        const category = move.value;
        move.value = "";
        if (!category) return;
        finish(async (documents) => {
            try {
                await EncuentraloDB.moveToCategory(
                    documents.map((d) => d.id),
                    category,
                );
                await refreshDocuments();
                toast("Documentos movidos.");
            } catch (error) {
                console.error(error);
                toast("No se pudieron mover. " + error.message);
            }
        });
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && sharedState.selecting && !event.defaultPrevented)
            if (!document.querySelector("dialog[open]")) setSelecting(false);
    });
}

export {
    initializeSelection,
    updateSelection,
    setSelecting,
    toggleSelected,
    refreshSelectionCategories,
};
