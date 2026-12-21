/// Formatting of dates, prices, places and the status of a run. The workshops
/// take place in Germany, so times are shown in German time.

const timeZone = "Europe/Berlin";
const dayFormat = new Intl.DateTimeFormat("de-DE", {
    weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone,
});
const timeFormat = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone });

export function formatDay(iso) {
    return dayFormat.format(new Date(iso));
}

export function formatTime(iso) {
    return timeFormat.format(new Date(iso));
}

export function formatDateTime(iso) {
    return formatDay(iso) + ", " + formatTime(iso) + " Uhr";
}

/// "Sa., 14.03.2030, 09:00–17:00 Uhr", over several days with both dates.
export function formatUnit(unit) {
    const fromDay = formatDay(unit.from);
    let result;
    if (unit.to == null) {
        result = formatDateTime(unit.from);
    } else if (formatDay(unit.to) == fromDay) {
        result = fromDay + ", " + formatTime(unit.from) + "–" + formatTime(unit.to) + " Uhr";
    } else {
        result = formatDateTime(unit.from) + " bis " + formatDateTime(unit.to);
    }
    return result;
}

export function formatPrice(amountInCent, currency = "EUR") {
    return new Intl.NumberFormat("de-DE", { style: "currency", currency: currency || "EUR" })
        .format((amountInCent || 0) / 100);
}

/// "Online", the address of the location or null if the run has neither.
export function formatLocation(run) {
    let result = null;
    if (run.online) {
        result = "Online";
    } else if (run.location != null) {
        const location = run.location;
        const city = [location.zip, location.city].filter((part) => part).join(" ");
        result = [location.name, location.street, city].filter((part) => part).join(", ");
        if ((run.units || []).some((unit) => unit.online)) {
            result += " (teilweise online)";
        }
    }
    return result;
}

export function formatSeats(seats) {
    return seats == null ? null : seats.free + " von " + seats.total + " Plätzen frei";
}

/// The status shown at a run. [open] tells if registrations are possible.
/// The API computes the status when the list is loaded, the deadline is
/// checked again for a list that stays open for a while. Unknown values of
/// future versions of the API never offer a registration.
export function runState(run, now = new Date()) {
    let result;
    if (run.status == "cancelled") {
        result = { code: "cancelled", label: "Abgesagt", open: false };
    } else if (run.status == "registrationClosed"
        || (run.registrationDeadline != null && new Date(run.registrationDeadline) < now)) {
        result = { code: "registrationClosed", label: "Anmeldung beendet", open: false };
    } else if (run.status == "bookedOut") {
        result = { code: "bookedOut", label: "Ausgebucht", open: false };
    } else if (run.status == "few") {
        result = { code: "few", label: "Wenige Plätze", open: true };
    } else if (run.status == "available") {
        result = { code: "available", label: "Plätze frei", open: true };
    } else {
        result = { code: "unavailable", label: "Anmeldung nicht möglich", open: false };
    }
    return result;
}

/// The message for errors of POST /registrations that close the run, null
/// for other errors.
export function closedRunMessage(code) {
    return {
        registrationClosed: "Die Anmeldung ist nicht mehr möglich.",
        bookedOut: "Alle Plätze sind belegt. Eine Anmeldung ist nicht mehr möglich.",
        runCancelled: "Die Durchführung wurde abgesagt. Eine Anmeldung ist nicht mehr möglich.",
        runNotFound: "Diese Durchführung gibt es nicht mehr.",
    }[code] || null;
}

/// The text for a 429 answer, [seconds] from the header Retry-After.
export function retryText(seconds) {
    const minutes = Math.max(1, Math.ceil((Number(seconds) || 60) / 60));
    return "Bitte versuchen Sie es in " + minutes + (minutes == 1 ? " Minute" : " Minuten") + " erneut.";
}
