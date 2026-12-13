export function createDocumentElement(tag, className, text) {
    const element = document.createElement(tag);

    element.className = className;

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}
