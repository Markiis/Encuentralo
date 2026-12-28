// Formato ECL1: cabecera autenticada, sal aleatoria, IV aleatorio y ZIP cifrado.
const magic = new Uint8Array([69, 67, 76, 49]);
const headerSize = 32;
const maxBytes = 512 * 1024 * 1024;
async function key(password, salt) {
    if (!globalThis.crypto?.subtle) throw new Error("El cifrado requiere HTTPS o localhost.");
    const material = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(password),
        "PBKDF2",
        false,
        ["deriveKey"],
    );
    return crypto.subtle.deriveKey(
        { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
        material,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
    );
}
export async function encryptBackup(blob, password) {
    if (blob.size > maxBytes)
        throw new Error("La copia cifrada admite hasta 512 MiB. Descarga la copia ZIP normal.");
    if (password.length < 12) throw new Error("La contraseña necesita al menos 12 caracteres.");
    const header = new Uint8Array(headerSize);
    header.set(magic);
    crypto.getRandomValues(header.subarray(4));
    const secret = await key(password, header.subarray(4, 20));
    const encrypted = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv: header.subarray(20), additionalData: header },
        secret,
        await blob.arrayBuffer(),
    );
    return new Blob([header, encrypted], { type: "application/octet-stream" });
}
export async function decryptBackup(blob, password) {
    if (blob.size < headerSize + 16 || blob.size > maxBytes + headerSize + 16)
        throw new Error("Tamaño de copia cifrada inválido.");
    const header = new Uint8Array(await blob.slice(0, headerSize).arrayBuffer());
    if (!magic.every((byte, i) => header[i] === byte))
        throw new Error("Formato cifrado incompatible.");
    const secret = await key(password, header.subarray(4, 20));
    try {
        const plain = await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: header.subarray(20), additionalData: header },
            secret,
            await blob.slice(headerSize).arrayBuffer(),
        );
        return new Blob([plain], { type: "application/zip" });
    } catch {
        throw new Error("Contraseña incorrecta o copia cifrada dañada.");
    }
}
