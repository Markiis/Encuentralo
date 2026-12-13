import { documentFormat, fileFormats } from "../utils/file-formats.js";
import { preferences } from "./settings.js";
import { categories } from "./categories.js";
import {
    currentView,
    documentsSectionTitle,
    documentsSectionDescription,
    viewAllDocuments,
} from "../core/navigation.js";
import { closeDocumentMenus } from "./document-actions.js";
import { sharedState } from "../core/state.js";
import { documentsError, renderDocuments } from "./documents.js";

// Búsqueda local sobre metadatos; no modifica IndexedDB.
const searchInput = document.getElementById("search-input");
const searchClear = document.getElementById("search-clear");
const filterToggle = document.getElementById("filter-toggle");
const filterPanel = document.getElementById("filter-panel");
const filterCount = document.getElementById("filter-count");
const searchScope = document.getElementById("search-scope");
const searchFilters = Object.fromEntries(
    ["category", "type", "extension", "date", "favorite", "order"].map((k) => [
        k,
        document.getElementById("filter-" + k),
    ]),
);

function normalizeSearch(value) {
    return String(value ?? "")
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLocaleLowerCase("es");
}
function searchWords() {
    return normalizeSearch(searchInput.value).trim().split(/\s+/).filter(Boolean);
}
function activeFilterCount() {
    return Object.entries(searchFilters).filter(
        ([k, e]) => e.value !== (k === "order" ? preferences.order : ""),
    ).length;
}
for (const format of fileFormats) {
    searchFilters.type.add(new Option(format.label, format.id));
}
searchFilters.type.add(new Option("Otros", "other"));

function fileExtension(name) {
    return (
        String(name ?? "")
            .toLowerCase()
            .match(/\.([^.]+)$/)?.[1] ?? ""
    );
}

function refreshExtensionOptions() {
    const selected = searchFilters.extension.value;
    const extensions = fileFormats
        .filter((format) => !searchFilters.type.value || format.id === searchFilters.type.value)
        .flatMap((format) => format.extensions.split(" "))
        .sort();
    searchFilters.extension.replaceChildren(
        new Option("Todas", ""),
        ...extensions.map((extension) => new Option("." + extension, extension)),
    );
    searchFilters.extension.value = extensions.includes(selected) ? selected : "";
    searchFilters.extension.disabled = extensions.length === 0;
}
refreshExtensionOptions();

function searchIsActive() {
    return searchWords().length > 0 || activeFilterCount() > 0;
}
function applyDocumentSearch(docs) {
    const words = searchWords();
    const f = Object.fromEntries(Object.entries(searchFilters).map(([k, e]) => [k, e.value]));
    const now = Date.now();
    const result = docs.filter((d) => {
        const format = documentFormat(d);
        const haystack = normalizeSearch(
            [
                d.name,
                d.fileName,
                d.category,
                ...(d.tags || []),
                d.description,
                format.label,
                format.badge,
            ].join(" "),
        );
        const date = new Date(d.createdAt).getTime();
        return (
            words.every((w) => haystack.includes(w)) &&
            (!f.category || d.categoryId === f.category) &&
            (!f.type || format.id === f.type) &&
            (!f.extension || fileExtension(d.fileName) === f.extension) &&
            (!f.date || (date >= now - Number(f.date) * 86400000 && date <= now)) &&
            (!f.favorite || d.favorite === true)
        );
    });
    const nameCompare = (a, b) =>
        String(a.name).localeCompare(String(b.name), "es", { sensitivity: "base", numeric: true });
    const comparators = {
        new: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        old: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
        az: nameCompare,
        za: (a, b) => nameCompare(b, a),
        large: (a, b) => b.fileSize - a.fileSize,
        small: (a, b) => a.fileSize - b.fileSize,
    };
    return result.sort(comparators[f.order] || comparators.new);
}
function highlightSearchName(element, name) {
    const original = String(name ?? "");
    const words = searchWords();
    const normalized = normalizeSearch(original);
    // Map normalized characters back to original graphemes, including accents.
    const segments =
        typeof Intl.Segmenter === "function"
            ? [...new Intl.Segmenter("es", { granularity: "grapheme" }).segment(original)]
            : [...original].map((segment, i) => ({
                  segment,
                  index: [...original].slice(0, i).join("").length,
              }));
    const map = [];
    for (const { segment, index } of segments)
        for (let i = 0; i < normalizeSearch(segment).length; i++)
            map.push([index, index + segment.length]);
    const hits = new Set();
    for (const word of words) {
        let start = 0;
        while ((start = normalized.indexOf(word, start)) !== -1) {
            for (let i = start; i < start + word.length; i++)
                if (map[i]) for (let j = map[i][0]; j < map[i][1]; j++) hits.add(j);
            start += word.length;
        }
    }
    element.replaceChildren();
    for (let i = 0; i < original.length;) {
        const marked = hits.has(i);
        let end = i + 1;
        while (end < original.length && hits.has(end) === marked) end++;
        const value = original.slice(i, end);
        if (marked) {
            const mark = document.createElement("mark");
            mark.textContent = value;
            element.append(mark);
        } else element.append(document.createTextNode(value));
        i = end;
    }
}
function refreshSearchCategories() {
    const selected = searchFilters.category.value;
    searchFilters.category.replaceChildren(
        new Option("Todas", ""),
        ...categories.map((c) => new Option(c.name, c.id)),
    );
    searchFilters.category.value = categories.some((c) => c.id === selected) ? selected : "";
    updateSearchControls();
}
function updateSearchControls() {
    searchClear.hidden = !searchInput.value;
    filterCount.textContent = activeFilterCount();
    filterCount.hidden = !activeFilterCount();
    searchScope.hidden = !searchIsActive();
    if (searchIsActive())
        searchScope.textContent =
            currentView === "home"
                ? "Buscando en todos los documentos"
                : "Buscando dentro de esta sección";
    if (currentView === "home") {
        documentsSectionTitle.textContent = searchIsActive()
            ? "Resultados de búsqueda"
            : "Documentos recientes";
        documentsSectionDescription.textContent = searchIsActive()
            ? "Documentos que coinciden con tu búsqueda y filtros."
            : "Accede rápidamente a tus últimos documentos.";
        viewAllDocuments.hidden = searchIsActive();
    }
}
function resetSearchControls() {
    searchInput.value = "";
    for (const [k, e] of Object.entries(searchFilters))
        e.value = k === "order" ? preferences.order : "";
    refreshExtensionOptions();
    filterPanel.hidden = true;
    filterToggle.setAttribute("aria-expanded", "false");
    updateSearchControls();
}
function refreshSearchResults() {
    updateSearchControls();
    closeDocumentMenus();
    if (sharedState.searchDocumentsCache && documentsError.hidden)
        renderDocuments(sharedState.searchDocumentsCache);
}
searchInput.addEventListener("input", refreshSearchResults);
searchClear.addEventListener("click", () => {
    searchInput.value = "";
    refreshSearchResults();
    searchInput.focus();
});
for (const [key, element] of Object.entries(searchFilters)) {
    element.addEventListener("change", () => {
        if (key === "type") refreshExtensionOptions();
        refreshSearchResults();
    });
}
filterToggle.addEventListener("click", () => {
    filterPanel.hidden = !filterPanel.hidden;
    filterToggle.setAttribute("aria-expanded", String(!filterPanel.hidden));
});
document.getElementById("filter-reset").addEventListener("click", () => {
    for (const [k, e] of Object.entries(searchFilters))
        e.value = k === "order" ? preferences.order : "";
    refreshExtensionOptions();
    refreshSearchResults();
});
document.addEventListener("keydown", (e) => {
    if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        currentView !== "settings" &&
        !document.querySelector("dialog[open]")
    ) {
        e.preventDefault();
        searchInput.focus();
    }
});

export {
    updateSearchControls,
    resetSearchControls,
    refreshSearchCategories,
    highlightSearchName,
    searchIsActive,
    applyDocumentSearch,
};
