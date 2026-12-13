function closeDocumentMenus() {
    document.querySelectorAll(".document-actions-menu").forEach((menu) => {
        menu.hidden = true;
    });

    document.querySelectorAll(".document-actions-toggle").forEach((button) => {
        button.setAttribute("aria-expanded", "false");
    });
}

// Cerrar menús al pulsar fuera

document.addEventListener("click", (event) => {
    if (!event.target.closest(".document-actions")) {
        closeDocumentMenus();
    }
});

// Cerrar menús con Escape

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        const openMenu = document.querySelector('.document-actions-toggle[aria-expanded="true"]');

        if (openMenu) {
            closeDocumentMenus();

            openMenu.focus();
        }
    }
});

// Descargar directamente el archivo original

function downloadOriginalDocument(documentData) {
    if (!(documentData.file instanceof Blob)) {
        alert("No se ha podido recuperar el archivo.");

        return;
    }

    const url = URL.createObjectURL(documentData.file);

    const link = document.createElement("a");

    link.href = url;

    link.download = documentData.fileName;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 10000);
}

export { closeDocumentMenus, downloadOriginalDocument };
