import { validateFile } from "../utils/file-validation.js";
import { acceptedExtensions } from "../utils/file-formats.js";
import { formatFileSize } from "../utils/formatters.js";
import { isValidDueDate } from "../utils/due-dates.js";
import { createDocumentElement } from "../utils/dom.js";
import { createIcon } from "../utils/icons.js";
import { toast } from "../utils/ui.js";
import { sharedState, categoryName, settingsOperationBusy } from "../core/state.js";
import { EncuentraloDB } from "../core/database.js";
import { refreshDocuments } from "../core/document-refresh.js";

const $ = (id) => document.getElementById(id);
const documentDialog = $("document-dialog");
const documentForm = $("document-form");
const fileInput = $("document-file");
const fileList = $("file-list");
const nameInput = $("document-name");
const nameGroup = $("document-name-group");
const categoryInput = $("document-category");
const dueInput = $("document-due");
const tagsInput = $("document-tags");
const descriptionInput = $("document-description");
const saveButton = $("save-document-button");
const formMessage = $("form-message");

let editingDocument = null;
let files = [];
let saving = false;

const baseName = (name) =>
    name
        .replace(/\.[^/.]+$/, "")
        .trim()
        .slice(0, 100) || "Documento";

function renderFiles() {
    fileList.replaceChildren();
    const shown = files.length
        ? files
        : editingDocument
          ? [{ name: editingDocument.fileName, size: editingDocument.fileSize }]
          : [];
    shown.forEach((file, index) => {
        const item = createDocumentElement("li", "");
        item.append(
            createDocumentElement("span", "file-name", file.name),
            createDocumentElement("span", "file-size", formatFileSize(file.size)),
        );
        if (files.length) {
            const remove = createDocumentElement("button", "icon-button small");
            remove.type = "button";
            remove.setAttribute("aria-label", "Quitar " + file.name);
            remove.append(createIcon("close"));
            remove.addEventListener("click", () => {
                if (saving) return;
                files.splice(index, 1);
                renderFiles();
            });
            item.append(remove);
        }
        fileList.append(item);
    });
    nameGroup.hidden = !editingDocument && files.length > 1;
}

function setFiles(selected) {
    if (saving || !selected.length) return;
    files = editingDocument ? selected.slice(0, 1) : [...files, ...selected];
    if (files.length === 1 && !nameInput.value.trim()) nameInput.value = baseName(files[0].name);
    formMessage.textContent = "";
    renderFiles();
}

function open(documentData, initialFiles = []) {
    if (settingsOperationBusy() || documentDialog.open) return;
    editingDocument = documentData;
    files = [];
    documentForm.reset();
    formMessage.textContent = "";
    fileInput.multiple = !documentData;
    $("document-form-title").textContent = documentData ? "Editar documento" : "Añadir documentos";
    $("document-form-subtitle").textContent = documentData
        ? "Modifica la información de tu documento."
        : "Puedes añadir varios archivos a la vez.";
    $("document-file-help").textContent = documentData
        ? "Si no eliges otro archivo, se conserva el actual."
        : "PDF, imágenes, Office, texto, datos, comprimidos, audio, vídeo y correo.";
    saveButton.textContent = documentData ? "Guardar cambios" : "Guardar";
    if (documentData) {
        nameInput.value = documentData.name;
        categoryInput.value = documentData.categoryId;
        dueInput.value = documentData.dueDate || "";
        tagsInput.value = (documentData.tags || []).join(", ");
        descriptionInput.value = documentData.description || "";
    } else categoryInput.value = sharedState.category || "otros";
    renderFiles();
    documentDialog.showModal();
    setFiles(initialFiles);
}

const openDocumentDialog = (initialFiles) => open(null, initialFiles);
const openEditDocumentDialog = (documentData) => open(documentData);

function setSaving(value) {
    saving = value;
    for (const id of ["save-document-button", "close-dialog", "cancel-dialog"])
        $(id).disabled = value;
    fileInput.disabled = value;
}

function readFields() {
    const tags = tagsInput.value
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
    if (tags.length > 100 || tags.some((tag) => tag.length > 100))
        throw new Error("Máximo 100 etiquetas de 100 caracteres.");
    if (dueInput.validity.badInput || (dueInput.value && !isValidDueDate(dueInput.value)))
        throw new Error("La fecha de vencimiento no es válida.");
    return {
        categoryId: categoryInput.value,
        category: categoryName(categoryInput.value),
        tags,
        description: descriptionInput.value.trim(),
        dueDate: dueInput.value,
    };
}

function saveError(error) {
    if (error.name === "QuotaExceededError")
        return "No queda espacio en el navegador. Libera espacio o vacía la papelera.";
    return error.message || "no se pudo guardar";
}

function fileData(file) {
    return {
        file,
        fileName: file.name,
        fileType: file.type || "application/octet-stream",
        fileSize: file.size,
    };
}

async function saveEdit(fields, name) {
    const now = new Date().toISOString();
    const selected = files[0];
    const data = {
        ...editingDocument,
        ...fields,
        ...(selected && fileData(selected)),
        name,
        updatedAt: now,
    };
    if (!data.dueDate) delete data.dueDate;
    if (selected) await validateFile(selected, data.fileName, data.fileType);
    await EncuentraloDB.update(data, {
        fileReplaced: !!selected,
        expectedUpdatedAt: editingDocument.updatedAt,
    });
}

// Cada archivo se guarda por separado: uno no válido no impide guardar el resto.
async function saveNew(fields) {
    const failures = [];
    const single = files.length === 1;
    let added = 0;
    for (const file of [...files]) {
        const now = new Date().toISOString();
        const data = {
            ...fields,
            ...fileData(file),
            name: single ? nameInput.value.trim() : baseName(file.name),
            favorite: false,
            createdAt: now,
            updatedAt: now,
        };
        if (!data.dueDate) delete data.dueDate;
        saveButton.textContent = `Guardando ${added + failures.length + 1}…`;
        try {
            await validateFile(file, data.fileName, data.fileType);
            await EncuentraloDB.save(data);
            files.splice(files.indexOf(file), 1);
            added++;
        } catch (error) {
            console.error("Error al guardar:", error);
            failures.push(`${file.name}: ${saveError(error)}`);
        }
    }
    // Pide al navegador que no borre los documentos si le falta espacio.
    if (added) navigator.storage?.persist?.().catch(() => {});
    return { added, failures };
}

async function submit(event) {
    event.preventDefault();
    if (saving) return;
    formMessage.textContent = "";
    const name = nameInput.value.trim();
    if (!editingDocument && !files.length) {
        formMessage.textContent = "Selecciona al menos un archivo.";
        return;
    }
    if ((editingDocument || files.length === 1) && !name) {
        formMessage.textContent = "Introduce un nombre válido.";
        return;
    }
    const label = saveButton.textContent;
    try {
        const fields = readFields();
        setSaving(true);
        saveButton.textContent = "Guardando…";
        if (editingDocument) {
            await saveEdit(fields, name);
            documentDialog.close();
            toast("Cambios guardados.");
        } else {
            const { added, failures } = await saveNew(fields);
            if (failures.length) {
                formMessage.textContent =
                    (added ? `Guardados: ${added}. ` : "") + "Sin guardar: " + failures.join(" · ");
                renderFiles();
            } else {
                documentDialog.close();
                toast(added === 1 ? "Documento añadido." : `${added} documentos añadidos.`);
            }
            if (!added) return;
        }
        await refreshDocuments();
    } catch (error) {
        console.error("Error al guardar:", error);
        formMessage.textContent = saveError(error);
    } finally {
        setSaving(false);
        saveButton.textContent = label;
    }
}

function initializeDropTarget() {
    const overlay = $("drop-overlay");
    const hasFiles = (event) => event.dataTransfer?.types.includes("Files");
    const accepts = () =>
        !document.querySelector("dialog[open]") || (documentDialog.open && !editingDocument);
    window.addEventListener("dragover", (event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        overlay.hidden = !accepts() || documentDialog.open;
    });
    window.addEventListener("dragleave", (event) => {
        if (!event.relatedTarget) overlay.hidden = true;
    });
    window.addEventListener("drop", (event) => {
        overlay.hidden = true;
        if (!hasFiles(event)) return;
        // Evita que el navegador abra el archivo y saque al usuario de la aplicación.
        event.preventDefault();
        if (!accepts()) return;
        const dropped = [...event.dataTransfer.files];
        if (documentDialog.open) setFiles(dropped);
        else openDocumentDialog(dropped);
    });
}

function initializeDocumentForm() {
    fileInput.accept = acceptedExtensions;
    for (const id of ["add-document-button", "add-first-document-button", "bottom-add"])
        $(id).addEventListener("click", () => openDocumentDialog());
    for (const id of ["close-dialog", "cancel-dialog"])
        $(id).addEventListener("click", () => {
            if (!saving) documentDialog.close();
        });
    documentDialog.addEventListener("cancel", (event) => {
        if (saving) event.preventDefault();
    });
    fileInput.addEventListener("change", () => {
        setFiles([...fileInput.files]);
        fileInput.value = "";
    });
    documentForm.addEventListener("submit", submit);
    initializeDropTarget();
}

export { initializeDocumentForm, openEditDocumentDialog };
