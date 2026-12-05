package omsrad;

import javax.servlet.ServletContextEvent;
import javax.servlet.ServletContextListener;

/**
 * Initialisiert das persistente CSV-Verzeichnis beim App-Start.
 * Vorhandene Dateien werden nicht überschrieben.
 */
public class DataBootstrap implements ServletContextListener {

    @Override
    public void contextInitialized(ServletContextEvent event) {
        try {
            CsvStore.init(event.getServletContext());
        } catch (Exception ex) {
            throw new IllegalStateException(
                    "CSV-Datenspeicher konnte nicht initialisiert werden.", ex);
        }
    }

    @Override
    public void contextDestroyed(ServletContextEvent event) {
        // nichts zu tun
    }
}
