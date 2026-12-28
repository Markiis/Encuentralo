import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { EncuentraloDB as db } from "../js/core/database.js";
import { validateBackup } from "../js/utils/backup-validation.js";

const day = 86400000;
function doc(name, extra = {}) {
    return {
        name,
        fileName: name + ".txt",
        fileType: "text/plain",
        fileSize: 1,
        file: new Blob(["a"], { type: "text/plain" }),
        categoryId: "otros",
        tags: [],
        description: "",
        favorite: false,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        ...extra,
    };
}
const byName = async (name) => (await db.getAll()).find((d) => d.name === name);

test("papelera: mover, restaurar y purgar a los 30 días", async () => {
    const id = await db.save(doc("uno", { dueDate: "2027-01-01" }));
    await db.trash([id]);
    assert.ok((await byName("uno")).deletedAt);
    assert.equal((await db.snapshot()).documents.length, 0);
    await db.restoreFromTrash([id]);
    assert.equal((await byName("uno")).deletedAt, undefined);
    await db.trash([id]);
    await db.purgeTrash(Date.now() + 29 * day);
    assert.ok(await byName("uno"));
    await db.purgeTrash(Date.now() + 31 * day);
    assert.equal(await byName("uno"), undefined);
});

test("el índice no pisa ediciones y se descarta al cambiar el archivo", async () => {
    const id = await db.save(doc("dos"));
    const original = await byName("dos");
    await db.update({ ...original, name: "dos editado", updatedAt: "2026-12-02T00:00:00.000Z" });
    assert.equal(
        await db.patch(id, { searchText: "viejo", indexed: 1 }, original.updatedAt),
        false,
    );
    const edited = await byName("dos editado");
    assert.equal(await db.patch(id, { searchText: "hola", indexed: 1 }, edited.updatedAt), true);
    await db.update({ ...edited, searchText: undefined, description: "nota" });
    assert.equal((await byName("dos editado")).searchText, "hola");
    await db.update(edited, { fileReplaced: true });
    assert.equal((await byName("dos editado")).indexed, undefined);
    await db.removeMany([id]);
});

test("mover varios a una categoría", async () => {
    const ids = [await db.save(doc("m1")), await db.save(doc("m2"))];
    await db.moveToCategory(ids, "facturas");
    assert.equal((await byName("m2")).category, "Facturas");
    await assert.rejects(db.moveToCategory(ids, "no-existe"));
    await db.removeMany(ids);
});

test("las copias sin vencimiento siguen valiendo y la papelera no bloquea la combinación", async () => {
    const id = await db.save(doc("tres", { searchText: "x", indexed: 1 }));
    const snapshot = await db.snapshot();
    assert.equal(snapshot.documents[0].searchText, undefined);
    const raw = { ...snapshot, format: "encuentralo-backup", version: 2 };
    const data = validateBackup(raw, true);
    assert.equal("dueDate" in data.documents[0], false);
    data.documents[0].file = snapshot.documents[0].file;
    data.documents[0].fingerprint = "h";
    await db.trash([id]);
    data.verifiedDuplicates = new Map([[id, "h"]]);
    assert.deepEqual(await db.restore(data, "merge"), { added: 1, skipped: 0 });
    assert.throws(() =>
        validateBackup(
            { ...raw, documents: [{ ...raw.documents[0], dueDate: "2027-13-01" }] },
            true,
        ),
    );
    const kept = validateBackup(
        { ...raw, documents: [{ ...raw.documents[0], dueDate: "2027-12-01" }] },
        true,
    );
    assert.equal(kept.documents[0].dueDate, "2027-12-01");
});
