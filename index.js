// =========================
// Graph layout
// =========================

const radius = 220;

const zoneAngles = {
    1: { start: -120, width: 60 },
    2: { start: -60,  width: 120 },
    3: { start: 60,   width: 60 },
    4: { start: 120,  width: 120 }
};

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
                "background-color": "data(color)",
                "border-width": 0,
                "color": "#ffffff",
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
                label: "IM1",
                color: "#003cb4"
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
                    id: String(node.id),
                    label: node.name,
                    color: zone.color
                },
                position: { x, y }
            });

            elements.push({
                data: {
                    id: "edge-" + node.id,
                    source: "center",
                    target: String(node.id)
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
// Status display (from CSV)
// =========================

function statusColor(status) {
    if (status === "1") {
        return "#22c55e";
    }
    if (status === "0") {
        return "#ef4444";
    }
    return "#ffffff";
}

function applyNodeStatusStyle(node) {
    const element = cy.getElementById(String(node.id));

    if (element.empty()) {
        return;
    }

    element.style("background-color", statusColor(node.status));
}

function applyAllNodeStatusStyles() {
    nodes.forEach(applyNodeStatusStyle);
}

async function reloadNodesFromServer() {
    await loadData();
    applyAllNodeStatusStyles();
    renderTable();
}

// =========================
// Table (read-only)
// =========================

function renderTable() {
    const table = document.getElementById("node-table");

    table.innerHTML = "";

    nodes.forEach(node => {
        const row = document.createElement("tr");

        const idCell = document.createElement("td");
        idCell.textContent = node.id;

        const nameCell = document.createElement("td");
        nameCell.textContent = node.name;

        const zoneCell = document.createElement("td");
        zoneCell.textContent = getZoneName(node.zone);

        const clusterCell = document.createElement("td");
        clusterCell.textContent = node.cluster;

        const scriptCell = document.createElement("td");
        scriptCell.textContent = node.script;

        const statusCell = document.createElement("td");
        statusCell.textContent = node.status;

        row.append(
            idCell,
            nameCell,
            zoneCell,
            clusterCell,
            scriptCell,
            statusCell
        );
        table.appendChild(row);
    });
}

// =========================
// Start
// =========================

async function init() {
    try {
        await loadData();

        validateData();

        renderGraph();
        applyAllNodeStatusStyles();
        renderTable();

    } catch (error) {
        console.error(error);
        alert(error.message);
    }
}

init();

cy.on("tap", "node", async event => {
    const nodeId = event.target.id();

    if (nodeId === "center") {
        return;
    }

    const node = nodes.find(n => String(n.id) === nodeId);
    if (!node || !node.script) {
        return;
    }

    try {
        const message = await executeNode(node.id);
        await reloadNodesFromServer();
        alert(message);
    } catch (error) {
        console.error(error);
        try {
            await reloadNodesFromServer();
        } catch (reloadError) {
            console.error(reloadError);
        }
        alert(error.message);
    }
});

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
    applyAllNodeStatusStyles();
});
