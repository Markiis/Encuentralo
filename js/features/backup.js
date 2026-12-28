import { encryptBackup, decryptBackup } from "../utils/backup-crypto.js";
import { validateFile } from "../utils/file-validation.js";
import { exportZip, readZip, fingerprint } from "../utils/backup-zip.js";
import { backupLimits, validateBackup } from "../utils/backup-validation.js";
import { sharedState, settingsOperationBusy } from "../core/state.js";
import { refreshDocuments } from "../core/document-refresh.js";
import { confirmDialog, toast } from "../utils/ui.js";
import { EncuentraloDB } from "../core/database.js";
import { updateBackupReminder, refreshSettingsStorage } from "./settings.js";
import { refreshCategories } from "./categories.js";

(() => {
    const $ = (id) => document.getElementById(id);
    const file = $("backup-file"),
        mode = $("backup-mode"),
        status = $("backup-status"),
        summary = $("backup-summary"),
        restore = $("backup-import"),
        exp = $("backup-export");
    const encryptedExport = $("backup-encrypted-export"),
        password = $("backup-password"),
        confirmation = $("backup-password-confirm"),
        importPassword = $("backup-import-password");
    const validateEncrypted = $("backup-validate-encrypted");
    let pending = null,
        busy = false;
    const limit = backupLimits.legacyBytes;
    const exportStatus = $("backup-export-status");
    const toggles = document.querySelectorAll("[data-password-toggle]");
    function validPassword() {
        return password.value.length >= 12 && password.value === confirmation.value;
    }
    function updatePassword() {
        encryptedExport.disabled = busy || !validPassword();
    }
    function message(element, value, error = false) {
        element.textContent = value;
        element.classList.toggle("backup-error", error);
    }
    function resetVisibility(input) {
        input.type = "password";
        const toggle = document.querySelector(`[data-password-toggle="${input.id}"]`);
        toggle.textContent = "Mostrar";
        toggle.setAttribute("aria-pressed", "false");
    }
    toggles.forEach((toggle) => {
        toggle.addEventListener("click", () => {
            const input = $(toggle.dataset.passwordToggle);
            if (input.type === "text") resetVisibility(input);
            else {
                input.type = "text";
                toggle.textContent = "Ocultar";
                toggle.setAttribute("aria-pressed", "true");
            }
        });
    });
    function passwordChanged() {
        updatePassword();
        message(
            exportStatus,
            !password.value && !confirmation.value
                ? ""
                : password.value.length < 12
                  ? "Introduce al menos 12 caracteres."
                  : password.value !== confirmation.value
                    ? "Las contraseñas deben coincidir."
                    : "",
            !validPassword(),
        );
    }
    password.addEventListener("input", passwordChanged);
    confirmation.addEventListener("input", passwordChanged);
    updatePassword();
    function updateImportValidation() {
        const encrypted = file.files[0]?.name.toLowerCase().endsWith(".ecl");
        validateEncrypted.hidden = !encrypted || !!pending;
        validateEncrypted.disabled = busy || !encrypted || importPassword.value.length < 12;
    }
    importPassword.addEventListener("input", updateImportValidation);
    function lock(value) {
        busy = value;
        file.disabled = mode.disabled = exp.disabled = value;
        encryptedExport.disabled =
            password.disabled =
            confirmation.disabled =
            importPassword.disabled =
                value;
        toggles.forEach((toggle) => (toggle.disabled = value));
        updatePassword();
        sharedState.backupBusy = value;
        document.getElementById("settings-delete").disabled = value;
        restore.disabled = value || !pending;
        updateImportValidation();
    }
    function last() {
        try {
            const v = localStorage.getItem("encuentralo-last-export");
            $("backup-last").textContent = v
                ? "Última descarga iniciada: " + new Date(v).toLocaleString("es-ES")
                : "Todavía no se ha exportado una copia.";
        } catch {
            $("backup-last").textContent = "Fecha no disponible.";
        }
    }
    sharedState.backupBusy = false;
    sharedState.refreshBackupLast = last;
    async function download(encrypted) {
        if (busy || settingsOperationBusy()) return;
        if (encrypted && !validPassword()) return;
        const secret = password.value;
        lock(true);
        message(exportStatus, "Preparando copia…");
        try {
            if (encrypted && !globalThis.crypto?.subtle)
                throw new Error(
                    "Abre la aplicación mediante localhost o HTTPS para cifrar copias.",
                );
            const data = await EncuentraloDB.snapshot();
            validateBackup({ ...data, format: "encuentralo-backup", version: 2 }, true);
            let blob = await exportZip(data, (done, total) => {
                exportStatus.textContent = `Preparando copia: ${done} de ${total} archivos…`;
            });
            if (encrypted) {
                exportStatus.textContent = "Cifrando copia…";
                blob = await encryptBackup(blob, secret);
            }
            const url = URL.createObjectURL(blob),
                a = document.createElement("a");
            a.href = url;
            a.download =
                "encuentralo-" +
                new Date().toISOString().slice(0, 10) +
                (encrypted ? ".ecl" : ".zip");
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            let dateSaved = true;
            try {
                localStorage.setItem("encuentralo-last-export", new Date().toISOString());
            } catch (error) {
                dateSaved = false;
                console.warn("No se pudo registrar la fecha de exportación.", error);
            }
            if (encrypted) password.value = confirmation.value = "";
            last();
            updateBackupReminder();
            exportStatus.textContent = dateSaved
                ? "Descarga iniciada. Comprueba que el archivo se ha guardado."
                : "Descarga iniciada. Comprueba el archivo. No se pudo registrar la fecha.";
        } catch (e) {
            console.error("Error al exportar la copia:", e);
            message(exportStatus, "Error al exportar: " + e.message, true);
        } finally {
            if (encrypted) {
                resetVisibility(password);
                resetVisibility(confirmation);
            }
            lock(false);
            // La copia también se lanza desde el aviso de inicio, donde este texto no se ve.
            if (sharedState.view !== "settings") toast(exportStatus.textContent);
        }
    }
    exp.onclick = () => download(false);
    encryptedExport.onclick = () => download(true);
    async function validateSelectedFile() {
        if (busy || settingsOperationBusy()) return;
        message(status, "");
        pending = null;
        summary.textContent = "";
        lock(true);
        try {
            let f = file.files[0];
            if (!f) {
                status.textContent = "Selecciona una copia de seguridad.";
                return;
            }
            status.textContent = "Validando copia…";
            const encrypted = f.name.toLowerCase().endsWith(".ecl");
            if (encrypted) {
                status.textContent = "Descifrando copia…";
                f = await decryptBackup(f, importPassword.value);
            }
            if (encrypted || f.name.toLowerCase().endsWith(".zip")) {
                pending = await readZip(f, validateBackup, (done, total) => {
                    status.textContent = `Validando copia: ${done} de ${total} archivos…`;
                });
            } else {
                if (f.size > limit) throw new Error("La copia JSON supera 150 MiB.");
                pending = validateBackup(JSON.parse(await f.text()));
            }
            for (const d of pending.documents) await validateFile(d.file, d.fileName, d.fileType);
            const total = pending.documents.reduce((n, d) => n + d.fileSize, 0);
            summary.textContent = `Copia válida: ${pending.documents.length} documentos, ${pending.categories.length} categorías y ${(total / 1048576).toLocaleString("es-ES", { maximumFractionDigits: 2 })} MiB de archivos.`;
            status.textContent = "Selecciona el modo y pulsa Restaurar copia.";
        } catch (e) {
            pending = null;
            if (!file.files[0]?.name.toLowerCase().endsWith(".ecl")) file.value = "";
            message(status, "No se puede importar: " + e.message, true);
        } finally {
            if (pending) importPassword.value = "";
            resetVisibility(importPassword);
            lock(false);
        }
    }
    file.onchange = () => {
        if (busy || settingsOperationBusy()) return;
        pending = null;
        summary.textContent = "";
        restore.disabled = true;
        if (file.files[0]?.name.toLowerCase().endsWith(".ecl")) {
            message(status, "Introduce la contraseña y pulsa Validar copia cifrada.");
            updateImportValidation();
            return;
        }
        updateImportValidation();
        void validateSelectedFile();
    };
    validateEncrypted.onclick = () => {
        if (!validateEncrypted.disabled) void validateSelectedFile();
    };
    updateImportValidation();
    restore.onclick = async () => {
        if (busy || settingsOperationBusy() || !pending) return;
        const m = mode.value;
        const replace = m === "replace";
        const accepted = await confirmDialog({
            title: replace ? "¿Reemplazar todos los datos?" : "¿Combinar la copia?",
            message: replace
                ? "Se eliminarán TODOS los documentos, la papelera y las categorías actuales."
                : "Se añadirán los documentos de la copia que aún no tengas.",
            confirmLabel: replace ? "Reemplazar" : "Combinar",
            danger: replace,
        });
        if (!accepted || busy || settingsOperationBusy() || !pending) return;
        lock(true);
        message(status, "Restaurando…");
        let committed = false;
        try {
            if (m === "merge") {
                const snapshot = await EncuentraloDB.snapshot();
                pending.verifiedDuplicates = new Map();
                for (const d of snapshot.documents)
                    pending.verifiedDuplicates.set(d.id, await fingerprint(d.file));
                for (const d of pending.documents) d.fingerprint = await fingerprint(d.file);
            }
            const result = await EncuentraloDB.restore(pending, m);
            committed = true;
            pending = null;
            file.value = "";
            summary.textContent = "";
            await refreshCategories();
            await refreshDocuments();
            await refreshSettingsStorage();
            updateBackupReminder();
            status.textContent = `Restauración completada: ${result.added} incorporados, ${result.skipped} duplicados omitidos.`;
        } catch (e) {
            message(
                status,
                committed
                    ? "Datos restaurados. Recarga la página para actualizar la interfaz."
                    : "No se ha completado la restauración: " + e.message,
                !committed,
            );
        } finally {
            lock(false);
        }
    };
})();
