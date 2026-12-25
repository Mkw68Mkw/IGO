package omsrad;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import javax.servlet.ServletContext;

/**
 * Zentraler Zugriff auf persistente CSV-Dateien unter
 * ${catalina.base}/oms-rad-data/.
 */
final class CsvStore {

    static final Object WRITE_LOCK = new Object();

    static final String NODES_HEADER = "id;ressource;zone;cluster;script;status;parent_id;panel_id";

    static final int DEFAULT_PANEL = 5;

    private static volatile Path dataDir;

    private CsvStore() {
    }

    static void init(ServletContext context) throws IOException {
        synchronized (WRITE_LOCK) {
            if (dataDir != null) {
                return;
            }

            String catalinaBase = System.getProperty("catalina.base");
            if (catalinaBase == null || catalinaBase.trim().isEmpty()) {
                catalinaBase = System.getProperty("catalina.home");
            }
            if (catalinaBase == null || catalinaBase.trim().isEmpty()) {
                throw new IllegalStateException(
                        "catalina.base / catalina.home ist nicht gesetzt.");
            }

            dataDir = Paths.get(catalinaBase, "oms-rad-data");
            Files.createDirectories(dataDir);

            Path nodesPath = dataDir.resolve("nodes.csv");
            Path zonesPath = dataDir.resolve("zones.csv");

            Path seedDir = resolveSeedDir(context);
            copySeedIfMissing(seedDir.resolve("nodes.csv"), nodesPath);
            copySeedIfMissing(seedDir.resolve("zones.csv"), zonesPath);
        }
    }

    static Path nodesPath() {
        ensureInitialized();
        return dataDir.resolve("nodes.csv");
    }

    static Path zonesPath() {
        ensureInitialized();
        return dataDir.resolve("zones.csv");
    }

    static List<NodeRecord> readNodes() throws IOException {
        ensureInitialized();
        synchronized (WRITE_LOCK) {
            return parseNodesCsv(readUtf8(nodesPath()));
        }
    }

    static List<ZoneRecord> readZones() throws IOException {
        ensureInitialized();
        synchronized (WRITE_LOCK) {
            return parseZonesCsv(readUtf8(zonesPath()));
        }
    }

    static String readNodesCsv() throws IOException {
        ensureInitialized();
        synchronized (WRITE_LOCK) {
            return readUtf8(nodesPath());
        }
    }

    static String readZonesCsv() throws IOException {
        ensureInitialized();
        synchronized (WRITE_LOCK) {
            return readUtf8(zonesPath());
        }
    }

    static void saveBoth(List<NodeRecord> nodes, List<ZoneRecord> zones) throws IOException {
        validate(nodes, zones);
        ensureInitialized();

        String nodesContent = toNodesCsv(nodes);
        String zonesContent = toZonesCsv(zones);

        synchronized (WRITE_LOCK) {
            writeBothSafely(nodesPath(), nodesContent, zonesPath(), zonesContent);
        }
    }

    static void updateNodeStatus(int nodeId, String status) throws IOException {
        ensureInitialized();

        synchronized (WRITE_LOCK) {
            List<NodeRecord> nodes = parseNodesCsv(readUtf8(nodesPath()));
            boolean found = false;
            List<NodeRecord> updated = new ArrayList<>();

            for (NodeRecord node : nodes) {
                if (node.id == nodeId) {
                    updated.add(new NodeRecord(
                            node.id,
                            node.name,
                            node.zone,
                            node.cluster,
                            node.script,
                            status,
                            node.parentId,
                            node.panelId
                    ));
                    found = true;
                } else {
                    updated.add(node);
                }
            }

            if (!found) {
                throw new IllegalArgumentException("Node nicht gefunden: " + nodeId);
            }

            writeFileSafely(nodesPath(), toNodesCsv(updated));
        }
    }

    static List<NodeRecord> parseNodesCsv(String csv) {
        List<NodeRecord> nodes = new ArrayList<>();
        String[] lines = csv.trim().split("\\r?\\n");

        for (int i = 1; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.isEmpty()) {
                continue;
            }

            String[] parts = line.split(";", -1);
            if (parts.length < 3) {
                throw new IllegalArgumentException("Ungültige Node-Zeile: " + line);
            }

            int id;
            Integer zone;
            Integer parentId;
            Integer panelId;
            try {
                id = Integer.parseInt(parts[0].trim());
                zone = parseOptionalInt(parts, 2);
                parentId = parseOptionalInt(parts, 6);
                panelId = parseOptionalInt(parts, 7);
            } catch (NumberFormatException ex) {
                throw new IllegalArgumentException("Ungültige Node-Zeile: " + line);
            }

            String status = parts.length > 5 ? parts[5].trim() : "";
            if (status.isEmpty()) {
                status = "-";
            }

            nodes.add(new NodeRecord(
                    id,
                    parts[1].trim(),
                    zone,
                    parts.length > 3 ? parts[3].trim() : "",
                    parts.length > 4 ? parts[4].trim() : "",
                    status,
                    parentId,
                    panelId == null ? DEFAULT_PANEL : panelId
            ));
        }

        return nodes;
    }

    private static Integer parseOptionalInt(String[] parts, int index) {
        if (parts.length <= index || parts[index].trim().isEmpty()) {
            return null;
        }
        return Integer.parseInt(parts[index].trim());
    }

    static List<ZoneRecord> parseZonesCsv(String csv) {
        List<ZoneRecord> zones = new ArrayList<>();
        String[] lines = csv.trim().split("\\r?\\n");

        for (int i = 1; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.isEmpty()) {
                continue;
            }

            String[] parts = line.split(";", -1);
            if (parts.length < 3) {
                throw new IllegalArgumentException("Ungültige Zonen-Zeile: " + line);
            }

            int id;
            try {
                id = Integer.parseInt(parts[0].trim());
            } catch (NumberFormatException ex) {
                throw new IllegalArgumentException("Ungültige Zonen-Zeile: " + line);
            }

            zones.add(new ZoneRecord(id, parts[1].trim(), parts[2].trim()));
        }

        return zones;
    }

    static void validate(List<NodeRecord> nodes, List<ZoneRecord> zones) {
        Set<Integer> zoneIds = new HashSet<>();
        for (ZoneRecord zone : zones) {
            if (zone.id < 1) {
                throw new IllegalArgumentException("Ungültige Zonen-ID: " + zone.id);
            }
            if (!zoneIds.add(zone.id)) {
                throw new IllegalArgumentException("Doppelte Zonen-IDs gefunden.");
            }
        }

        if (zones.size() != 4
                || !zoneIds.contains(1)
                || !zoneIds.contains(2)
                || !zoneIds.contains(3)
                || !zoneIds.contains(4)) {
            throw new IllegalArgumentException("Es werden die Zonen 1 bis 4 benötigt.");
        }

        Map<Integer, NodeRecord> byId = new HashMap<>();
        for (NodeRecord node : nodes) {
            if (node.id < 1) {
                throw new IllegalArgumentException("Ungültige Node-ID: " + node.id);
            }
            if (byId.put(node.id, node) != null) {
                throw new IllegalArgumentException("Doppelte Node-IDs gefunden.");
            }
            if (node.panelId < 1 || node.panelId > 9) {
                throw new IllegalArgumentException(
                        "Ungültiges Panel " + node.panelId + " bei Node " + node.id);
            }
            // Only the radial graph in panel 5 needs a zone
            boolean zoneRequired = node.panelId == DEFAULT_PANEL;
            if ((node.zone == null && zoneRequired)
                    || (node.zone != null && !zoneIds.contains(node.zone))) {
                throw new IllegalArgumentException(
                        "Ungültige Zone " + node.zone + " bei Node " + node.id);
            }
        }

        for (NodeRecord node : nodes) {
            if (node.parentId == null) {
                continue;
            }
            if (node.parentId == node.id) {
                throw new IllegalArgumentException(
                        "Node " + node.id + " kann nicht sein eigener Parent sein.");
            }
            NodeRecord parent = byId.get(node.parentId);
            if (parent == null) {
                throw new IllegalArgumentException(
                        "Ungültige Parent-ID " + node.parentId + " bei Node " + node.id);
            }
            // Panel-5 nodes are laid out radially, so their parent must be in the same panel and zone
            if (node.panelId == DEFAULT_PANEL
                    && (parent.panelId != DEFAULT_PANEL || !node.zone.equals(parent.zone))) {
                throw new IllegalArgumentException(
                        "Node " + node.id + " muss in Panel 5 und derselben Zone wie Parent "
                                + parent.id + " liegen.");
            }

            Set<Integer> visited = new HashSet<>();
            NodeRecord current = node;
            while (current != null && current.parentId != null) {
                if (!visited.add(current.id)) {
                    throw new IllegalArgumentException(
                            "Zyklus in Parent-Beziehung bei Node " + node.id);
                }
                current = byId.get(current.parentId);
            }
        }
    }

    static String toNodesCsv(List<NodeRecord> nodes) {
        StringBuilder sb = new StringBuilder(NODES_HEADER + "\n");
        for (NodeRecord node : nodes) {
            sb.append(node.id).append(';')
                    .append(csvSafe(node.name)).append(';')
                    .append(node.zone == null ? "" : String.valueOf(node.zone)).append(';')
                    .append(csvSafe(node.cluster)).append(';')
                    .append(csvSafe(node.script)).append(';')
                    .append(csvSafe(node.status)).append(';')
                    .append(node.parentId == null ? "" : String.valueOf(node.parentId)).append(';')
                    .append(node.panelId)
                    .append('\n');
        }
        return sb.toString();
    }

    static String toZonesCsv(List<ZoneRecord> zones) {
        StringBuilder sb = new StringBuilder("id;name;color\n");
        for (ZoneRecord zone : zones) {
            sb.append(zone.id).append(';')
                    .append(csvSafe(zone.name)).append(';')
                    .append(csvSafe(zone.color)).append('\n');
        }
        return sb.toString();
    }

    private static void ensureInitialized() {
        if (dataDir == null) {
            throw new IllegalStateException("CsvStore ist nicht initialisiert.");
        }
    }

    private static Path resolveSeedDir(ServletContext context) {
        String realPath = context.getRealPath("/data");
        if (realPath == null) {
            throw new IllegalStateException(
                    "Seed-Verzeichnis /data konnte nicht aufgelöst werden.");
        }
        return Paths.get(realPath);
    }

    private static void copySeedIfMissing(Path seed, Path target) throws IOException {
        if (Files.exists(target)) {
            return;
        }
        if (!Files.isRegularFile(seed)) {
            throw new IllegalStateException(
                    "Seed-Datei fehlt und Zieldatei existiert nicht: " + seed);
        }
        Files.copy(seed, target);
    }

    private static String readUtf8(Path path) throws IOException {
        return new String(Files.readAllBytes(path), StandardCharsets.UTF_8);
    }

    static void writeBothSafely(
            Path nodesPath, String nodesContent,
            Path zonesPath, String zonesContent) throws IOException {

        byte[] oldNodes = readIfExists(nodesPath);
        byte[] oldZones = readIfExists(zonesPath);

        Path nodesTmp = nodesPath.resolveSibling("nodes.csv.tmp");
        Path zonesTmp = zonesPath.resolveSibling("zones.csv.tmp");

        try {
            Files.write(nodesTmp, nodesContent.getBytes(StandardCharsets.UTF_8));
            Files.write(zonesTmp, zonesContent.getBytes(StandardCharsets.UTF_8));

            moveReplace(nodesTmp, nodesPath);
            try {
                moveReplace(zonesTmp, zonesPath);
            } catch (IOException zonesError) {
                restore(nodesPath, oldNodes);
                throw zonesError;
            }
        } catch (IOException ex) {
            deleteQuietly(nodesTmp);
            deleteQuietly(zonesTmp);
            throw ex;
        }
    }

    private static void writeFileSafely(Path target, String content) throws IOException {
        byte[] oldContent = readIfExists(target);
        Path temp = target.resolveSibling(target.getFileName() + ".tmp");

        try {
            Files.write(temp, content.getBytes(StandardCharsets.UTF_8));
            moveReplace(temp, target);
        } catch (IOException ex) {
            deleteQuietly(temp);
            restore(target, oldContent);
            throw ex;
        }
    }

    private static byte[] readIfExists(Path path) throws IOException {
        if (Files.exists(path)) {
            return Files.readAllBytes(path);
        }
        return null;
    }

    private static void restore(Path path, byte[] content) throws IOException {
        if (content == null) {
            Files.deleteIfExists(path);
        } else {
            Files.write(path, content);
        }
    }

    private static void moveReplace(Path source, Path target) throws IOException {
        try {
            Files.move(source, target,
                    StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException ex) {
            Files.move(source, target, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    private static void deleteQuietly(Path path) {
        try {
            Files.deleteIfExists(path);
        } catch (IOException ignored) {
            // ignore cleanup errors
        }
    }

    private static String csvSafe(String value) {
        if (value == null) {
            return "";
        }
        return value.replace(";", ",");
    }

    static final class NodeRecord {
        final int id;
        final String name;
        final Integer zone;
        final String cluster;
        final String script;
        final String status;
        final Integer parentId;
        final int panelId;

        NodeRecord(int id, String name, Integer zone, String cluster, String script, String status,
                   Integer parentId, int panelId) {
            this.id = id;
            this.name = name;
            this.zone = zone;
            this.cluster = cluster;
            this.script = script;
            this.status = status;
            this.parentId = parentId;
            this.panelId = panelId;
        }
    }

    static final class ZoneRecord {
        final int id;
        final String name;
        final String color;

        ZoneRecord(int id, String name, String color) {
            this.id = id;
            this.name = name;
            this.color = color;
        }
    }
}
