import { createIcon } from "../utils/icons.js";
import { EncuentraloDB, DEFAULT_CATEGORIES } from "../core/database.js";
import { sharedState, settingsOperationBusy } from "../core/state.js";
import { refreshDocuments } from "../core/document-refresh.js";
import { closeMenu, navigateTo } from "../core/navigation.js";
import { routeFor } from "../core/routes.js";
import { refreshSearchCategories } from "./search.js";
import { refreshSelectionCategories } from "./selection.js";
import { closeDocumentMenus } from "./document-actions.js";

// Gestión de categorías locales
const categoryInput = document.getElementById("document-category");
const categoryDialog = document.getElementById("category-dialog");
const categoryForm = document.getElementById("category-form");
const categoryNameInput = document.getElementById("category-name");
const categoryColorInput = document.getElementById("category-color");
const categoryMessage = document.getElementById("category-message");
const categoryDelete = document.getElementById("category-delete");
const categorySave = document.getElementById("category-save");
const categoryCancel = document.getElementById("category-cancel");
const categoryWarning = document.getElementById("category-delete-warning");
let editingCategoryId = null;
let categoryBusy = false;
let confirmingCategoryDelete = false;
async function refreshCategories() {
    const categories = await EncuentraloDB.getCategories();
    const order = DEFAULT_CATEGORIES.map((c) => c.id);
    const rank = (c) => (c.id === "otros" ? 100 : order.includes(c.id) ? order.indexOf(c.id) : 10);
    categories.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "es"));
    sharedState.categories = categories;
    const nav = document.getElementById("categories-navigation");
    nav.replaceChildren();
    categoryInput.replaceChildren();
    for (const c of categories) {
        const row = document.createElement("div");
        row.className = "category-row";
        const link = document.createElement("a");
        link.href = routeFor("category", c.id);
        link.className = "nav-item";
        link.dataset.view = "category";
        link.dataset.category = c.id;
        const dot = document.createElement("span");
        dot.className = "category-dot";
        dot.style.backgroundColor = c.color;
        const label = document.createElement("span");
        label.className = "nav-label";
        label.textContent = c.name;
        const count = document.createElement("span");
        count.className = "nav-count";
        count.dataset.count = "cat:" + c.id;
        link.append(dot, label, count);
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "icon-button small category-edit";
        edit.append(createIcon("more"));
        edit.title = "Editar " + c.name;
        edit.setAttribute("aria-label", edit.title);
        edit.addEventListener("click", () => openCategoryDialog(c));
        row.append(link, edit);
        nav.append(row);
        categoryInput.add(new Option(c.name, c.id));
    }
    refreshSearchCategories();
    refreshSelectionCategories();
}
function openCategoryDialog(c = null) {
    if (categoryBusy || settingsOperationBusy()) return;
    closeMenu();
    closeDocumentMenus();
    editingCategoryId = c?.id || null;
    confirmingCategoryDelete = false;
    categoryForm.reset();
    categoryMessage.textContent = "";
    categoryNameInput.value = c?.name || "";
    categoryNameInput.readOnly = c?.id === "otros";
    categoryColorInput.value = c?.color || "#5584ef";
    categoryDelete.hidden = !c || c.id === "otros";
    categoryDelete.textContent = "Eliminar";
    categoryWarning.hidden = true;
    categorySave.hidden = false;
    document.getElementById("category-title").textContent = c
        ? "Editar categoría"
        : "Nueva categoría";
    categoryDialog.showModal();
}
async function commitCategory(remove = false) {
    if (categoryBusy || settingsOperationBusy()) return;
    categoryBusy = true;
    categorySave.disabled = categoryDelete.disabled = categoryCancel.disabled = true;
    categoryMessage.textContent = "";
    let committed = false;
    try {
        await EncuentraloDB.changeCategory(
            editingCategoryId,
            categoryNameInput.value,
            categoryColorInput.value,
            remove,
        );
        committed = true;
        await refreshCategories();
        categoryDialog.close();
        const current = sharedState.view === "category" && sharedState.category;
        if (remove && current === editingCategoryId) navigateTo("category", "otros");
        else await refreshDocuments();
    } catch (error) {
        console.error(error);
        categoryMessage.textContent = committed
            ? "Cambio guardado. Recarga la página para actualizar la interfaz."
            : error.message;
        if (committed) {
            categorySave.hidden = true;
            categoryDelete.hidden = true;
        }
    } finally {
        categoryBusy = false;
        categorySave.disabled = categoryDelete.disabled = categoryCancel.disabled = false;
    }
}
categoryForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!confirmingCategoryDelete) commitCategory();
});
categoryDelete.addEventListener("click", () => {
    if (!confirmingCategoryDelete) {
        confirmingCategoryDelete = true;
        categoryWarning.hidden = false;
        categorySave.hidden = true;
        categoryDelete.textContent = "Confirmar eliminación";
    } else commitCategory(true);
});
categoryCancel.addEventListener("click", () => {
    if (!categoryBusy) categoryDialog.close();
});
categoryDialog.addEventListener("cancel", (e) => {
    if (categoryBusy) e.preventDefault();
});
document
    .getElementById("add-category-button")
    .addEventListener("click", () => openCategoryDialog());
async function initializeCategories() {
    await refreshCategories();
}

export { initializeCategories, refreshCategories };
