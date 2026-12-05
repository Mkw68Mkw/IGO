package omsrad;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.PrintWriter;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.concurrent.TimeUnit;

import javax.servlet.ServletException;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import omsrad.CsvStore.NodeRecord;

/**
 * Führt erlaubte feste Scripts für eine Node-ID aus.
 * POST /api/execute  Parameter: nodeId
 */
public class ExecuteServlet extends HttpServlet {

    private static final long serialVersionUID = 1L;
    private static final String[] ALLOWED_SCRIPTS = { "test.ps1", "testfail.ps1" };
    private static final long TIMEOUT_SECONDS = 10;

    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response)
            throws ServletException, IOException {

        request.setCharacterEncoding("UTF-8");
        response.setCharacterEncoding("UTF-8");
        response.setContentType("text/plain; charset=UTF-8");

        Integer nodeId = null;

        try {
            nodeId = parseNodeId(request.getParameter("nodeId"));

            NodeRecord node = findNode(nodeId);

            if (node.script == null || node.script.isEmpty()) {
                throw new IllegalArgumentException("Node hat kein Script.");
            }
            if (!isAllowedScript(node.script)) {
                throw new IllegalArgumentException(
                        "Script nicht erlaubt: " + node.script);
            }

            String cluster = requireArg("Cluster", node.cluster);
            String ressource = requireArg("Ressource", node.name);
            Path scriptPath = resolveAllowedScript(node.script);

            ProcessResult result = runTestScript(scriptPath, cluster, ressource);
            String status = result.exitCode == 0 ? "1" : "0";
            CsvStore.updateNodeStatus(nodeId, status);

            if (result.exitCode == 0) {
                response.setStatus(HttpServletResponse.SC_OK);
                write(response, result.output);
            } else {
                response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
                write(response, result.output.isEmpty()
                        ? "Script fehlgeschlagen (Exit " + result.exitCode + ")."
                        : result.output);
            }

        } catch (IllegalArgumentException ex) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            write(response, ex.getMessage());
        } catch (Exception ex) {
            if (nodeId != null) {
                try {
                    CsvStore.updateNodeStatus(nodeId, "0");
                } catch (Exception ignored) {
                    // Status-Update fehlgeschlagen
                }
            }
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            write(response, "Ausführung fehlgeschlagen: " + ex.getMessage());
        }
    }

    private static boolean isAllowedScript(String scriptName) {
        for (String allowed : ALLOWED_SCRIPTS) {
            if (allowed.equals(scriptName)) {
                return true;
            }
        }
        return false;
    }

    private Path resolveAllowedScript(String scriptName) throws IOException {
        if (!isAllowedScript(scriptName)) {
            throw new IllegalArgumentException("Script nicht erlaubt: " + scriptName);
        }

        String scriptsDir = getServletContext().getRealPath("/powershell_scripts");
        if (scriptsDir == null) {
            throw new IllegalStateException(
                    "Script-Verzeichnis konnte nicht aufgelöst werden.");
        }

        Path allowed = Paths.get(scriptsDir).resolve(scriptName).toRealPath();
        Path scriptsRoot = Paths.get(scriptsDir).toRealPath();

        if (!allowed.startsWith(scriptsRoot)
                || !scriptName.equals(allowed.getFileName().toString())) {
            throw new IllegalStateException("Ungültiger Script-Pfad.");
        }
        if (!Files.isRegularFile(allowed)) {
            throw new IllegalStateException(scriptName + " wurde nicht gefunden.");
        }

        return allowed;
    }

    private static int parseNodeId(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            throw new IllegalArgumentException("Parameter nodeId fehlt.");
        }
        try {
            int id = Integer.parseInt(raw.trim());
            if (id < 1) {
                throw new IllegalArgumentException("Ungültige Node-ID.");
            }
            return id;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Ungültige Node-ID.");
        }
    }

    private static NodeRecord findNode(int nodeId) throws IOException {
        List<NodeRecord> nodes = CsvStore.readNodes();

        for (NodeRecord node : nodes) {
            if (node.id == nodeId) {
                return node;
            }
        }
        throw new IllegalArgumentException("Node nicht gefunden: " + nodeId);
    }

    private static String requireArg(String label, String value) {
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException(label + " fehlt.");
        }
        String trimmed = value.trim();
        if (trimmed.indexOf('\0') >= 0) {
            throw new IllegalArgumentException(label + " ist ungültig.");
        }
        return trimmed;
    }

    private static ProcessResult runTestScript(Path scriptPath, String cluster, String ressource)
            throws IOException, InterruptedException {

        ProcessBuilder builder = new ProcessBuilder(
                "powershell.exe",
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy", "Bypass",
                "-File", scriptPath.toString(),
                cluster,
                ressource
        );
        builder.redirectErrorStream(true);

        Process process = builder.start();
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();

        try (InputStream in = process.getInputStream()) {
            byte[] chunk = new byte[1024];
            int read;
            while ((read = in.read(chunk)) != -1) {
                buffer.write(chunk, 0, read);
            }
        }

        boolean finished = process.waitFor(TIMEOUT_SECONDS, TimeUnit.SECONDS);
        if (!finished) {
            process.destroyForcibly();
            throw new IllegalStateException("Timeout nach " + TIMEOUT_SECONDS + " Sekunden.");
        }

        int exitCode = process.exitValue();
        String output = new String(buffer.toByteArray(), Charset.defaultCharset()).trim();
        if (output.isEmpty()) {
            output = "Exit-Code " + exitCode;
        }
        return new ProcessResult(exitCode, output);
    }

    private static void write(HttpServletResponse response, String body) throws IOException {
        try (PrintWriter out = response.getWriter()) {
            out.write(body);
        }
    }

    private static final class ProcessResult {
        final int exitCode;
        final String output;

        ProcessResult(int exitCode, String output) {
            this.exitCode = exitCode;
            this.output = output;
        }
    }
}
