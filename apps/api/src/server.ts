import http from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";
import { initializeSocketServer } from "./sockets";

const app = createApp();
const server = http.createServer(app);
initializeSocketServer(server);

server.listen(env.port, () => {
  console.log(`Avigenx Solutions LMS API running at ${env.apiUrl} (port ${env.port})`);
});
