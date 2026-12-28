import { EncuentraloDB } from "../core/database.js";
import { refreshDocuments } from "../core/document-refresh.js";
import { toast, confirmDialog, download } from "../utils/ui.js";
import { zipFiles } from "../utils/backup-zip.js";

function closeDocumentMenus() {
    for (const menu of document.querySelectorAll(".document-actions-menu")) menu.hidden = true;
    for (const button of document.querySelectorAll(".document-actions-toggle"))
        button.setAttribute("aria-expanded", "false");
}

document.addEventListener("click", (event) => {
    if (!event.target.closest(".document-actions")) closeDocumentMenus();
});
document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const open = document.querySelector('.document-actions-toggle[aria-expanded="true"]');
    if (open) {
        closeDocumentMenus();
        open.focus();
    }
});

const count = (n) => (n === 1 ? "1 documento" : n + " documentos");

async function run(operation, failure) {
    try {
        await operation();
        await refreshDocuments();
        return true;
    } catch (error) {
        console.error(error);
        toast(failure);
        return false;
    }
}

function downloadOriginalDocument(documentData) {
    if (!(documentData.file instanceof Blob)) {
        toast("No se ha podido recuperar el archivo.");
        return;
    }
    download(documentData.file, documentData.fileName);
}

async function downloadDocuments(documents) {
    if (documents.length === 1) return downloadOriginalDocument(documents[0]);
    try {
        toast("Preparando descarga…", { duration: 2000 });
        download(await zipFiles(documents), "encuentralo-documentos.zip");
    } catch (error) {
        console.error(error);
        toast("No se pudo preparar la descarga. " + error.message);
    }
}

async function restoreDocuments(ids) {
    const done = await run(
        () => EncuentraloDB.restoreFromTrash(ids),
        "No se pudo restaurar desde la papelera.",
    );
    if (done) toast(count(ids.length) + (ids.length === 1 ? " restaurado." : " restaurados."));
}

async function trashDocuments(documents) {
    const ids = documents.map((d) => d.id);
    const done = await run(() => EncuentraloDB.trash(ids), "No se pudo mover a la papelera.");
    if (done)
        toast(count(ids.length) + " en la papelera.", {
            label: "Deshacer",
            action: () => restoreDocuments(ids),
            duration: 9000,
        });
}

async function deleteForever(documents) {
    const accepted = await confirmDialog({
        title: "¿Eliminar definitivamente?",
        message:
            (documents.length === 1
                ? `Se eliminará «${documents[0].name}».`
                : `Se eliminarán ${documents.length} documentos.`) +
            " Esta acción no se puede deshacer.",
        confirmLabel: "Eliminar",
        danger: true,
    });
    if (!accepted) return;
    await run(() => EncuentraloDB.removeMany(documents.map((d) => d.id)), "No se pudo eliminar.");
}

export {
    closeDocumentMenus,
    downloadOriginalDocument,
    downloadDocuments,
    trashDocuments,
    restoreDocuments,
    deleteForever,
};
