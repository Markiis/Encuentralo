import test from "node:test";
import assert from "node:assert/strict";
import { buildCalendar, dueInfo, isValidDueDate } from "../js/utils/due-dates.js";
import { parseRoute, routeFor } from "../js/core/routes.js";
import { formatFileSize } from "../js/utils/formatters.js";
import { contentSnippet, normalizeSearch } from "../js/utils/text-search.js";

const now = new Date(2026, 11, 28, 23, 30);

test("dueInfo cuenta días naturales en hora local", () => {
    assert.equal(dueInfo("2026-12-28", now).days, 0);
    assert.equal(dueInfo("2026-12-27", now).level, "overdue");
    assert.equal(dueInfo("2027-01-27", now).level, "soon");
    assert.equal(dueInfo("2027-01-28", now).level, "later");
    assert.equal(dueInfo("2026-12-29", now).label, "Vence mañana");
    assert.equal(dueInfo("", now), null);
    assert.equal(dueInfo("2026-02-30", now), null);
});

test("isValidDueDate rechaza fechas inexistentes", () => {
    assert.ok(isValidDueDate("2028-02-29"));
    assert.ok(!isValidDueDate("2027-02-29"));
    assert.ok(!isValidDueDate("29/02/2028"));
    assert.ok(!isValidDueDate(20280229));
});

test("buildCalendar genera un evento por vencimiento y escapa el texto", () => {
    const ics = buildCalendar(
        [
            { id: 1, name: "Seguro; coche, " + "ñ".repeat(80), dueDate: "2026-12-31" },
            { id: 2, name: "Sin fecha" },
        ],
        now,
    );
    assert.equal(ics.match(/BEGIN:VEVENT/g).length, 1);
    assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\n/);
    assert.match(ics, /DTEND;VALUE=DATE:20270101\r\n/);
    assert.match(ics, /SUMMARY:Vence: Seguro\\; coche\\, /);
    for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
});

test("las rutas van y vuelven", () => {
    for (const view of ["home", "all", "favorites", "recent", "due", "trash", "settings"])
        assert.deepEqual(parseRoute(routeFor(view)), { view, category: null });
    assert.deepEqual(parseRoute(routeFor("category", "a b/c")), {
        view: "category",
        category: "a b/c",
    });
    for (const hash of ["", "#main-scroll", "#/nada", "#/categoria/", "#/categoria/%E0%A4%A"])
        assert.equal(parseRoute(hash), null);
});

test("la búsqueda ignora acentos y devuelve el fragmento original", () => {
    assert.equal(normalizeSearch("Póliza ÁRBOL"), "poliza arbol");
    const text = "x".repeat(100) + " La póliza del vehículo caduca pronto " + "y".repeat(100);
    const snippet = contentSnippet(text, ["poliza"]);
    assert.match(snippet, /La póliza del vehículo/);
    assert.ok(snippet.startsWith("…") && snippet.endsWith("…"));
    assert.equal(contentSnippet(text, ["ausente"]), "");
    assert.equal(contentSnippet(undefined, ["a"]), "");
});

test("los tamaños usan la unidad adecuada y coma decimal", () => {
    assert.equal(formatFileSize(0), "0 B");
    assert.equal(formatFileSize(1536), "1,5 KB");
    assert.equal(formatFileSize(94473 * 1024 * 1024), "92,3 GB");
});

test("el fragmento acierta aunque la coincidencia esté muy al fondo y con acentos", () => {
    const text = "Número de teléfono. ".repeat(3000) + "Garantía válida hasta 2030.";
    assert.match(contentSnippet(text, ["garantia"]), /Garantía válida hasta 2030\.$/);
});
