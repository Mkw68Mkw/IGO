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

        const zoneSelect = document.createElement("select");
        zones.forEach(zone => {
            const option = document.createElement("option");
            option.value = zone.id;
            option.textContent = zone.name;
            option.selected = node.zone === zone.id;
            zoneSelect.appendChild(option);
        });
        zoneSelect.addEventListener("change", event => {
            node.zone = Number(event.target.value);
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
            nodes.splice(index, 1);
            renderAdminNodes();
        });

        row.append(
            idCell,
            wrapCell(nameInput),
            wrapCell(zoneSelect),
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
        status: "-"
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
