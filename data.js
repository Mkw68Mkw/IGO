// =========================
// Shared data helpers
// =========================

let nodes = [];
let zones = [];

const GRAPH_PANEL = 5;
const NODES_HEADER =
    "id;ressource;zone;cluster;script;status;parent_id;panel_id;links;position_x;position_y";
const MAX_GRAPH_COORDINATE = 100000;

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
            const zone = parts[2]?.trim();
            const parentId = parts[6]?.trim();
            const panelId = parts[7]?.trim();
            const links = parts[8]?.trim();
            const positionX = parts[9]?.trim();
            const positionY = parts[10]?.trim();

            return {
                id: Number(parts[0].trim()),
                name: parts[1].trim(),
                zone: zone ? Number(zone) : null,
                cluster: parts[3]?.trim() || "",
                script: parts[4]?.trim() || "",
                status: parts[5]?.trim() || "-",
                parentId: parentId ? Number(parentId) : null,
                panelId: panelId ? Number(panelId) : GRAPH_PANEL,
                links: links ? links.split("|").map(link => Number(link.trim())) : [],
                positionX: positionX ? Number(positionX) : null,
                positionY: positionY ? Number(positionY) : null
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

        if (!Number.isInteger(node.panelId) ||
            node.panelId < 1 || node.panelId > 9) {
            throw new Error(
                `Ungültiges Panel ${node.panelId} bei Node ${node.id}`
            );
        }

        // Only the radial graph in panel 5 needs a zone
        const zoneRequired = node.panelId === GRAPH_PANEL;
        if ((node.zone === null && zoneRequired) ||
            (node.zone !== null && !zoneIds.includes(node.zone))) {
            throw new Error(
                `Ungültige Zone ${node.zone} bei Node ${node.id}`
            );
        }

        validatePosition(node);
    }

    for (const node of nodes) {
        if (node.parentId === null) {
            continue;
        }

        if (node.parentId === node.id) {
            throw new Error(
                `Node ${node.id} kann nicht sein eigener Parent sein.`
            );
        }

        const parent = findNode(node.parentId);
        if (!parent) {
            throw new Error(
                `Ungültige Parent-ID ${node.parentId} bei Node ${node.id}`
            );
        }

        // Panel-5 nodes are laid out radially, so their parent must be in the same panel and zone
        if (node.panelId === GRAPH_PANEL &&
            (parent.panelId !== GRAPH_PANEL || parent.zone !== node.zone)) {
            throw new Error(
                `Node ${node.id} muss in Panel 5 und derselben Zone wie Parent ${parent.id} liegen.`
            );
        }

        const visited = new Set();
        let current = node;
        while (current && current.parentId !== null) {
            if (visited.has(current.id)) {
                throw new Error(
                    `Zyklus in Parent-Beziehung bei Node ${node.id}`
                );
            }
            visited.add(current.id);
            current = findNode(current.parentId);
        }
    }

    validateLinks();
}

// Cross links are not part of the hierarchy, so they need no cycle check, only unique edges
function validateLinks() {
    const edges = new Set(
        nodes
            .filter(node => node.parentId !== null)
            .map(node => edgeKey(node.id, node.parentId))
    );

    for (const node of nodes) {
        if (node.links.length === 0) {
            continue;
        }

        if (node.panelId !== GRAPH_PANEL) {
            throw new Error(`Links sind nur in Panel 5 erlaubt (Node ${node.id}).`);
        }

        for (const linkId of node.links) {
            if (linkId === node.id) {
                throw new Error(
                    `Node ${node.id} kann nicht mit sich selbst verlinkt sein.`
                );
            }

            const target = Number.isInteger(linkId) ? findNode(linkId) : null;
            if (!target) {
                throw new Error(`Ungültige Link-ID ${linkId} bei Node ${node.id}`);
            }

            if (target.panelId !== GRAPH_PANEL || target.zone !== node.zone) {
                throw new Error(
                    `Link von Node ${node.id} zu Node ${linkId} muss in Panel 5 und derselben Zone liegen.`
                );
            }

            const key = edgeKey(node.id, linkId);
            if (edges.has(key)) {
                throw new Error(
                    `Doppelte Verbindung zwischen Node ${node.id} und Node ${linkId}`
                );
            }
            edges.add(key);
        }
    }
}

// Panel 5: model coordinates relative to IM1. Outer panels: node center relative to the panel (0..1).
// Nodes created in the admin page have no position fields at all, hence the == null checks.
function validatePosition(node) {
    if (node.positionX == null && node.positionY == null) {
        return;
    }

    const min = node.panelId === GRAPH_PANEL ? -MAX_GRAPH_COORDINATE : 0;
    const max = node.panelId === GRAPH_PANEL ? MAX_GRAPH_COORDINATE : 1;
    const valid = [node.positionX, node.positionY]
        .every(value => Number.isFinite(value) && value >= min && value <= max);

    if (!valid) {
        throw new Error(`Ungültige Position bei Node ${node.id}`);
    }
}

function edgeKey(a, b) {
    return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

function isLinkTarget(id) {
    return nodes.some(node => node.links.includes(id));
}

function findNode(id) {
    return nodes.find(node => node.id === id);
}

function getChildren(id) {
    return nodes.filter(node => node.parentId === id);
}

function getNodeName(id) {
    const node = findNode(id);
    return node ? node.name : "";
}

function getZoneName(zoneId) {
    if (zoneId === null) {
        return "-";
    }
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
    const lines = [NODES_HEADER];

    for (const node of nodes) {
        lines.push(
            [
                node.id,
                node.name,
                node.zone === null ? "" : node.zone,
                node.cluster,
                node.script,
                node.status,
                node.parentId === null ? "" : node.parentId,
                node.panelId,
                node.links.join("|"),
                node.positionX ?? "",
                node.positionY ?? ""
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

async function postPositions(params) {
    const response = await fetch("api/positions", {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
        },
        body: new URLSearchParams(params).toString()
    });

    let result = {};
    try {
        result = await response.json();
    } catch (error) {
        // Antwort ohne JSON
    }

    if (response.status === 401) {
        throw new Error("Nicht autorisiert. Bitte zuerst Admin öffnen und anmelden.");
    }

    if (!response.ok) {
        throw new Error(result.error || "Speichern fehlgeschlagen.");
    }
}

// Sends the zone and panel the page loaded, so the server can detect concurrent admin changes
async function saveNodePosition(node, x, y) {
    await postPositions({
        id: node.id,
        panelId: node.panelId,
        zone: node.zone ?? "",
        x,
        y
    });
    node.positionX = x;
    node.positionY = y;
}

async function resetLayout() {
    await postPositions({ reset: "all" });
    nodes.forEach(node => {
        node.positionX = null;
        node.positionY = null;
    });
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
