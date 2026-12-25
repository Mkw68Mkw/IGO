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
    autoungrabify: false,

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

    // Polar position and element of every placed graph node, used for linked nodes
    const placed = new Map();

    function polarPosition(angle, distance) {
        const rad = angle * Math.PI / 180;
        return {
            x: centerX + distance * Math.cos(rad),
            y: centerY + distance * Math.sin(rad)
        };
    }

    function addNode(node, angle, depth, source, zone) {
        const distance = radius + depth * ringGap;
        const element = {
            data: {
                id: String(node.id),
                label: node.name,
                color: zone.color
            },
            position: polarPosition(angle, distance)
        };

        elements.push(element);
        placed.set(node.id, { angle, distance, element });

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

    // Nodes with cross links sit between all connected nodes, one ring further out
    for (const node of graphNodes) {
        if (node.links.length === 0) {
            continue;
        }

        const anchors = [node.parentId, ...node.links]
            .filter(id => id !== null)
            .map(id => placed.get(id))
            .filter(Boolean);
        const own = placed.get(node.id);

        if (own && anchors.length > 0) {
            const sumX = anchors.reduce((sum, a) => sum + Math.cos(a.angle * Math.PI / 180), 0);
            const sumY = anchors.reduce((sum, a) => sum + Math.sin(a.angle * Math.PI / 180), 0);
            own.angle = Math.atan2(sumY, sumX) * 180 / Math.PI;
            own.distance = Math.max(...anchors.map(a => a.distance)) + ringGap;
            own.element.position = polarPosition(own.angle, own.distance);
        }

        node.links.forEach(linkId => {
            elements.push({
                data: {
                    id: `link-${node.id}-${linkId}`,
                    source: String(linkId),
                    target: String(node.id)
                }
            });
        });
    }

    // Manually placed nodes keep their stored offset to IM1, the rest stays automatic
    for (const node of graphNodes) {
        const own = placed.get(node.id);
        if (own && node.positionX !== null) {
            own.element.position = {
                x: centerX + node.positionX,
                y: centerY + node.positionY
            };
        }
    }

    cy.elements().remove();
    cy.add(elements);
    cy.getElementById("center").ungrabify();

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

document.getElementById("reset-layout").addEventListener("click", async () => {
    if (!confirm("Alle manuellen Node-Positionen zurücksetzen?")) {
        return;
    }

    try {
        await resetLayout();
    } catch (error) {
        console.error(error);
        alert(`Layout wurde NICHT zurückgesetzt:\n${error.message}`);
        return;
    }

    renderGraph();
    renderPanelNodes();
    applyAllNodeStatusStyles();
    drawPanelLinks();
});

async function persistPosition(node, x, y) {
    try {
        await saveNodePosition(node, x, y);
    } catch (error) {
        console.error(error);
        alert(`Position von "${node.name}" wurde NICHT dauerhaft gespeichert.\n${error.message}`);
    }
}

function round(value, decimals) {
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
}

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
            if (node.positionX !== null) {
                placePanelNode(element, node.positionX, node.positionY);
            }
            makeDraggable(
                element,
                panel,
                () => runNode(node.id),
                // Look the node up again: an execute reload replaces the node objects
                position => persistPosition(findNode(node.id), position.x, position.y)
            );
            panel.appendChild(element);
        });
}

// Positioned nodes leave the flex flow; x/y are the node center relative to the panel (0..1)
function placePanelNode(element, x, y) {
    element.classList.add("positioned");
    element.style.left = `${x * 100}%`;
    element.style.top = `${y * 100}%`;
}

const DRAG_THRESHOLD = 4;

// Moves a panel node inside its panel. A pointer movement below the threshold counts as a click.
function makeDraggable(element, panel, onClick, onDrop) {
    let start = null;
    let dragging = false;
    let position = null;

    element.addEventListener("pointerdown", event => {
        const rect = element.getBoundingClientRect();
        start = {
            x: event.clientX,
            y: event.clientY,
            centerX: rect.left + rect.width / 2,
            centerY: rect.top + rect.height / 2
        };
        dragging = false;
        element.setPointerCapture(event.pointerId);
    });

    element.addEventListener("pointermove", event => {
        if (!start) {
            return;
        }

        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (!dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) {
            return;
        }
        dragging = true;

        // Absolute positions refer to the padding box, i.e. inside the panel border
        const panelRect = panel.getBoundingClientRect();
        const left = panelRect.left + panel.clientLeft;
        const top = panelRect.top + panel.clientTop;
        const width = panel.clientWidth;
        const height = panel.clientHeight;
        const r = element.getBoundingClientRect().width / 2;

        position = {
            x: round(clamp(clamp(start.centerX + dx - left, r, width - r) / width, 0, 1), 4),
            y: round(clamp(clamp(start.centerY + dy - top, r, height - r) / height, 0, 1), 4)
        };
        placePanelNode(element, position.x, position.y);
        drawPanelLinks();
    });

    element.addEventListener("pointerup", () => {
        if (start && !dragging) {
            onClick();
        } else if (start && dragging) {
            onDrop(position);
        }
        start = null;
    });

    element.addEventListener("pointercancel", () => {
        start = null;
    });
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

// Keeps a dragged graph node inside panel 5 and updates the cross-panel links
cy.on("drag", "node", event => {
    const node = event.target;
    const r = node.renderedOuterWidth() / 2;
    const position = node.renderedPosition();
    const x = clamp(position.x, r, cy.width() - r);
    const y = clamp(position.y, r, cy.height() - r);

    if (x !== position.x || y !== position.y) {
        node.renderedPosition({ x, y });
    }
    drawPanelLinks();
});

// dragfree only fires after a real drag, so taps never save a position
cy.on("dragfree", "node", event => {
    const node = findNode(Number(event.target.id()));
    const center = cy.getElementById("center").position();
    const position = event.target.position();

    persistPosition(
        node,
        round(position.x - center.x, 1),
        round(position.y - center.y, 1)
    );
});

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

        const linksCell = document.createElement("td");
        linksCell.textContent = node.links.length === 0
            ? "-"
            : node.links.map(getNodeName).join(", ");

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
            linksCell,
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
    // The sector background sits on panel 5 itself, whose padding box matches the #cy box
    const panel = cy.container().parentElement;

    panel.style.setProperty("--center-x", `${position.x}px`);
    panel.style.setProperty("--center-y", `${position.y}px`);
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
