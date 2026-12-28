const ns = "http://www.w3.org/2000/svg";

// Iconos del sprite definido en index.html.
export function createIcon(name) {
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "ui-icon");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const use = document.createElementNS(ns, "use");
    use.setAttribute("href", "#i-" + name);
    svg.append(use);
    return svg;
}

export function setIcon(element, name) {
    element.replaceChildren(createIcon(name));
}
