package omsrad;

import java.io.IOException;
import java.io.PrintWriter;
import java.util.List;

import javax.servlet.ServletException;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import omsrad.CsvStore.NodeRecord;
import omsrad.CsvStore.ZoneRecord;

/**
 * Laden und Speichern der persistenten CSV-Daten.
 * GET  /api/data → aktuelle nodesCsv/zonesCsv
 * POST /api/data → speichern (nodesCsv, zonesCsv)
 */
public class DataServlet extends HttpServlet {

    private static final long serialVersionUID = 1L;

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response)
            throws ServletException, IOException {

        response.setCharacterEncoding("UTF-8");
        response.setContentType("application/json; charset=UTF-8");
        response.setHeader("Cache-Control", "no-store");

        try {
            String nodesCsv = CsvStore.readNodesCsv();
            String zonesCsv = CsvStore.readZonesCsv();

            writeJson(response, HttpServletResponse.SC_OK,
                    "{\"nodesCsv\":" + jsonString(nodesCsv)
                            + ",\"zonesCsv\":" + jsonString(zonesCsv) + "}");

        } catch (Exception ex) {
            writeJson(response, HttpServletResponse.SC_INTERNAL_SERVER_ERROR,
                    "{\"ok\":false,\"error\":"
                            + jsonString("Laden fehlgeschlagen: " + ex.getMessage())
                            + "}");
        }
    }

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

            // An outdated, still open admin page would otherwise silently drop parent/panel columns
            if (!nodesCsv.trim().split("\\r?\\n", 2)[0].trim().equals(CsvStore.NODES_HEADER)) {
                throw new IllegalArgumentException(
                        "Veraltete Seite: parent_id/panel_id fehlt. Bitte Seite neu laden (Strg+F5).");
            }

            List<NodeRecord> nodes = CsvStore.parseNodesCsv(nodesCsv);
            List<ZoneRecord> zones = CsvStore.parseZonesCsv(zonesCsv);
            CsvStore.saveBoth(nodes, zones);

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
}
