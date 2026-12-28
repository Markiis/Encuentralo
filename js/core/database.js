const DEFAULT_CATEGORIES = [
    { id: "facturas", name: "Facturas", color: "#5584ef" },
    { id: "garantias", name: "Garantías", color: "#40b98a" },
    { id: "contratos", name: "Contratos", color: "#f2a64a" },
    { id: "manuales", name: "Manuales", color: "#9a7be8" },
    { id: "otros", name: "Otros", color: "#a0a7b5" },
];
const DB_NAME = "encuentralo";
const DB_VERSION = 2;
const TRASH_DAYS = 30;
// Datos derivados del archivo: se recalculan y no viajan en las copias.
const INDEX_FIELDS = ["searchText", "thumb", "indexed"];

let dbPromise = null;

// Abrir o crear la base de datos
function openDatabase() {
    if (dbPromise) {
        return dbPromise;
    }

    dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;

            if (!db.objectStoreNames.contains("documents")) {
                const store = db.createObjectStore("documents", {
                    keyPath: "id",
                    autoIncrement: true,
                });

                store.createIndex("category", "category", {
                    unique: false,
                });

                store.createIndex("createdAt", "createdAt", {
                    unique: false,
                });

                store.createIndex("favorite", "favorite", {
                    unique: false,
                });
            }
            if (!db.objectStoreNames.contains("categories")) {
                const categories = db.createObjectStore("categories", { keyPath: "id" });
                categories.createIndex("normalizedName", "normalizedName", { unique: true });
                DEFAULT_CATEGORIES.forEach((c) =>
                    categories.add({ ...c, normalizedName: normalizeCategory(c.name) }),
                );
                const documents = event.target.transaction.objectStore("documents");
                documents.createIndex("categoryId", "categoryId");
                documents.openCursor().onsuccess = (e) => {
                    const cursor = e.target.result;
                    if (!cursor) return;
                    const data = cursor.value;
                    const category =
                        DEFAULT_CATEGORIES.find((c) => c.name === data.category) ||
                        DEFAULT_CATEGORIES[4];
                    cursor.update({ ...data, categoryId: category.id, category: category.name });
                    cursor.continue();
                };
            }
        };

        request.onsuccess = () => {
            request.result.onversionchange = () => {
                request.result.close();
                dbPromise = null;
            };
            resolve(request.result);
        };

        request.onerror = () => {
            dbPromise = null;
            reject(request.error);
        };

        request.onblocked = () => {
            console.warn("La base de datos está bloqueada por otra pestaña.");
        };
    });

    return dbPromise;
}

// Ejecutar una operación de escritura
async function writeDocument(operation) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction("documents", "readwrite");
        const store = transaction.objectStore("documents");

        const request = operation(store);

        transaction.oncomplete = () => {
            resolve(request.result);
        };

        transaction.onabort = () => {
            reject(transaction.error || new Error("Operación cancelada."));
        };
    });
}

// Guardar un documento nuevo
function saveDocument(data) {
    return persistDocument(data, false);
}

async function persistDocument(data, editing, { fileReplaced = false, expectedUpdatedAt } = {}) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(["documents", "categories"], "readwrite");
        const docs = tx.objectStore("documents");
        let result, failure;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () =>
            reject(failure || tx.error || new Error("Documento o categoría no disponible."));
        tx.objectStore("categories").get(data.categoryId).onsuccess = (e) => {
            const c = e.target.result;
            if (!c) {
                tx.abort();
                return;
            }
            const write = (previous) => {
                const record = { ...data, category: c.name, categoryId: c.id };
                if (editing) {
                    record.favorite = previous.favorite;
                    for (const key of [...INDEX_FIELDS, "deletedAt"]) {
                        delete record[key];
                        const stale = fileReplaced && key !== "deletedAt";
                        if (key in previous && !stale) record[key] = previous[key];
                    }
                }
                const req = editing ? docs.put(record) : docs.add(record);
                req.onsuccess = () => {
                    result = req.result;
                };
            };
            if (editing)
                docs.get(data.id).onsuccess = (e) => {
                    const previous = e.target.result;
                    const stale =
                        previous &&
                        expectedUpdatedAt !== undefined &&
                        previous.updatedAt !== expectedUpdatedAt;
                    if (stale)
                        failure = new Error(
                            "El documento ha cambiado en otra pestaña. Recarga y vuelve a editarlo.",
                        );
                    if (!previous || stale) {
                        tx.abort();
                        return;
                    }
                    write(previous);
                };
            else write();
        };
    });
}

// Obtener todos los documentos
async function getAllDocuments() {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction("documents", "readonly");
        const store = transaction.objectStore("documents");
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Actualizar un documento existente
function updateDocument(data, options) {
    return persistDocument(data, true, options);
}

// Modificar varios documentos en una sola transacción.
async function editDocuments(ids, change) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction("documents", "readwrite");
        const store = tx.objectStore("documents");
        let changed = 0;
        tx.oncomplete = () => resolve(changed);
        tx.onabort = () => reject(tx.error || new Error("Operación cancelada."));
        for (const id of ids)
            store.get(id).onsuccess = (e) => {
                const record = e.target.result;
                if (!record || change(record) === false) return;
                store.put(record);
                changed++;
            };
    });
}

// Cambios parciales (índice de contenido): no pisan una edición posterior.
async function patchDocument(id, changes, expectedUpdatedAt) {
    const changed = await editDocuments([id], (record) => {
        if (expectedUpdatedAt !== undefined && record.updatedAt !== expectedUpdatedAt) return false;
        Object.assign(record, changes);
    });
    return changed === 1;
}

function trashDocuments(ids) {
    const deletedAt = new Date().toISOString();
    return editDocuments(ids, (record) => {
        record.deletedAt = deletedAt;
    });
}

function restoreFromTrash(ids) {
    return editDocuments(ids, (record) => {
        delete record.deletedAt;
    });
}

function removeDocuments(ids) {
    return writeDocument((store) => {
        ids.forEach((id) => store.delete(id));
        return store.count();
    });
}

async function moveToCategory(ids, categoryId) {
    const category = (await getCategories()).find((c) => c.id === categoryId);
    if (!category) throw new Error("La categoría ya no existe.");
    const updatedAt = new Date().toISOString();
    return editDocuments(ids, (record) => {
        Object.assign(record, { categoryId, category: category.name, updatedAt });
    });
}

function trashDaysLeft(deletedAt, now = Date.now()) {
    return Math.max(0, TRASH_DAYS - Math.floor((now - Date.parse(deletedAt)) / 86400000));
}

async function purgeTrash(now = Date.now()) {
    const expired = (await getAllDocuments())
        .filter((d) => d.deletedAt && trashDaysLeft(d.deletedAt, now) === 0)
        .map((d) => d.id);
    if (expired.length) await removeDocuments(expired);
    return expired.length;
}

// Eliminar un documento
function deleteDocument(id) {
    return writeDocument((store) => store.delete(id));
}

// Actualizar estado de favorito
async function toggleDocumentFavorite(id) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction("documents", "readwrite");

        const store = transaction.objectStore("documents");

        const request = store.get(id);

        let newFavoriteState;

        request.onsuccess = () => {
            const documentData = request.result;

            if (!documentData) {
                transaction.abort();
                return;
            }

            newFavoriteState = documentData.favorite !== true;

            documentData.favorite = newFavoriteState;

            store.put(documentData);
        };

        transaction.oncomplete = () => {
            resolve(newFavoriteState);
        };

        transaction.onabort = () => {
            reject(transaction.error || new Error("No se pudo actualizar el favorito."));
        };
    });
}

function normalizeCategory(name) {
    return name.trim().normalize("NFC").toLocaleLowerCase("es");
}

async function getCategories() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const req = db.transaction("categories").objectStore("categories").getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function changeCategory(id, name, color, remove = false) {
    name = name.trim();
    if (!remove && (!name || name.length > 40 || !/^#[0-9a-f]{6}$/i.test(color)))
        throw new Error("Nombre o color no válido.");
    if (id === "otros" && (remove || name !== "Otros")) throw new Error("Otros está protegida.");
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(["categories", "documents"], "readwrite");
        const cats = tx.objectStore("categories");
        const docs = tx.objectStore("documents");
        let message = "No se pudo guardar la categoría.";
        tx.oncomplete = () => resolve();
        tx.onabort = () =>
            reject(
                new Error(
                    tx.error?.name === "ConstraintError"
                        ? "Ya existe una categoría con ese nombre."
                        : message,
                ),
            );
        const apply = () => {
            if (remove) cats.delete(id);
            else cats.put({ id, name, color, normalizedName: normalizeCategory(name) });
            docs.index("categoryId").openCursor(IDBKeyRange.only(id)).onsuccess = (e) => {
                const cursor = e.target.result;
                if (!cursor) return;
                cursor.update({
                    ...cursor.value,
                    categoryId: remove ? "otros" : id,
                    category: remove ? "Otros" : name,
                });
                cursor.continue();
            };
        };
        if (!id) {
            cats.add({
                id: crypto.randomUUID(),
                name,
                color,
                normalizedName: normalizeCategory(name),
            });
        } else
            cats.get(id).onsuccess = (e) => {
                if (!e.target.result) {
                    message = "La categoría ya no existe.";
                    tx.abort();
                    return;
                }
                apply();
            };
    });
}

// API disponible para el resto de la aplicación
const EncuentraloDB = {
    open: openDatabase,
    getCategories,
    changeCategory,
    save: saveDocument,
    getAll: getAllDocuments,
    update: updateDocument,
    remove: deleteDocument,
    removeMany: removeDocuments,
    patch: patchDocument,
    trash: trashDocuments,
    restoreFromTrash,
    moveToCategory,
    purgeTrash,
    snapshot: backupSnapshot,
    restore: restoreSnapshot,
    toggleFavorite: toggleDocumentFavorite,
};
// Lectura coherente de ambos almacenes.
async function backupSnapshot() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(["documents", "categories"], "readonly");
        const d = tx.objectStore("documents").getAll(),
            c = tx.objectStore("categories").getAll();
        tx.oncomplete = () => {
            const documents = d.result
                .filter((doc) => !doc.deletedAt)
                .map((doc) => {
                    const copy = { ...doc };
                    for (const key of INDEX_FIELDS) delete copy[key];
                    return copy;
                });
            resolve({ documents, categories: c.result });
        };
        tx.onabort = () => reject(tx.error || new Error("Lectura cancelada"));
    });
}
// La restauración completa se confirma o revierte como una sola transacción.
async function restoreSnapshot(data, mode) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(["documents", "categories"], "readwrite");
        const docs = tx.objectStore("documents"),
            cats = tx.objectStore("categories");
        let added = 0,
            skipped = 0,
            failure;
        tx.oncomplete = () => resolve({ added, skipped });
        tx.onabort = () => reject(failure || tx.error || new Error("Restauración cancelada"));
        const cr = cats.getAll(),
            dr = docs.getAll();
        dr.onsuccess = () => {
            try {
                const existing = mode === "replace" ? [] : cr.result;
                const current = mode === "replace" ? [] : dr.result.filter((d) => !d.deletedAt);
                if (mode === "replace") {
                    docs.clear();
                    cats.clear();
                }
                const mapping = new Map();
                for (const c of data.categories) {
                    const same = existing.find((x) => x.normalizedName === c.normalizedName);
                    if (same) {
                        mapping.set(c.id, same);
                        continue;
                    }
                    const next = {
                        ...c,
                        id: existing.some((x) => x.id === c.id) ? crypto.randomUUID() : c.id,
                    };
                    cats.add(next);
                    existing.push(next);
                    mapping.set(c.id, next);
                }
                // Identidad conservadora: metadatos completos y huella del contenido.
                const key = (d) =>
                    JSON.stringify([
                        d.name,
                        d.fileName,
                        d.fileType,
                        d.fileSize,
                        d.categoryId,
                        d.tags,
                        d.description,
                        d.favorite,
                        d.createdAt,
                        d.updatedAt,
                        d.dueDate,
                    ]);
                const known = new Map();
                for (const d of current) {
                    const k = key(d);
                    if (!known.has(k)) known.set(k, []);
                    known.get(k).push(d);
                }
                // La comparación de bytes se realiza antes de esta transacción; si no hay
                // coincidencia verificable se conserva el documento para evitar pérdida.
                for (const d of data.documents) {
                    const c = mapping.get(d.categoryId);
                    const { fingerprint, ...rest } = d;
                    delete rest.id;
                    const record = { ...rest, categoryId: c.id, category: c.name };
                    const matches = known.get(key(record)) || [];
                    if (
                        mode === "merge" &&
                        matches.some(
                            (x) =>
                                fingerprint && data.verifiedDuplicates?.get(x.id) === fingerprint,
                        )
                    ) {
                        skipped++;
                        continue;
                    }
                    docs.add(record);
                    added++;
                }
            } catch (e) {
                failure = e;
                tx.abort();
            }
        };
    });
}

async function clearDocumentData() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(["documents", "categories"], "readwrite");
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || new Error("Operación cancelada"));
        tx.objectStore("documents").clear();
        const cats = tx.objectStore("categories");
        cats.clear();
        for (const c of DEFAULT_CATEGORIES)
            cats.add({ ...c, normalizedName: normalizeCategory(c.name) });
    });
}

export { normalizeCategory, EncuentraloDB, DEFAULT_CATEGORIES, clearDocumentData, trashDaysLeft };
