// =========================
// Shared data helpers
// =========================

let nodes = [];
let zones = [];

async function loadData() {
    const response = await fetch("api/data", {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error("Daten konnten nicht geladen werden.");
    }

    const payload = await response.json();

    if (!payload.nodesCsv || !payload.zonesCsv) {
        throw new Error("Ungültige Datenantwort vom Server.");
    }

    nodes = parseNodesCsv(payload.nodesCsv);
    zones = parseZonesCsv(payload.zonesCsv);
}

function parseNodesCsv(csv) {
    return csv.trim()
        .split(/\r?\n/)
        .slice(1)
        .filter(line => line.trim())
        .map(line => {
            const parts = line.split(";");

            return {
                id: Number(parts[0].trim()),
                name: parts[1].trim(),
                zone: Number(parts[2].trim()),
                cluster: parts[3]?.trim() || "",
                script: parts[4]?.trim() || "",
                status: parts[5]?.trim() || "-"
            };
        });
}

function parseZonesCsv(csv) {
    return csv.trim()
        .split(/\r?\n/)
        .slice(1)
        .filter(line => line.trim())
        .map(line => {
            const [id, name, color] = line.split(";");

            return {
                id: Number(id.trim()),
                name: name.trim(),
                color: color.trim()
            };
        });
}

function validateData() {
    const zoneIds = zones.map(zone => zone.id);
    const nodeIds = nodes.map(node => node.id);

    if (zones.length !== 4 ||
        ![1, 2, 3, 4].every(id => zoneIds.includes(id))) {
        throw new Error("Es werden die Zonen 1 bis 4 benötigt.");
    }

    if (new Set(zoneIds).size !== zoneIds.length) {
        throw new Error("Doppelte Zonen-IDs gefunden.");
    }

    if (new Set(nodeIds).size !== nodeIds.length) {
        throw new Error("Doppelte Node-IDs gefunden.");
    }

    for (const node of nodes) {
        if (!Number.isInteger(node.id) || node.id < 1) {
            throw new Error(`Ungültige Node-ID: ${node.id}`);
        }

        if (!zoneIds.includes(node.zone)) {
            throw new Error(
                `Ungültige Zone ${node.zone} bei Node ${node.id}`
            );
        }
    }
}

function getZoneName(zoneId) {
    const zone = zones.find(z => z.id === zoneId);
    return zone ? zone.name : String(zoneId);
}

function nextNodeId() {
    if (nodes.length === 0) {
        return 1;
    }
    return Math.max(...nodes.map(node => node.id)) + 1;
}

function nodesToCsv() {
    const lines = ["id;ressource;zone;cluster;script;status"];

    for (const node of nodes) {
        lines.push(
            [
                node.id,
                node.name,
                node.zone,
                node.cluster,
                node.script,
                node.status
            ].join(";")
        );
    }

    return lines.join("\n") + "\n";
}

function zonesToCsv() {
    const lines = ["id;name;color"];

    for (const zone of zones) {
        lines.push(
            [zone.id, zone.name, zone.color].join(";")
        );
    }

    return lines.join("\n") + "\n";
}

async function saveDataToServer() {
    validateData();

    const body = new URLSearchParams();
    body.set("nodesCsv", nodesToCsv());
    body.set("zonesCsv", zonesToCsv());

    const response = await fetch("api/data", {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
        },
        body: body.toString()
    });

    let result = {};
    try {
        result = await response.json();
    } catch (error) {
        // Antwort ohne JSON
    }

    if (response.status === 401) {
        throw new Error(
            "Nicht autorisiert. Bitte Zugangsdaten eingeben und erneut speichern."
        );
    }

    if (!response.ok) {
        throw new Error(result.error || "Speichern fehlgeschlagen.");
    }

    return result.message || "Daten wurden gespeichert.";
}

async function executeNode(nodeId) {
    const body = new URLSearchParams();
    body.set("nodeId", String(nodeId));

    const response = await fetch("api/execute", {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
        },
        body: body.toString()
    });

    const text = await response.text();

    if (response.status === 401) {
        throw new Error(
            "Nicht autorisiert. Bitte zuerst Admin öffnen und anmelden."
        );
    }

    if (!response.ok) {
        throw new Error(text || "Ausführung fehlgeschlagen.");
    }

    return text;
}
