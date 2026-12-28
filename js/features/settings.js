import { documentFormat, fileFormats } from "../utils/file-formats.js";
import { sharedState, settingsOperationBusy } from "../core/state.js";
import { formatFileSize } from "../utils/formatters.js";
import { confirmDialog } from "../utils/ui.js";
import { EncuentraloDB, clearDocumentData } from "../core/database.js";
import { refreshDocuments } from "../core/document-refresh.js";
import { refreshCategories } from "./categories.js";

const preferences = sharedState.preferences;
const preferenceDefaults = { ...preferences };
const settingsEl = (id) => document.getElementById(id);
function applyPreferences() {
    const dark =
        preferences.theme === "dark" ||
        (preferences.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const avatar = document.querySelector(".user-avatar");
    avatar.textContent =
        preferences.name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((s) => s[0]?.toUpperCase() || "")
            .join("") || "U";
    avatar.title = preferences.name || "Usuario";
    updateBackupReminder();
}
function updateBackupReminder() {
    const el = settingsEl("backup-reminder");
    let last = NaN;
    try {
        last = Date.parse(localStorage.getItem("encuentralo-last-export"));
    } catch (error) {
        console.warn("No se pudo consultar la fecha de la última copia.", error);
    }
    const days = Number(preferences.reminder);
    el.hidden =
        !days ||
        sharedState.reminderDismissed ||
        !sharedState.documents.some((d) => !d.deletedAt) ||
        (Number.isFinite(last) && Date.now() - last < days * 86400000);
}
function savePreferences() {
    try {
        localStorage.setItem("encuentralo-preferences", JSON.stringify(preferences));
        settingsEl("pref-status").textContent = "Preferencias guardadas.";
    } catch {
        settingsEl("pref-status").textContent =
            "No se pudieron guardar las preferencias de forma permanente.";
    }
    applyPreferences();
}
function initializeSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem("encuentralo-preferences") || "{}");
        for (const k of Object.keys(preferences)) {
            const el = settingsEl("pref-" + k);
            if (
                typeof saved[k] === "string" &&
                (k === "name" || Array.from(el.options).some((o) => o.value === saved[k]))
            )
                preferences[k] = saved[k].slice(0, 60);
        }
    } catch (error) {
        Object.assign(preferences, preferenceDefaults);
        console.warn("No se pudieron recuperar las preferencias.", error);
        settingsEl("pref-status").textContent =
            "No se pudieron recuperar las preferencias. Se utilizan los valores predeterminados.";
    }
    for (const k of Object.keys(preferences)) {
        const el = settingsEl("pref-" + k);
        el.value = preferences[k];
        el.addEventListener("change", () => {
            preferences[k] = el.value;
            savePreferences();
        });
    }
    settingsEl("pref-reset").onclick = () => {
        Object.assign(preferences, preferenceDefaults);
        for (const k of Object.keys(preferences)) settingsEl("pref-" + k).value = preferences[k];
        savePreferences();
    };
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyPreferences);
    applyPreferences();
    sharedState.refreshBackupLast();
    selectSettingsTab("general");
}
function selectSettingsTab(key) {
    document
        .querySelectorAll("[data-settings-panel]")
        .forEach((el) => (el.hidden = el.dataset.settingsPanel !== key));
    document
        .querySelectorAll("[data-settings-tab]")
        .forEach((el) => el.setAttribute("aria-pressed", String(el.dataset.settingsTab === key)));
    if (key === "storage") refreshSettingsStorage();
    if (key === "security") sharedState.refreshBackupLast();
}
for (const el of document.querySelectorAll("[data-settings-tab]"))
    el.onclick = () => selectSettingsTab(el.dataset.settingsTab);
function storageRows(id, rows) {
    const el = settingsEl(id);
    el.replaceChildren();
    for (const [name, size] of rows) {
        const row = document.createElement("p");
        row.textContent = name + " — " + formatFileSize(size);
        el.append(row);
    }
    if (!rows.length) el.textContent = "Sin documentos.";
}
function renderFormatStorage(documents, total) {
    const groups = new Map(
        [...fileFormats, { id: "other", label: "Otros" }].map((format) => [
            format.id,
            { label: format.label, count: 0, bytes: 0 },
        ]),
    );
    for (const doc of documents) {
        const group = groups.get(documentFormat(doc).id) || groups.get("other");
        group.count += 1;
        group.bytes += doc.file?.size || 0;
    }
    const container = settingsEl("storage-formats");
    container.replaceChildren();
    const percent = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
    const rows = [...groups.values()]
        .filter((group) => group.count > 0)
        .sort((a, b) => b.bytes - a.bytes || a.label.localeCompare(b.label, "es"));
    if (!rows.length) container.textContent = "Sin documentos.";
    for (const group of rows) {
        const share = total ? (100 * group.bytes) / total : 0;
        const row = document.createElement("div");
        row.className = "storage-format-row";
        const heading = document.createElement("div");
        heading.className = "storage-format-heading";
        const label = document.createElement("strong");
        label.textContent = group.label;
        const detail = document.createElement("span");
        detail.textContent = `${group.count} ${group.count === 1 ? "archivo" : "archivos"} · ${formatFileSize(group.bytes)} · ${percent.format(share)} %`;
        heading.append(label, detail);
        const meter = document.createElement("progress");
        meter.max = 100;
        meter.value = share;
        meter.setAttribute("aria-label", `Porcentaje del espacio de archivos: ${group.label}`);
        row.append(heading, meter);
        container.append(row);
    }
}
async function refreshSettingsStorage() {
    try {
        const { documents, categories } = await EncuentraloDB.snapshot();
        const size = (d) => d.file?.size || 0;
        const sum = (ds) => ds.reduce((n, d) => n + size(d), 0);
        settingsEl("storage-total").textContent = formatFileSize(sum(documents)) + " en archivos";
        renderFormatStorage(documents, sum(documents));
        storageRows(
            "storage-categories",
            categories.map((c) => [c.name, sum(documents.filter((d) => d.categoryId === c.id))]),
        );
        storageRows(
            "storage-largest",
            [...documents]
                .sort((a, b) => size(b) - size(a))
                .slice(0, 5)
                .map((d) => [d.name, size(d)]),
        );
        const estimate = await navigator.storage?.estimate?.();
        const bar = settingsEl("storage-progress");
        bar.hidden = !estimate?.quota;
        if (estimate?.quota) {
            bar.value = Math.min(100, (100 * estimate.usage) / estimate.quota);
            settingsEl("storage-quota").textContent =
                "Cuota estimada del navegador: " +
                formatFileSize(estimate.quota) +
                " · disponible: " +
                formatFileSize(Math.max(0, estimate.quota - estimate.usage));
        } else settingsEl("storage-quota").textContent = "Cuota no disponible.";
        const persistent = await navigator.storage?.persisted?.();
        settingsEl("storage-persist").textContent = persistent
            ? "Almacenamiento persistente concedido."
            : "Persistencia no concedida o no disponible.";
        settingsEl("storage-request").disabled = !!persistent || !navigator.storage?.persist;
    } catch (e) {
        settingsEl("storage-quota").textContent =
            "No se pudieron consultar todas las estadísticas.";
        console.error(e);
    }
}
settingsEl("storage-refresh").onclick = refreshSettingsStorage;
settingsEl("storage-request").onclick = async () => {
    try {
        await navigator.storage.persist();
        await refreshSettingsStorage();
    } catch {
        settingsEl("storage-persist").textContent = "No se pudo solicitar persistencia.";
    }
};
settingsEl("settings-delete").onclick = async () => {
    if (settingsOperationBusy()) return;
    const accepted = await confirmDialog({
        title: "¿Eliminar todos los datos?",
        message: "Se borrarán todos los documentos, la papelera y las categorías personalizadas.",
        confirmLabel: "Eliminar todo",
        danger: true,
        requireText: "ELIMINAR",
    });
    if (!accepted || settingsOperationBusy()) return;
    sharedState.deletingAll = true;
    const button = settingsEl("settings-delete");
    button.disabled = true;
    const controls = ["backup-export", "backup-import", "backup-file", "backup-mode"].map(
        settingsEl,
    );
    const states = controls.map((e) => e.disabled);
    controls.forEach((e) => (e.disabled = true));
    try {
        await clearDocumentData();
        await refreshCategories();
        await refreshDocuments();
        await refreshSettingsStorage();
        settingsEl("settings-delete-status").textContent = "Datos documentales eliminados.";
    } catch (e) {
        console.error("Error al eliminar los datos documentales:", e);
        settingsEl("settings-delete-status").textContent =
            "No se pudo completar o actualizar la eliminación. Recarga para comprobar.";
    } finally {
        sharedState.deletingAll = false;
        button.disabled = false;
        controls.forEach((e, i) => (e.disabled = states[i]));
    }
};

export { initializeSettings, refreshSettingsStorage, updateBackupReminder };
