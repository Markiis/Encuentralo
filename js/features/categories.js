import { setIcon } from "../utils/icons.js";
import { EncuentraloDB, DEFAULT_CATEGORIES } from "../core/database.js";
import { categoryInput } from "./document-form.js";
import { refreshSearchCategories } from "./search.js";
import { totalCategories, loadDocuments, emptyState, documentsError } from "./documents.js";
import { settingsOperationBusy, preferences } from "./settings.js";
import {
    closeMenu,
    currentView,
    currentCategory,
    navigateTo,
    updateNavigation,
} from "../core/navigation.js";
import { closeDocumentMenus } from "./document-actions.js";

// Gestión de categorías locales
let categories = [];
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
function categoryName(id) {
    return categories.find((c) => c.id === id)?.name || "Otros";
}
async function refreshCategories() {
    categories = await EncuentraloDB.getCategories();
    const order = DEFAULT_CATEGORIES.map((c) => c.id);
    const rank = (c) => (c.id === "otros" ? 100 : order.includes(c.id) ? order.indexOf(c.id) : 10);
    categories.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "es"));
    const nav = document.getElementById("categories-navigation");
    nav.replaceChildren();
    categoryInput.replaceChildren(new Option("Selecciona una categoría", ""));
    for (const c of categories) {
        const row = document.createElement("div");
        row.className = "category-row";
        const link = document.createElement("a");
        link.href = "#";
        link.className = "nav-item";
        link.dataset.view = "category";
        link.dataset.category = c.id;
        const dot = document.createElement("span");
        dot.className = "category-dot";
        dot.style.backgroundColor = c.color;
        const label = document.createElement("span");
        label.textContent = c.name;
        link.append(dot, label);
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "category-edit";
        setIcon(edit, "more");
        edit.title = "Editar " + c.name;
        edit.setAttribute("aria-label", edit.title);
        edit.addEventListener("click", () => openCategoryDialog(c));
        row.append(link, edit);
        nav.append(row);
        categoryInput.add(new Option(c.name, c.id));
    }
    refreshSearchCategories();
    totalCategories.textContent = categories.length;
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
        if (remove && currentView === "category" && currentCategory === editingCategoryId)
            await navigateTo("category", "otros");
        else {
            updateNavigation();
            await loadDocuments();
        }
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
    try {
        await refreshCategories();
        await navigateTo(preferences.view);
    } catch (error) {
        console.error(error);
        emptyState.hidden = true;
        documentsError.hidden = false;
    }
}

export { initializeCategories, categoryName, refreshCategories, categories };
