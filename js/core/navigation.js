import { categoryName } from "../features/categories.js";
import { updateSearchControls, resetSearchControls } from "../features/search.js";
import { settingsOperationBusy, refreshSettingsStorage } from "../features/settings.js";
import { sharedState } from "./state.js";
import { closeDocumentMenus } from "../features/document-actions.js";
import { loadDocuments } from "../features/documents.js";

const menuToggle = document.getElementById("menu-toggle");
const sidebarOverlay = document.getElementById("sidebar-overlay");
const sidebar = document.getElementById("sidebar");
const mainScroll = document.getElementById("main-scroll");
const mobileLayout = window.matchMedia("(max-width: 750px)");

function openMenu() {
    document.body.classList.add("sidebar-open");
    menuToggle.setAttribute("aria-expanded", "true");
    menuToggle.setAttribute("aria-label", "Cerrar menú");
    mainScroll.inert = true;
    sidebar.querySelector(".nav-item")?.focus();
}

function closeMenu() {
    const wasOpen = document.body.classList.contains("sidebar-open");
    document.body.classList.remove("sidebar-open");
    mainScroll.inert = false;
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Abrir menú");
    if (wasOpen && mobileLayout.matches) menuToggle.focus();
}

menuToggle.addEventListener("click", () => {
    const isOpen = document.body.classList.contains("sidebar-open");

    if (isOpen) {
        closeMenu();
    } else {
        openMenu();
    }
});

sidebarOverlay.addEventListener("click", closeMenu);

// Cerrar el menú pulsando Escape
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
        closeMenu();
    }
});

// Cerrar el menú si se cambia a una pantalla grande
window.addEventListener("resize", () => {
    if (window.innerWidth > 750) {
        closeMenu();
    }
});

// ==========================
// NAVEGACIÓN DE LA APLICACIÓN
// ==========================

let currentView = "home";
let currentCategory = null;

const HOME_DOCUMENT_LIMIT = 5;
const RECENT_DOCUMENT_DAYS = 30;

const pageTitle = document.getElementById("page-title");
const pageEyebrow = document.getElementById("page-eyebrow");
const pageDescription = document.getElementById("page-description");

const breadcrumbCurrent = document.getElementById("breadcrumb-current");

const dashboardStats = document.getElementById("dashboard-stats");

const documentsSectionTitle = document.getElementById("documents-section-title");

const documentsSectionDescription = document.getElementById("documents-section-description");

const viewAllDocuments = document.getElementById("view-all-documents");

// Información de cada sección

const viewSettings = {
    home: {
        title: "Todos tus documentos, en un solo lugar.",
        eyebrow: "TU ESPACIO PERSONAL",
        description: "Organiza, guarda y encuentra fácilmente todo lo que necesitas.",
        breadcrumb: "Panel principal",
        sectionTitle: "Documentos recientes",
        sectionDescription: "Accede rápidamente a tus últimos documentos.",
    },

    all: {
        title: "Todos los documentos",
        eyebrow: "TU ARCHIVO PERSONAL",
        description: "Consulta y gestiona todos tus documentos almacenados.",
        breadcrumb: "Todos los documentos",
        sectionTitle: "Mis documentos",
        sectionDescription: "Todos los archivos guardados en este dispositivo.",
    },

    favorites: {
        title: "Favoritos",
        eyebrow: "DOCUMENTOS DESTACADOS",
        description: "Accede rápidamente a tus documentos más importantes.",
        breadcrumb: "Favoritos",
        sectionTitle: "Mis favoritos",
        sectionDescription: "Documentos que has marcado con una estrella.",
    },

    recent: {
        title: "Recientes",
        eyebrow: "ACTIVIDAD RECIENTE",
        description: "Consulta los documentos que has añadido recientemente.",
        breadcrumb: "Recientes",
        sectionTitle: "Últimos 30 días",
        sectionDescription: "Documentos incorporados durante los últimos 30 días.",
    },
};

// Actualizar la interfaz de navegación

function updateNavigation() {
    const isHome = currentView === "home";
    const inSettings = currentView === "settings";
    document.getElementById("documents-dashboard").hidden = inSettings;
    document.getElementById("settings-page").hidden = !inSettings;
    if (inSettings) {
        breadcrumbCurrent.textContent = "Configuración";
        sidebar.querySelectorAll("[data-view]").forEach((link) => {
            const active = link.dataset.view === "settings";
            link.classList.toggle("active", active);
            if (active) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        });
        return;
    }

    const settings =
        currentView === "category"
            ? {
                  title: categoryName(currentCategory),
                  eyebrow: "CATEGORÍAS",
                  description: "Organiza y consulta los documentos de esta categoría.",
                  breadcrumb: categoryName(currentCategory),
                  sectionTitle: "Documentos de " + categoryName(currentCategory),
                  sectionDescription: "Archivos asociados a esta categoría.",
              }
            : viewSettings[currentView];

    document.body.dataset.view = currentView;

    pageEyebrow.textContent = settings.eyebrow;

    pageTitle.textContent = settings.title;

    if (isHome) {
        pageTitle.replaceChildren(
            "Todos tus documentos,",
            document.createElement("br"),
            "en un solo lugar.",
        );
    }

    pageDescription.textContent = settings.description;

    breadcrumbCurrent.textContent = settings.breadcrumb;

    documentsSectionTitle.textContent = settings.sectionTitle;

    documentsSectionDescription.textContent = settings.sectionDescription;

    dashboardStats.hidden = !isHome;

    viewAllDocuments.hidden = !isHome;
    updateSearchControls();

    // Actualizar opción activa del menú

    sidebar.querySelectorAll("[data-view]").forEach((link) => {
        const isActive =
            link.dataset.view === currentView &&
            (currentView !== "category" || link.dataset.category === currentCategory);

        link.classList.toggle("active", isActive);

        if (isActive) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    });
}

// Cambiar de sección

async function navigateTo(view, category = null) {
    const validViews = ["home", "all", "favorites", "recent", "category", "settings"];

    if (!validViews.includes(view)) {
        return;
    }

    if (view === "category" && !category) {
        return;
    }

    if (settingsOperationBusy()) return;
    resetSearchControls();
    sharedState.searchDocumentsCache = null;
    currentView = view;

    currentCategory = view === "category" ? category : null;

    closeMenu();

    closeDocumentMenus();

    updateNavigation();
    document.getElementById("main-scroll").scrollTop = 0;

    if (currentView === "settings") {
        await refreshSettingsStorage();
        return;
    }
    await loadDocuments();
}

// Navegación desde el menú lateral

sidebar.addEventListener("click", (event) => {
    const link = event.target.closest("[data-view]");

    if (!link) {
        return;
    }

    event.preventDefault();

    navigateTo(link.dataset.view, link.dataset.category || null);
    if (!document.body.classList.contains("sidebar-open")) mainScroll.focus();
});

// Navegación desde Ver todos

viewAllDocuments.addEventListener("click", (event) => {
    event.preventDefault();

    navigateTo("all");
    mainScroll.focus();
});

export {
    closeMenu,
    currentView,
    currentCategory,
    navigateTo,
    updateNavigation,
    HOME_DOCUMENT_LIMIT,
    RECENT_DOCUMENT_DAYS,
    documentsSectionTitle,
    documentsSectionDescription,
    viewAllDocuments,
};
