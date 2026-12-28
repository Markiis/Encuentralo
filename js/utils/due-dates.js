const day = 86400000;

export function isValidDueDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00Z");
    return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().startsWith(value) &&
        date.getUTCFullYear() >= 1900 &&
        date.getUTCFullYear() <= 2200
    );
}

// Días naturales entre hoy (hora local) y el vencimiento; inmune a cambios de hora.
export function dueInfo(dueDate, now = new Date()) {
    if (!isValidDueDate(dueDate)) return null;
    const [year, month, date] = dueDate.split("-").map(Number);
    const days =
        (Date.UTC(year, month - 1, date) -
            Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
        day;
    const level = days < 0 ? "overdue" : days <= 30 ? "soon" : "later";
    let label = `Quedan ${days} días`;
    if (days < -1) label = `Venció hace ${-days} días`;
    else if (days === -1) label = "Venció ayer";
    else if (days === 0) label = "Vence hoy";
    else if (days === 1) label = "Vence mañana";
    else if (days > 90)
        label =
            "Vence el " +
            new Date(year, month - 1, date).toLocaleDateString("es-ES", {
                day: "numeric",
                month: "short",
                year: "numeric",
            });
    return { days, level, label };
}

const escapeText = (value) => String(value).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

// RFC 5545: ninguna línea supera 75 octetos.
function fold(line) {
    const encoder = new TextEncoder();
    let result = "",
        width = 0;
    for (const char of line) {
        const size = encoder.encode(char).length;
        if (width + size > 74) {
            result += "\r\n ";
            width = 1;
        }
        result += char;
        width += size;
    }
    return result;
}

export function buildCalendar(documents, now = new Date()) {
    const compact = (date) => date.toISOString().slice(0, 10).replaceAll("-", "");
    const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
    const events = documents
        .filter((d) => isValidDueDate(d.dueDate))
        .flatMap((d) => {
            const start = new Date(d.dueDate + "T00:00:00Z");
            const summary = escapeText("Vence: " + d.name);
            return [
                "BEGIN:VEVENT",
                `UID:encuentralo-${d.id}-${d.dueDate}@local`,
                `DTSTAMP:${stamp}`,
                `DTSTART;VALUE=DATE:${compact(start)}`,
                `DTEND;VALUE=DATE:${compact(new Date(start.getTime() + day))}`,
                `SUMMARY:${summary}`,
                "BEGIN:VALARM",
                "TRIGGER:-P7D",
                "ACTION:DISPLAY",
                `DESCRIPTION:${summary}`,
                "END:VALARM",
                "END:VEVENT",
            ];
        });
    return (
        [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Encuentralo//ES",
            ...events,
            "END:VCALENDAR",
        ]
            .map(fold)
            .join("\r\n") + "\r\n"
    );
}
