package omsrad;

import java.io.IOException;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import javax.servlet.ServletException;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

/**
 * Speichert nodes.csv und zones.csv nach serverseitiger Validierung.
 * POST /api/data  (application/x-www-form-urlencoded)
 * Parameter: nodesCsv, zonesCsv
 */
public class DataServlet extends HttpServlet {

    private static final long serialVersionUID = 1L;
    private static final Object WRITE_LOCK = new Object();

    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response)
            throws ServletException, IOException {

        request.setCharacterEncoding("UTF-8");
        response.setCharacterEncoding("UTF-8");
        response.setContentType("application/json; charset=UTF-8");

        try {
            String nodesCsv = request.getParameter("nodesCsv");
            String zonesCsv = request.getParameter("zonesCsv");

            if (nodesCsv == null || zonesCsv == null) {
                throw new IllegalArgumentException(
                        "Parameter nodesCsv und zonesCsv sind erforderlich.");
            }

            List<Node> nodes = parseNodesCsv(nodesCsv);
            List<Zone> zones = parseZonesCsv(zonesCsv);
            validate(nodes, zones);

            Path dataDir = resolveDataDir();
            Files.createDirectories(dataDir);

            Path nodesPath = dataDir.resolve("nodes.csv");
            Path zonesPath = dataDir.resolve("zones.csv");

            String nodesContent = toNodesCsv(nodes);
            String zonesContent = toZonesCsv(zones);

            synchronized (WRITE_LOCK) {
                writeBothSafely(nodesPath, nodesContent, zonesPath, zonesContent);
            }

            writeJson(response, HttpServletResponse.SC_OK,
                    "{\"ok\":true,\"message\":\"Daten wurden gespeichert.\"}");

        } catch (IllegalArgumentException ex) {
            writeJson(response, HttpServletResponse.SC_BAD_REQUEST,
                    "{\"ok\":false,\"error\":" + jsonString(ex.getMessage()) + "}");
        } catch (Exception ex) {
            writeJson(response, HttpServletResponse.SC_INTERNAL_SERVER_ERROR,
                    "{\"ok\":false,\"error\":"
                            + jsonString("Speichern fehlgeschlagen: " + ex.getMessage())
                            + "}");
        }
    }

    private Path resolveDataDir() {
        String realPath = getServletContext().getRealPath("/data");
        if (realPath == null) {
            throw new IllegalStateException(
                    "Datenverzeichnis konnte nicht aufgelöst werden.");
        }
        return Paths.get(realPath);
    }

    /**
     * Schreibt beide Dateien erst als .tmp. Originale bleiben erhalten,
     * bis beide Temps erfolgreich geschrieben sind. Bei Fehler nach dem
     * ersten Replace wird der vorherige Inhalt wiederhergestellt.
     */
    private static void writeBothSafely(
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

    private static List<Node> parseNodesCsv(String csv) {
        List<Node> nodes = new ArrayList<>();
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
            int zone;
            try {
                id = Integer.parseInt(parts[0].trim());
                zone = Integer.parseInt(parts[2].trim());
            } catch (NumberFormatException ex) {
                throw new IllegalArgumentException("Ungültige Node-Zeile: " + line);
            }

            nodes.add(new Node(
                    id,
                    parts[1].trim(),
                    zone,
                    parts.length > 3 ? parts[3].trim() : ""
            ));
        }

        return nodes;
    }

    private static List<Zone> parseZonesCsv(String csv) {
        List<Zone> zones = new ArrayList<>();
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

            zones.add(new Zone(id, parts[1].trim(), parts[2].trim()));
        }

        return zones;
    }

    private static void validate(List<Node> nodes, List<Zone> zones) {
        Set<Integer> zoneIds = new HashSet<>();
        for (Zone zone : zones) {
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

        Set<Integer> nodeIds = new HashSet<>();
        for (Node node : nodes) {
            if (node.id < 1) {
                throw new IllegalArgumentException("Ungültige Node-ID: " + node.id);
            }
            if (!nodeIds.add(node.id)) {
                throw new IllegalArgumentException("Doppelte Node-IDs gefunden.");
            }
            if (!zoneIds.contains(node.zone)) {
                throw new IllegalArgumentException(
                        "Ungültige Zone " + node.zone + " bei Node " + node.id);
            }
        }
    }

    private static String toNodesCsv(List<Node> nodes) {
        StringBuilder sb = new StringBuilder("id;ressource;zone;cluster\n");
        for (Node node : nodes) {
            sb.append(node.id).append(';')
                    .append(csvSafe(node.name)).append(';')
                    .append(node.zone).append(';')
                    .append(csvSafe(node.cluster)).append('\n');
        }
        return sb.toString();
    }

    private static String toZonesCsv(List<Zone> zones) {
        StringBuilder sb = new StringBuilder("id;name;color\n");
        for (Zone zone : zones) {
            sb.append(zone.id).append(';')
                    .append(csvSafe(zone.name)).append(';')
                    .append(csvSafe(zone.color)).append('\n');
        }
        return sb.toString();
    }

    private static String csvSafe(String value) {
        if (value == null) {
            return "";
        }
        return value.replace(";", ",");
    }

    private static String jsonString(String value) {
        if (value == null) {
            return "\"\"";
        }
        return "\"" + value
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "\\r")
                .replace("\t", "\\t")
                + "\"";
    }

    private static void writeJson(HttpServletResponse response, int status, String body)
            throws IOException {
        response.setStatus(status);
        try (PrintWriter out = response.getWriter()) {
            out.write(body);
        }
    }

    private static final class Node {
        final int id;
        final String name;
        final int zone;
        final String cluster;

        Node(int id, String name, int zone, String cluster) {
            this.id = id;
            this.name = name;
            this.zone = zone;
            this.cluster = cluster;
        }
    }

    private static final class Zone {
        final int id;
        final String name;
        final String color;

        Zone(int id, String name, String color) {
            this.id = id;
            this.name = name;
            this.color = color;
        }
    }
}
