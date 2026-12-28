import { createDocumentElement } from "./dom.js";

export function toast(message, { label, action, duration = 6000 } = {}) {
    const item = createDocumentElement("div", "toast");
    item.append(createDocumentElement("p", "", message));
    let timer;
    const dismiss = () => {
        clearTimeout(timer);
        item.remove();
    };
    if (action) {
        const button = createDocumentElement("button", "toast-action", label);
        button.type = "button";
        button.addEventListener("click", async () => {
            dismiss();
            await action();
        });
        item.append(button);
    }
    const start = () => (timer = setTimeout(dismiss, duration));
    // No ocultar mientras se está leyendo o a punto de pulsar.
    item.addEventListener("pointerenter", () => clearTimeout(timer));
    item.addEventListener("focusin", () => clearTimeout(timer));
    item.addEventListener("pointerleave", start);
    item.addEventListener("focusout", start);
    document.getElementById("toasts").append(item);
    start();
}

export function download(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function confirmDialog({ title, message, confirmLabel = "Aceptar", danger, requireText }) {
    const $ = (id) => document.getElementById(id);
    const dialog = $("confirm-dialog"),
        form = $("confirm-form"),
        input = $("confirm-text"),
        accept = $("confirm-accept");
    if (dialog.open) return Promise.resolve(false);
    $("confirm-title").textContent = title;
    $("confirm-message").textContent = message;
    accept.textContent = confirmLabel;
    accept.classList.toggle("danger", !!danger);
    accept.classList.toggle("primary", !danger);
    $("confirm-text-group").hidden = !requireText;
    $("confirm-text-label").textContent = requireText
        ? `Escribe ${requireText} para confirmar`
        : "";
    input.value = "";
    accept.disabled = !!requireText;
    input.oninput = () => (accept.disabled = input.value !== requireText);
    form.onsubmit = (event) => {
        event.preventDefault();
        if (!accept.disabled) dialog.close("ok");
    };
    $("confirm-cancel").onclick = () => dialog.close("");
    dialog.returnValue = "";
    dialog.showModal();
    (requireText ? input : $("confirm-cancel")).focus();
    return new Promise((resolve) => {
        dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), {
            once: true,
        });
    });
}
