import { sharedState, settingsOperationBusy } from "./state.js";
import { parseRoute, routeFor } from "./routes.js";

const menuToggle = document.getElementById("menu-toggle");
const sidebar = document.getElementById("sidebar");
const mainScroll = document.getElementById("main-scroll");
const mobileLayout = window.matchMedia("(max-width: 800px)");
let onRoute = () => {};

function setMenu(open) {
    const wasOpen = document.body.classList.contains("sidebar-open");
    document.body.classList.toggle("sidebar-open", open);
    mainScroll.inert = open;
    menuToggle.setAttribute("aria-expanded", String(open));
    if (open) sidebar.querySelector(".nav-item")?.focus();
    else if (wasOpen && mobileLayout.matches) menuToggle.focus();
}
const closeMenu = () => setMenu(false);

function apply() {
    const route = parseRoute(location.hash);
    if (!route) return;
    if (settingsOperationBusy()) {
        history.replaceState(null, "", routeFor(sharedState.view, sharedState.category));
        return;
    }
    const known = sharedState.categories.some((c) => c.id === route.category);
    if (route.view === "category" && !known) {
        history.replaceState(null, "", routeFor("all"));
        route.view = "all";
        route.category = null;
    }
    closeMenu();
    for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
    sharedState.view = route.view;
    sharedState.category = route.category;
    document.body.dataset.view = route.view;
    mainScroll.scrollTop = 0;
    onRoute();
}

function navigateTo(view, category = null) {
    const hash = routeFor(view, category);
    if (location.hash === hash) apply();
    else location.hash = hash;
}

function initializeNavigation(handler) {
    onRoute = handler;
    for (const link of document.querySelectorAll("a[data-view]"))
        link.href = routeFor(link.dataset.view, link.dataset.category);
    menuToggle.addEventListener("click", () =>
        setMenu(!document.body.classList.contains("sidebar-open")),
    );
    document.getElementById("sidebar-overlay").addEventListener("click", closeMenu);
    sidebar.addEventListener("click", (event) => {
        if (event.target.closest("a[data-view]")) closeMenu();
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !document.querySelector("dialog[open]")) closeMenu();
    });
    mobileLayout.addEventListener("change", closeMenu);
    window.addEventListener("hashchange", apply);
    if (!parseRoute(location.hash))
        history.replaceState(null, "", routeFor(sharedState.preferences.view));
    apply();
}

export { closeMenu, navigateTo, initializeNavigation };
