
// =========================
// Data
// =========================

let nodes = [];
let zones = [];

const radius = 220;

const zoneAngles = {
    1: { start: -120, width: 60 },
    2: { start: -60,  width: 120 },
    3: { start: 60,   width: 60 },
    4: { start: 120,  width: 120 }
};

// =========================
// CSV: Nodes
// =========================

async function loadNodes() {
    const response = await fetch("data/nodes.csv", {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error("Nodes konnten nicht geladen werden.");
    }

    const csv = await response.text();

    nodes = csv.trim()
        .split(/\r?\n/)
        .slice(1)
        .filter(line => line.trim())
        .map(line => {
        const [id, name, zone, cluster] = line.split(";");

        return {
            id: id.trim(),
            name: name.trim(),
            zone: Number(zone.trim()),
            cluster: cluster?.trim() || ""
        };
    });
}

// =========================
// CSV: Zones
// =========================

async function loadZones() {
    const response = await fetch("data/zones.csv", {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error("Zonen konnten nicht geladen werden.");
    }

    const csv = await response.text();

    zones = csv.trim()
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

// =========================
// Validation
// =========================

function validateData() {
    const zoneIds = zones.map(zone => zone.id);
    const nodeIds = nodes.map(node => node.id);

    if (zones.length !== 4 ||
        ![1, 2, 3, 4].every(id => zoneIds.includes(id))) {
        throw new Error("Es werden die Zonen 1 bis 4 benötigt.");
    }

    if (new Set(nodeIds).size !== nodeIds.length) {
        throw new Error("Doppelte Node-IDs gefunden.");
    }

    for (const node of nodes) {
        if (!node.id || node.id === "center" ||
            node.id.startsWith("edge-")) {
            throw new Error(`Ungültige Node-ID: ${node.id}`);
        }

        if (!zoneIds.includes(node.zone)) {
            throw new Error(
                `Ungültige Zone ${node.zone} bei Node ${node.id}`
            );
        }
    }
}

// =========================
// Cytoscape initialization
// =========================

const cy = cytoscape({
    container: document.getElementById("cy"),

    elements: [],

    style: [
        {
            selector: "node",
            style: {
                "label": "data(label)",
                "background-color": "#ffffff",
                "border-width": 1.5,
                "border-color": "#94a3b8",
                "width": 65,
                "height": 65,
                "color": "#334155",
                "font-size": 12,
                "text-valign": "center",
                "text-halign": "center"
            }
        },
        {
            selector: "#center",
            style: {
                "width": 100,
                "height": 100,
                "background-color": "#263238",
                "border-width": 0,
                "color": "#ffffff",
                "font-size": 16
            }
        },
        {
            selector: "#center",
            style: {
                "width": 100,
                "height": 100,
                "background-color": "#263238",
                "font-size": 16
            }
        },
        {
            selector: "edge",
            style: {
                "width": 2,
                "line-color": "#94a3b8",
                "curve-style": "straight"
            }
        }
    ],

    layout: { name: "preset" },

    userPanningEnabled: true,
    userZoomingEnabled: true,
    autoungrabify: true,

    minZoom: 0.3,
    maxZoom: 3,
    wheelSensitivity: 0.3
});

// =========================
// Graph
// =========================

function renderGraph() {
    const centerX = cy.width() / 2;
    const centerY = cy.height() / 2;

    const elements = [
        {
            data: {
                id: "center",
                label: "OMS",
                color: "#263238"
            },
            position: {
                x: centerX,
                y: centerY
            }
        }
    ];

    // Calculate positions for each zone
    for (const zone of zones) {

        const group = nodes.filter(
            node => node.zone === zone.id
        );

        group.forEach((node, index) => {

            const config = zoneAngles[zone.id];

            const angle =
                config.start +
                ((index + 1) * config.width) / (group.length + 1);

            const rad = angle * Math.PI / 180;

            const x = centerX + radius * Math.cos(rad);
            const y = centerY + radius * Math.sin(rad);

            elements.push({
                data: {
                    id: node.id,
                    label: node.name,
                    color: zone.color
                },
                position: { x, y }
            });

            elements.push({
                data: {
                    id: "edge-" + node.id,
                    source: "center",
                    target: node.id
                }
            });
        });
    }

    cy.elements().remove();
    cy.add(elements);

    cy.layout({
        name: "preset",
        fit: false
    }).run();

    cy.zoom(1);
    cy.pan({ x: 0, y: 0 });

    syncBackground();
}

// =========================
// Table
// =========================

function renderTable() {
    const table = document.getElementById("node-table");

    table.innerHTML = "";

    nodes.forEach(node => {

        const row = document.createElement("tr");

        // ID
        const idCell = document.createElement("td");
        idCell.textContent = node.id;

        // Name
        const nameCell = document.createElement("td");
        nameCell.textContent = node.name;

        // Zone
        const zoneCell = document.createElement("td");
        const select = document.createElement("select");

        zones.forEach(zone => {
            const option = document.createElement("option");

            option.value = zone.id;
            option.textContent = zone.name;
            option.selected = node.zone === zone.id;

            select.appendChild(option);
        });

        select.addEventListener("change", event => {
            node.zone = Number(event.target.value);

            renderGraph();
        });

        zoneCell.appendChild(select);

        // Cluster
        const clusterCell = document.createElement("td");
        clusterCell.textContent = node.cluster;

        row.append(idCell, nameCell, zoneCell, clusterCell);
        table.appendChild(row);
    });
}

// =========================
// Start
// =========================

async function init() {
    try {
        await Promise.all([
            loadNodes(),
            loadZones()
        ]);

        validateData();

        renderGraph();
        renderTable();

    } catch (error) {
        console.error(error);
        alert(error.message);
    }
}

init();

function syncBackground() {
    const center = cy.getElementById("center");

    if (center.empty()) return;

    const position = center.renderedPosition();
    const container = cy.container();

    container.style.setProperty("--center-x", `${position.x}px`);
    container.style.setProperty("--center-y", `${position.y}px`);
}

cy.on("pan zoom", syncBackground);

window.addEventListener("resize", () => {
    cy.resize();
    renderGraph();
});
