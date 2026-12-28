import { confirmDialog, toast } from "../utils/ui.js";

const status = document.getElementById("pwa-status");
const install = document.getElementById("pwa-install");
const update = document.getElementById("pwa-update");
let promptEvent;
window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptEvent = event;
    install.hidden = false;
});
install.addEventListener("click", async () => {
    if (!promptEvent) return;
    const event = promptEvent;
    promptEvent = null;
    install.hidden = true;
    try {
        await event.prompt();
    } catch (error) {
        console.warn("Instalación no disponible", error);
    }
});
window.addEventListener("appinstalled", () => {
    install.hidden = true;
    promptEvent = null;
});
async function initialize() {
    if (!window.isSecureContext || !("serviceWorker" in navigator)) {
        status.textContent =
            "El modo sin conexión requiere HTTPS o localhost y un navegador compatible.";
        return;
    }
    try {
        const registration = await navigator.serviceWorker.register(
            new URL("../../sw.js", import.meta.url),
        );
        let announced = false;
        const showUpdate = () => {
            update.hidden = !registration.waiting;
            // En la primera instalación no hay controlador: no es una actualización.
            if (registration.waiting && navigator.serviceWorker.controller && !announced) {
                announced = true;
                toast("Hay una versión nueva disponible.", {
                    label: "Actualizar",
                    action: () => update.click(),
                    duration: 15000,
                });
            }
        };
        showUpdate();
        registration.addEventListener("updatefound", () => {
            registration.installing?.addEventListener("statechange", showUpdate);
        });
        update.addEventListener("click", async () => {
            const accepted =
                registration.waiting &&
                (await confirmDialog({
                    title: "¿Aplicar la actualización?",
                    message: "Termina las operaciones abiertas antes de continuar.",
                    confirmLabel: "Actualizar",
                }));
            if (!accepted || !registration.waiting) return;
            navigator.serviceWorker.addEventListener(
                "controllerchange",
                () => window.location.reload(),
                { once: true },
            );
            registration.waiting.postMessage("ACTIVATE_UPDATE");
        });
        await navigator.serviceWorker.ready;
        status.textContent =
            "Recursos disponibles sin conexión. Conserva copias de seguridad de tus documentos.";
    } catch (error) {
        status.textContent =
            "No se pudo preparar el modo sin conexión. Comprueba la conexión y vuelve a cargar.";
        console.warn("Service worker", error);
    }
}
initialize();
