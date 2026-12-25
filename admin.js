// =========================
// Admin: Nodes & Zones
// =========================

function renderAdminNodes() {
    const table = document.getElementById("admin-nodes");
    table.innerHTML = "";

    nodes.forEach((node, index) => {
        const row = document.createElement("tr");

        const idCell = document.createElement("td");
        idCell.textContent = node.id;

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.value = node.name;
        nameInput.addEventListener("input", event => {
            node.name = event.target.value.trim();
        });
        nameInput.addEventListener("change", () => {
            renderAdminNodes();
        });

        const inGraph = node.panelId === GRAPH_PANEL;
        const hasGraphChildren = getChildren(node.id)
            .some(child => child.panelId === GRAPH_PANEL);

        const panelSelect = document.createElement("select");
        for (let panelId = 1; panelId <= 9; panelId++) {
            const option = document.createElement("option");
            option.value = panelId;
            option.textContent = panelId;
            option.selected = node.panelId === panelId;
            panelSelect.appendChild(option);
        }
        // Panel-5 children need a panel-5 parent, so such a parent cannot leave panel 5
        if (inGraph && hasGraphChildren) {
            panelSelect.disabled = true;
            panelSelect.title =
                "Panel eines Parents mit Child-Nodes in Panel 5 kann nicht geändert werden.";
        }
        panelSelect.addEventListener("change", event => {
            node.panelId = Number(event.target.value);
            if (node.panelId === GRAPH_PANEL) {
                const parent = node.parentId === null ? null : findNode(node.parentId);
                if (parent && parent.panelId === GRAPH_PANEL) {
                    node.zone = parent.zone;
                } else {
                    node.parentId = null;
                }
                if (node.zone === null) {
                    node.zone = zones[0] ? zones[0].id : 1;
                }
            } else {
                node.links = [];
            }
            // A manual position only makes sense in its original panel and zone
            node.positionX = node.positionY = null;
            renderAdminNodes();
        });

        const zoneSelect = document.createElement("select");
        if (!inGraph) {
            const noZoneOption = document.createElement("option");
            noZoneOption.value = "";
            noZoneOption.textContent = "-";
            zoneSelect.appendChild(noZoneOption);
        }
        zones.forEach(zone => {
            const option = document.createElement("option");
            option.value = zone.id;
            option.textContent = zone.name;
            option.selected = node.zone === zone.id;
            zoneSelect.appendChild(option);
        });
        // Children must stay in their parent's zone, so the zone is locked inside a hierarchy
        if (inGraph && (node.parentId !== null || hasGraphChildren)) {
            zoneSelect.disabled = true;
            zoneSelect.title = hasGraphChildren
                ? "Zone eines Parents mit Child-Nodes kann nicht geändert werden."
                : "Zone wird vom Parent übernommen.";
        }
        zoneSelect.addEventListener("change", event => {
            const value = event.target.value;
            node.zone = value ? Number(value) : null;
            node.links = [];
            node.positionX = node.positionY = null;
            renderAdminNodes();
        });

        const parentSelect = document.createElement("select");
        const noParentOption = document.createElement("option");
        noParentOption.value = "";
        noParentOption.textContent = "IM1";
        parentSelect.appendChild(noParentOption);
        // Nodes outside panel 5 may link to any node (cross-panel)
        nodes
            .filter(candidate =>
                (!inGraph ||
                    (candidate.panelId === GRAPH_PANEL && candidate.zone === node.zone)) &&
                !isSelfOrDescendant(candidate, node.id)
            )
            .forEach(candidate => {
                const option = document.createElement("option");
                option.value = candidate.id;
                option.textContent = `${candidate.id} – ${candidate.name}`;
                option.selected = node.parentId === candidate.id;
                parentSelect.appendChild(option);
            });
        parentSelect.addEventListener("change", event => {
            const value = event.target.value;
            node.parentId = value ? Number(value) : null;
            node.links = node.links.filter(linkId => linkId !== node.parentId);
            renderAdminNodes();
        });

        // Cross links (no hierarchy): only within panel 5 and the same zone
        const linksSelect = document.createElement("select");
        linksSelect.multiple = true;
        linksSelect.disabled = !inGraph;
        nodes
            .filter(candidate =>
                inGraph &&
                candidate.id !== node.id &&
                candidate.id !== node.parentId &&
                candidate.panelId === GRAPH_PANEL &&
                candidate.zone === node.zone
            )
            .forEach(candidate => {
                const option = document.createElement("option");
                option.value = candidate.id;
                option.textContent = `${candidate.id} – ${candidate.name}`;
                option.selected = node.links.includes(candidate.id);
                linksSelect.appendChild(option);
            });
        linksSelect.size = Math.min(Math.max(linksSelect.options.length, 1), 4);
        linksSelect.addEventListener("change", () => {
            node.links = [...linksSelect.selectedOptions].map(option => Number(option.value));
        });

        const clusterInput = document.createElement("input");
        clusterInput.type = "text";
        clusterInput.value = node.cluster;
        clusterInput.addEventListener("input", event => {
            node.cluster = event.target.value.trim();
        });

        const scriptInput = document.createElement("input");
        scriptInput.type = "text";
        scriptInput.value = node.script;
        scriptInput.addEventListener("input", event => {
            node.script = event.target.value.trim();
        });

        const statusCell = document.createElement("td");
        statusCell.textContent = node.status || "-";

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.textContent = "Löschen";
        deleteBtn.addEventListener("click", () => {
            if (getChildren(node.id).length > 0) {
                alert(
                    `Node ${node.id} hat Child-Nodes und kann nicht gelöscht werden. ` +
                    "Zuerst die Child-Nodes löschen oder umhängen."
                );
                return;
            }
            if (isLinkTarget(node.id)) {
                alert(
                    `Andere Nodes verlinken auf Node ${node.id}, er kann nicht gelöscht werden. ` +
                    "Zuerst die Links entfernen."
                );
                return;
            }
            nodes.splice(index, 1);
            renderAdminNodes();
        });

        row.append(
            idCell,
            wrapCell(nameInput),
            wrapCell(panelSelect),
            wrapCell(zoneSelect),
            wrapCell(parentSelect),
            wrapCell(linksSelect),
            wrapCell(clusterInput),
            wrapCell(scriptInput),
            statusCell,
            wrapCell(deleteBtn)
        );

        table.appendChild(row);
    });
}

function renderAdminZones() {
    const table = document.getElementById("admin-zones");
    table.innerHTML = "";

    zones.forEach(zone => {
        const row = document.createElement("tr");

        const idCell = document.createElement("td");
        idCell.textContent = zone.id;

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.value = zone.name;
        nameInput.addEventListener("input", event => {
            zone.name = event.target.value.trim();
        });
        nameInput.addEventListener("change", () => {
            renderAdminNodes();
        });

        const colorInput = document.createElement("input");
        colorInput.type = "color";
        colorInput.value = normalizeColor(zone.color);
        colorInput.addEventListener("input", event => {
            zone.color = event.target.value;
        });

        row.append(
            idCell,
            wrapCell(nameInput),
            wrapCell(colorInput)
        );

        table.appendChild(row);
    });
}

function isSelfOrDescendant(candidate, nodeId) {
    const visited = new Set();
    let current = candidate;

    while (current && !visited.has(current.id)) {
        if (current.id === nodeId) {
            return true;
        }
        visited.add(current.id);
        current = current.parentId === null ? null : findNode(current.parentId);
    }

    return false;
}

function wrapCell(element) {
    const cell = document.createElement("td");
    cell.appendChild(element);
    return cell;
}

function normalizeColor(color) {
    if (/^#[0-9a-fA-F]{6}$/.test(color)) {
        return color;
    }
    return "#000000";
}

function addNode() {
    const firstZone = zones[0];

    nodes.push({
        id: nextNodeId(),
        name: "",
        zone: firstZone ? firstZone.id : 1,
        cluster: "",
        script: "",
        status: "-",
        parentId: null,
        panelId: GRAPH_PANEL,
        links: []
    });

    renderAdminNodes();
}

function setStatus(message, isError) {
    const status = document.getElementById("save-status");
    status.textContent = message;
    status.classList.toggle("error", Boolean(isError));
}

async function saveData() {
    const button = document.getElementById("save-data");
    button.disabled = true;
    setStatus("Speichern…", false);

    try {
        const message = await saveDataToServer();
        setStatus(message, false);
    } catch (error) {
        console.error(error);
        setStatus(error.message, true);
    } finally {
        button.disabled = false;
    }
}

async function init() {
    try {
        await loadData();

        validateData();

        renderAdminZones();
        renderAdminNodes();

        document.getElementById("add-node")
            .addEventListener("click", addNode);
        document.getElementById("save-data")
            .addEventListener("click", saveData);

    } catch (error) {
        console.error(error);
        setStatus(error.message, true);
    }
}

init();
