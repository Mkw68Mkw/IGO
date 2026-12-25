// =========================
// Graph layout
// =========================

const radius = 220;
const ringGap = 110;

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

    function addNode(node, angle, depth, source, zone) {
        const rad = angle * Math.PI / 180;
        const distance = radius + depth * ringGap;

        elements.push({
            data: {
                id: String(node.id),
                label: node.name,
                color: zone.color
            },
            position: {
                x: centerX + distance * Math.cos(rad),
                y: centerY + distance * Math.sin(rad)
            }
        });

        elements.push({
            data: {
                id: "edge-" + node.id,
                source: source,
                target: String(node.id)
            }
        });
    }

    // Children share their parent's angular slice, so they stay inside its zone
    function placeChildren(parent, angle, slice, depth, zone) {
        const children = getChildren(parent.id)
            .filter(child => child.panelId === GRAPH_PANEL);

        children.forEach((child, index) => {
            const childAngle =
                angle - slice / 2 +
                ((index + 1) * slice) / (children.length + 1);

            addNode(child, childAngle, depth, String(parent.id), zone);
            placeChildren(
                child,
                childAngle,
                slice / (children.length + 1),
                depth + 1,
                zone
            );
        });
    }

    // Calculate positions for each zone
    const graphNodes = nodes.filter(node => node.panelId === GRAPH_PANEL);

    for (const zone of zones) {

        const roots = graphNodes.filter(
            node => node.zone === zone.id && node.parentId === null
        );

        roots.forEach((node, index) => {

            const config = zoneAngles[zone.id];

            const angle =
                config.start +
                ((index + 1) * config.width) / (roots.length + 1);

            addNode(node, angle, 0, "center", zone);
            placeChildren(
                node,
                angle,
                config.width / (roots.length + 1),
                1,
                zone
            );
        });
    }

    cy.elements().remove();
    cy.add(elements);

    cy.layout({
        name: "preset",
        fit: false
    }).run();

    if (hasGraphHierarchy()) {
        cy.fit(cy.elements(), FIT_PADDING);
    } else {
        cy.zoom(1);
        cy.pan({ x: 0, y: 0 });
    }

    syncBackground();
}

const FIT_PADDING = 30;

function hasGraphHierarchy() {
    return nodes.some(
        node => node.panelId === GRAPH_PANEL && node.parentId !== null
    );
}

// Animates back to the same view renderGraph() sets initially; pan/zoom events keep overlays in sync
function recenter() {
    const target = hasGraphHierarchy()
        ? { fit: { eles: cy.elements(), padding: FIT_PADDING } }
        : { zoom: 1, pan: { x: 0, y: 0 } };

    cy.stop();
    cy.animate({ ...target, duration: 500 });
}

document.getElementById("recenter").addEventListener("click", recenter);

// =========================
// Nodes outside panel 5
// =========================

function renderPanelNodes() {
    document.querySelectorAll(".panel-node").forEach(element => element.remove());

    nodes
        .filter(node => node.panelId !== GRAPH_PANEL)
        .forEach(node => {
            const panel = document.querySelector(`.panel[data-panel="${node.panelId}"]`);
            if (!panel) {
                return;
            }

            const element = document.createElement("div");
            element.className = "panel-node";
            element.dataset.nodeId = node.id;
            element.textContent = node.name;
            element.title = node.name;
            element.addEventListener("click", () => runNode(node.id));
            panel.appendChild(element);
        });
}

// Cross-panel edges live in an SVG overlay, because they leave the Cytoscape container
function drawPanelLinks() {
    const svg = document.getElementById("panel-links");
    svg.parentElement.style.setProperty("--node-scale", cy.zoom());
    const dashboardRect = svg.getBoundingClientRect();
    const cyRect = cy.container().getBoundingClientRect();

    svg.innerHTML = "";

    function elementCenter(nodeId) {
        const element = document.querySelector(`.panel-node[data-node-id="${nodeId}"]`);
        if (!element) {
            return null;
        }
        const rect = element.getBoundingClientRect();
        return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
            r: rect.width / 2
        };
    }

    function graphNodeCenter(nodeId) {
        const element = cy.getElementById(String(nodeId));
        if (element.empty()) {
            return null;
        }
        const position = element.renderedPosition();
        const x = cyRect.left + position.x;
        const y = cyRect.top + position.y;
        const clampedX = Math.min(Math.max(x, cyRect.left), cyRect.right);
        const clampedY = Math.min(Math.max(y, cyRect.top), cyRect.bottom);
        // Parent panned out of view: end the line at the panel 5 border
        const visible = clampedX === x && clampedY === y;
        return {
            x: clampedX,
            y: clampedY,
            r: visible ? element.renderedOuterWidth() / 2 : 0
        };
    }

    nodes
        .filter(node => node.panelId !== GRAPH_PANEL)
        .forEach(node => {
            const from = elementCenter(node.id);
            let to;
            // Empty parent_id means a direct link to IM1, as in the radial graph
            if (node.parentId === null) {
                to = graphNodeCenter("center");
            } else {
                const parent = findNode(node.parentId);
                to = parent && (parent.panelId === GRAPH_PANEL
                    ? graphNodeCenter(parent.id)
                    : elementCenter(parent.id));
            }

            if (!from || !to) {
                return;
            }

            // Start and end on the circle borders, not in the centers
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const length = Math.hypot(dx, dy);
            if (length <= from.r + to.r) {
                return;
            }
            const ux = dx / length;
            const uy = dy / length;

            const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
            line.setAttribute("x1", from.x + ux * from.r - dashboardRect.left);
            line.setAttribute("y1", from.y + uy * from.r - dashboardRect.top);
            line.setAttribute("x2", to.x - ux * to.r - dashboardRect.left);
            line.setAttribute("y2", to.y - uy * to.r - dashboardRect.top);
            // Same rendered width as the Cytoscape edges (2px at zoom 1)
            line.setAttribute("stroke-width", 2 * cy.zoom());
            svg.appendChild(line);
        });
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
    if (node.panelId !== GRAPH_PANEL) {
        const element = document.querySelector(`.panel-node[data-node-id="${node.id}"]`);
        if (element) {
            element.style.backgroundColor = statusColor(node.status);
        }
        return;
    }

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

        const parentCell = document.createElement("td");
        parentCell.textContent =
            node.parentId === null ? "-" : getNodeName(node.parentId);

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
            parentCell,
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
        renderPanelNodes();
        applyAllNodeStatusStyles();
        renderTable();
        drawPanelLinks();

    } catch (error) {
        console.error(error);
        alert(error.message);
    }
}

init();

cy.on("tap", "node", event => {
    const nodeId = event.target.id();

    if (nodeId === "center") {
        return;
    }

    runNode(Number(nodeId));
});

async function runNode(nodeId) {
    const node = findNode(nodeId);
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
}

function syncBackground() {
    const center = cy.getElementById("center");

    if (center.empty()) return;

    const position = center.renderedPosition();
    const container = cy.container();

    container.style.setProperty("--center-x", `${position.x}px`);
    container.style.setProperty("--center-y", `${position.y}px`);
}

cy.on("pan zoom", () => {
    syncBackground();
    drawPanelLinks();
});

window.addEventListener("resize", () => {
    cy.resize();
    renderGraph();
    applyAllNodeStatusStyles();
    drawPanelLinks();
});
