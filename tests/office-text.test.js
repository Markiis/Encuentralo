import test from "node:test";
import assert from "node:assert/strict";
import { isOfficeDocument, officeText, xmlToText } from "../js/utils/office-text.js";

await import("../assets/vendor/zipjs/zip.min.js");
const zip = globalThis.zip;

async function archive(entries) {
    const writer = new zip.ZipWriter(new zip.BlobWriter(), { useWebWorkers: false });
    for (const [name, content] of entries) await writer.add(name, new zip.TextReader(content));
    return writer.close();
}

test("el XML de Office se convierte en texto sin partir palabras", () => {
    const xml =
        "<w:p><w:r><w:t>Gar</w:t></w:r><w:r><w:t>antía</w:t></w:r></w:p>" +
        "<w:p><w:t>Luz &amp; agua &#233;&#x41;</w:t></w:p>";
    assert.equal(xmlToText(xml), "Garantía Luz & agua éA");
});

test("lee las partes con texto de un documento y respeta el límite", async () => {
    const file = await archive([
        ["ppt/slides/slide10.xml", "<a:p><a:t>diez</a:t></a:p>"],
        ["ppt/slides/slide2.xml", "<a:p><a:t>dos</a:t></a:p>"],
        ["ppt/media/foto.xml", "<a:p><a:t>ignorar</a:t></a:p>"],
    ]);
    assert.equal(await officeText(file, zip, 1000), "dos diez");
    assert.equal(await officeText(file, zip, 3), "dos");
});

test("rechaza XML que se expande sin control", async () => {
    const bomb = await archive([["content.xml", "a".repeat(21 * 1024 * 1024)]]);
    await assert.rejects(officeText(bomb, zip, 1000));
    assert.ok(isOfficeDocument("x.ODT"));
    assert.ok(!isOfficeDocument("x.doc"));
});
