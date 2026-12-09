import http from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";
import { isGoogleConfigured } from "./services/google-auth.service";
import { pullNewRegistrationsFromGoogleSheet } from "./services/registration-pipeline.service";
import { initializeSocketServer } from "./sockets";

const app = createApp();
const server = http.createServer(app);
initializeSocketServer(server);

server.listen(env.port, () => {
  console.log(`Avigenx Solutions LMS API running at ${env.apiUrl} (port ${env.port})`);

  if (!env.isTest && isGoogleConfigured().configured) {
    const intervalMs = Number(process.env.GOOGLE_SHEET_POLL_INTERVAL_MS || 20000);
    if (intervalMs >= 5000) {
      setInterval(() => {
        pullNewRegistrationsFromGoogleSheet()
          .then((res) => {
            if (res.processedCount > 0) {
              console.log(
                `[GoogleSheetPoller] Imported ${res.processedCount} new registration(s) from Google Sheet.`,
              );
            }
          })
          .catch(() => undefined);
      }, intervalMs);
    }
  }
});
