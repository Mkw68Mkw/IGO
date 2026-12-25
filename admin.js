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

        const hasChildren = getChildren(node.id).length > 0;

        const zoneSelect = document.createElement("select");
        zones.forEach(zone => {
            const option = document.createElement("option");
            option.value = zone.id;
            option.textContent = zone.name;
            option.selected = node.zone === zone.id;
            zoneSelect.appendChild(option);
        });
        // Children must stay in their parent's zone, so the zone is locked inside a hierarchy
        if (node.parentId !== null || hasChildren) {
            zoneSelect.disabled = true;
            zoneSelect.title = hasChildren
                ? "Zone eines Parents mit Child-Nodes kann nicht geändert werden."
                : "Zone wird vom Parent übernommen.";
        }
        zoneSelect.addEventListener("change", event => {
            node.zone = Number(event.target.value);
            renderAdminNodes();
        });

        const parentSelect = document.createElement("select");
        const noParentOption = document.createElement("option");
        noParentOption.value = "";
        noParentOption.textContent = "-";
        parentSelect.appendChild(noParentOption);
        nodes
            .filter(candidate =>
                candidate.zone === node.zone &&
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
            renderAdminNodes();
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
            nodes.splice(index, 1);
            renderAdminNodes();
        });

        row.append(
            idCell,
            wrapCell(nameInput),
            wrapCell(zoneSelect),
            wrapCell(parentSelect),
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
        parentId: null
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
