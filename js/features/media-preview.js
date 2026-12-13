const textLimit = 1024 * 1024;

export function mountTextPreview(container, file) {
    const panel = document.createElement("div");
    panel.className = "preview-text-panel";
    const status = document.createElement("p");
    status.className = "preview-text-status";
    status.setAttribute("role", "status");
    status.textContent = "Cargando texto…";
    const content = document.createElement("pre");
    content.className = "preview-text";
    content.tabIndex = 0;
    content.setAttribute("role", "region");
    content.setAttribute("aria-label", "Contenido del archivo de texto");
    panel.append(status, content);
    container.appendChild(panel);
    let active = true;

    async function readText() {
        try {
            const bytes = new Uint8Array(await file.slice(0, textLimit).arrayBuffer());
            if (!active) return;
            const encoding =
                bytes[0] === 255 && bytes[1] === 254
                    ? "utf-16le"
                    : bytes[0] === 254 && bytes[1] === 255
                      ? "utf-16be"
                      : "utf-8";
            const decoder = new TextDecoder(encoding);
            const value = decoder.decode(bytes, { stream: file.size > textLimit });
            content.textContent = value || "Archivo vacío.";
            status.textContent =
                file.size > textLimit
                    ? "Vista parcial: primer MiB. Descarga el archivo para leerlo completo."
                    : "Vista de texto sin formato.";
        } catch {
            if (active) status.textContent = "No se ha podido leer el texto. Descarga el original.";
        }
    }

    void readText();
    return () => {
        active = false;
    };
}

export function mountMediaPreview(container, file, fileName, family) {
    const types = {
        mp3: "audio/mpeg",
        wav: "audio/wav",
        ogg: "audio/ogg",
        m4a: "audio/mp4",
        mp4: "video/mp4",
        webm: "video/webm",
        mov: "video/quicktime",
    };
    const extension = fileName.toLowerCase().split(".").pop();
    const url = URL.createObjectURL(file.slice(0, file.size, types[extension] || ""));
    const panel = document.createElement("div");
    panel.className = "preview-media-panel";
    const player = document.createElement(family === "audio" ? "audio" : "video");
    player.controls = true;
    player.preload = "metadata";
    player.setAttribute("playsinline", "");
    player.setAttribute("aria-label", "Reproducir " + fileName);
    const status = document.createElement("p");
    status.className = "preview-media-status";
    status.setAttribute("role", "status");
    status.textContent = "Reproducción local";
    const onError = () => {
        status.textContent = "El navegador no puede reproducir este archivo. Descarga el original.";
        player.hidden = true;
    };
    player.addEventListener("error", onError);
    panel.append(player, status);
    container.appendChild(panel);
    player.src = url;
    return () => {
        player.removeEventListener("error", onError);
        player.pause();
        player.removeAttribute("src");
        player.load();
        URL.revokeObjectURL(url);
    };
}
