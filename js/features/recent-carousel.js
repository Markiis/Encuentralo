// Carrusel manual de documentos recientes. No utiliza temporizadores ni librerías.
export function renderRecentCarousel(container, documents, createItem, closeMenus, selectedId) {
    let index = Math.max(
        0,
        documents.findIndex((entry) => String(entry.id) === selectedId),
    );
    const region = document.createElement("div");
    region.className = "recent-carousel";
    region.setAttribute("role", "region");
    region.setAttribute("aria-roledescription", "carrusel");
    region.setAttribute("aria-label", "Últimos documentos añadidos");
    const slide = document.createElement("div");
    slide.className = "recent-carousel-slide";
    const controls = document.createElement("div");
    controls.className = "recent-carousel-controls";
    const status = document.createElement("span");
    status.setAttribute("aria-live", "polite");
    status.setAttribute("aria-atomic", "true");
    const makeButton = (label, direction, jump = false) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "recent-carousel-arrow";
        button.setAttribute("aria-label", label);
        button.title = label;
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        const attributes = {
            width: "20",
            height: "20",
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            "stroke-width": "2",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "aria-hidden": "true",
            focusable: "false",
        };
        for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, value);
        const appendPath = (data) => {
            const path = document.createElementNS(ns, "path");
            path.setAttribute("d", data);
            svg.append(path);
        };
        appendPath(direction < 0 ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6");
        if (jump) appendPath(direction < 0 ? "M5 6v12" : "M19 6v12");
        button.append(svg);
        button.addEventListener("click", () => {
            const target = jump ? (direction < 0 ? 0 : documents.length - 1) : index + direction;
            goTo(target);
        });
        return button;
    };
    const first = makeButton("Primer documento", -1, true);
    const last = makeButton("Último documento", 1, true);
    const previous = makeButton("Documento anterior", -1);
    const next = makeButton("Documento siguiente", 1);
    const dots = document.createElement("span");
    dots.className = "recent-carousel-dots";
    dots.setAttribute("aria-hidden", "true");
    documents.forEach(() => dots.append(document.createElement("span")));
    function show(direction = 0) {
        closeMenus();
        const item = createItem(documents[index]);
        slide.replaceChildren(item);
        region.dataset.selectedId = String(documents[index].id);
        status.textContent = `${index + 1} / ${documents.length}`;
        first.setAttribute("aria-disabled", String(index === 0));
        last.setAttribute("aria-disabled", String(index === documents.length - 1));
        previous.setAttribute("aria-disabled", String(index === 0));
        next.setAttribute("aria-disabled", String(index === documents.length - 1));
        Array.from(dots.children).forEach((dot, i) => dot.classList.toggle("active", i === index));
        if (direction && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            item.animate(
                [
                    { transform: `translateX(${direction * 18}px)`, opacity: 0.35 },
                    { transform: "translateX(0)", opacity: 1 },
                ],
                { duration: 250, easing: "ease-out" },
            );
        }
    }
    function move(direction) {
        goTo(index + direction);
    }
    function goTo(target) {
        if (target < 0 || target >= documents.length || target === index) return;
        const direction = Math.sign(target - index);
        index = target;
        show(direction);
    }
    controls.append(first, previous, dots, status, next, last);
    controls.hidden = documents.length < 2;
    region.append(slide, controls);
    region.addEventListener("keydown", (event) => {
        if (
            !controls.contains(event.target) ||
            !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
        )
            return;
        event.preventDefault();
        if (event.key === "Home") goTo(0);
        else if (event.key === "End") goTo(documents.length - 1);
        else move(event.key === "ArrowLeft" ? -1 : 1);
    });
    let touch = null;
    let suppressClick = false;
    slide.addEventListener(
        "touchstart",
        (event) => {
            suppressClick = false;
            touch =
                event.touches.length === 1
                    ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
                    : null;
        },
        { passive: true },
    );
    slide.addEventListener("touchcancel", () => {
        touch = null;
    });
    slide.addEventListener(
        "touchend",
        (event) => {
            if (!touch || event.touches.length) {
                touch = null;
                return;
            }
            const dx = event.changedTouches[0].clientX - touch.x;
            const dy = event.changedTouches[0].clientY - touch.y;
            touch = null;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                suppressClick = true;
                move(dx < 0 ? 1 : -1);
            }
        },
        { passive: true },
    );
    slide.addEventListener(
        "click",
        (event) => {
            if (suppressClick) {
                event.preventDefault();
                event.stopPropagation();
                suppressClick = false;
            }
        },
        true,
    );
    container.append(region);
    show();
}
