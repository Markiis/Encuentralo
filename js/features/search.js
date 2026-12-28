import { documentFormat, fileFormats } from "../utils/file-formats.js";
import { normalizeSearch, contentSnippet } from "../utils/text-search.js";
import { dueInfo } from "../utils/due-dates.js";
import { sharedState } from "../core/state.js";

// Búsqueda local sobre metadatos y contenido indexado.
const searchInput = document.getElementById("search-input");
const searchClear = document.getElementById("search-clear");
const filterToggle = document.getElementById("filter-toggle");
const filterPanel = document.getElementById("filter-panel");
const filterCount = document.getElementById("filter-count");
const searchFilters = Object.fromEntries(
    ["category", "type", "extension", "date", "favorite", "order"].map((k) => [
        k,
        document.getElementById("filter-" + k),
    ]),
);
const contentCache = new WeakMap();

const searchWords = () => normalizeSearch(searchInput.value).trim().split(/\s+/).filter(Boolean);
const defaultValue = (key) => (key === "order" ? sharedState.preferences.order : "");
const activeFilterCount = () =>
    Object.entries(searchFilters).filter(([k, e]) => e.value !== defaultValue(k)).length;
const searchIsActive = () => searchWords().length > 0 || activeFilterCount() > 0;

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

function metadataText(d) {
    const format = documentFormat(d);
    return normalizeSearch(
        [
            d.name,
            d.fileName,
            d.category,
            ...(d.tags || []),
            d.description,
            dueInfo(d.dueDate) ? d.dueDate : "",
            format.label,
            format.badge,
        ].join(" "),
    );
}

// El contenido se normaliza una vez por documento cargado, no en cada pulsación.
function contentText(d) {
    let cached = contentCache.get(d);
    if (cached?.source !== d.searchText) {
        cached = { source: d.searchText, value: normalizeSearch(d.searchText) };
        contentCache.set(d, cached);
    }
    return cached.value;
}

function applyDocumentSearch(docs, { keepOrder = false } = {}) {
    const words = searchWords();
    const f = Object.fromEntries(Object.entries(searchFilters).map(([k, e]) => [k, e.value]));
    const now = Date.now();
    const result = docs.filter((d) => {
        const format = documentFormat(d);
        const date = new Date(d.createdAt).getTime();
        const extension = String(d.fileName).toLowerCase().split(".").pop();
        const meta = words.length ? metadataText(d) : "";
        return (
            words.every((w) => meta.includes(w) || contentText(d).includes(w)) &&
            (!f.category || d.categoryId === f.category) &&
            (!f.type || format.id === f.type) &&
            (!f.extension || extension === f.extension) &&
            (!f.date || (date >= now - Number(f.date) * 86400000 && date <= now)) &&
            (!f.favorite || d.favorite === true)
        );
    });
    if (keepOrder) return result;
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

// Fragmento del contenido cuando la coincidencia no está en los datos visibles.
function searchSnippet(d) {
    const words = searchWords();
    if (!words.length) return "";
    const meta = metadataText(d);
    return contentSnippet(
        d.searchText,
        words.filter((w) => !meta.includes(w)),
    );
}

function highlightSearchName(element, name) {
    const original = String(name ?? "");
    const hits = new Set();
    let normalized = "";
    const origin = [];
    const chars = [...original];
    chars.forEach((char, index) => {
        const part = normalizeSearch(char);
        for (let i = 0; i < part.length; i++) origin.push(index);
        normalized += part;
    });
    for (const word of searchWords()) {
        let start = 0;
        while ((start = normalized.indexOf(word, start)) !== -1) {
            for (let i = start; i < start + word.length; i++) hits.add(origin[i]);
            start += word.length;
        }
    }
    element.replaceChildren();
    for (let i = 0; i < chars.length;) {
        const marked = hits.has(i);
        let end = i + 1;
        while (end < chars.length && hits.has(end) === marked) end++;
        const value = chars.slice(i, end).join("");
        if (marked) {
            const mark = document.createElement("mark");
            mark.textContent = value;
            element.append(mark);
        } else element.append(value);
        i = end;
    }
}

function updateSearchControls() {
    searchClear.hidden = !searchInput.value;
    filterCount.textContent = activeFilterCount();
    filterCount.hidden = !activeFilterCount();
}

function refreshSearchCategories() {
    const selected = searchFilters.category.value;
    searchFilters.category.replaceChildren(
        new Option("Todas", ""),
        ...sharedState.categories.map((c) => new Option(c.name, c.id)),
    );
    searchFilters.category.value = sharedState.categories.some((c) => c.id === selected)
        ? selected
        : "";
}

function resetFilters() {
    for (const [k, e] of Object.entries(searchFilters)) e.value = defaultValue(k);
    refreshExtensionOptions();
}

function resetSearchControls() {
    searchInput.value = "";
    resetFilters();
    filterPanel.hidden = true;
    filterToggle.setAttribute("aria-expanded", "false");
    updateSearchControls();
}

function initializeSearch(onChange) {
    for (const format of fileFormats) searchFilters.type.add(new Option(format.label, format.id));
    searchFilters.type.add(new Option("Otros", "other"));
    refreshExtensionOptions();
    const changed = () => {
        updateSearchControls();
        onChange();
    };
    searchInput.addEventListener("input", changed);
    searchInput.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || !searchInput.value) return;
        event.preventDefault();
        searchInput.value = "";
        changed();
    });
    searchClear.addEventListener("click", () => {
        searchInput.value = "";
        changed();
        searchInput.focus();
    });
    for (const [key, element] of Object.entries(searchFilters))
        element.addEventListener("change", () => {
            if (key === "type") refreshExtensionOptions();
            changed();
        });
    filterToggle.addEventListener("click", () => {
        filterPanel.hidden = !filterPanel.hidden;
        filterToggle.setAttribute("aria-expanded", String(!filterPanel.hidden));
    });
    document.getElementById("filter-reset").addEventListener("click", () => {
        resetFilters();
        changed();
    });
    document.addEventListener("keydown", (e) => {
        const shortcut = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
        if (!shortcut || sharedState.view === "settings") return;
        if (document.querySelector("dialog[open]")) return;
        e.preventDefault();
        searchInput.focus();
    });
}

export {
    initializeSearch,
    updateSearchControls,
    resetSearchControls,
    refreshSearchCategories,
    highlightSearchName,
    searchIsActive,
    searchSnippet,
    applyDocumentSearch,
};
