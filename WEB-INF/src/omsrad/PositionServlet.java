package omsrad;

import java.io.IOException;

import javax.servlet.ServletException;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

/**
 * Speichert manuelle Node-Positionen.
 * POST /api/positions  Parameter: id, panelId, zone (leer = keine), x, y
 * POST /api/positions  Parameter: reset=all → alle Positionen zurücksetzen
 */
public class PositionServlet extends HttpServlet {

    private static final long serialVersionUID = 1L;

    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response)
            throws ServletException, IOException {

        request.setCharacterEncoding("UTF-8");
        response.setCharacterEncoding("UTF-8");
        response.setContentType("application/json; charset=UTF-8");

        try {
            if ("all".equals(request.getParameter("reset"))) {
                CsvStore.resetPositions();
            } else {
                CsvStore.updateNodePosition(
                        parseInt(request.getParameter("id"), "id"),
                        parseInt(request.getParameter("panelId"), "panelId"),
                        parseOptionalInt(request.getParameter("zone"), "zone"),
                        parseCoordinate(request.getParameter("x"), "x"),
                        parseCoordinate(request.getParameter("y"), "y"));
            }

            DataServlet.writeJson(response, HttpServletResponse.SC_OK, "{\"ok\":true}");

        } catch (CsvStore.ConflictException ex) {
            writeError(response, HttpServletResponse.SC_CONFLICT, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            writeError(response, HttpServletResponse.SC_BAD_REQUEST, ex.getMessage());
        } catch (Exception ex) {
            writeError(response, HttpServletResponse.SC_INTERNAL_SERVER_ERROR,
                    "Speichern fehlgeschlagen: " + ex.getMessage());
        }
    }

    private static int parseInt(String raw, String name) {
        Integer value = parseOptionalInt(raw, name);
        if (value == null) {
            throw new IllegalArgumentException("Parameter " + name + " fehlt.");
        }
        return value;
    }

    private static Integer parseOptionalInt(String raw, String name) {
        if (raw == null || raw.trim().isEmpty()) {
            return null;
        }
        try {
            return Integer.parseInt(raw.trim());
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Ungültiger Parameter " + name + ".");
        }
    }

    private static Double parseCoordinate(String raw, String name) {
        if (raw == null || raw.trim().isEmpty()) {
            throw new IllegalArgumentException("Parameter " + name + " fehlt.");
        }
        try {
            double value = Double.parseDouble(raw.trim());
            if (!Double.isFinite(value)) {
                throw new NumberFormatException();
            }
            return value;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Ungültige Koordinate " + name + ".");
        }
    }

    private static void writeError(HttpServletResponse response, int status, String message)
            throws IOException {
        DataServlet.writeJson(response, status,
                "{\"ok\":false,\"error\":" + DataServlet.jsonString(message) + "}");
    }
}
