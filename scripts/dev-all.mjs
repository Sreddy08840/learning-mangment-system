import { spawn } from "node:child_process";

const services = [
  { name: "API:4000", cmd: "pnpm", args: ["--filter", "@avigenx/api", "dev"] },
  { name: "STUDENT:3000", cmd: "pnpm", args: ["--filter", "@avigenx/web", "dev:student"] },
  { name: "MENTOR:3001", cmd: "pnpm", args: ["--filter", "@avigenx/web", "dev:mentor"] },
  { name: "ADMIN:3002", cmd: "pnpm", args: ["--filter", "@avigenx/web", "dev:admin"] },
];

console.log("Starting Avigenx Solutions LMS (Shared API + Student/Home :3000 + Mentor :3001 + Admin :3002)...");

const children = services.map((svc) => {
  const child = spawn(svc.cmd, svc.args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  child.on("exit", (code) => {
    if (code && code !== 0) {
      console.error(`[${svc.name}] exited with code ${code}`);
    }
  });
  return child;
});

function shutdown() {
  for (const c of children) {
    c.kill();
  }
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
