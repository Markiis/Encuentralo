const slugs = {
    home: "inicio",
    all: "documentos",
    due: "vencimientos",
    favorites: "favoritos",
    recent: "recientes",
    trash: "papelera",
    settings: "ajustes",
};

export function routeFor(view, category = null) {
    if (view === "category") return "#/categoria/" + encodeURIComponent(category);
    return "#/" + (slugs[view] || slugs.home);
}

export function parseRoute(hash) {
    const [, slug, id] = /^#\/([a-z]+)(?:\/(.+))?$/.exec(hash) || [];
    if (slug === "categoria" && id) {
        try {
            return { view: "category", category: decodeURIComponent(id) };
        } catch {
            return null;
        }
    }
    const view = Object.keys(slugs).find((key) => slugs[key] === slug);
    return view && !id ? { view, category: null } : null;
}
