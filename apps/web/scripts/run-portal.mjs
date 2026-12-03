import { spawn } from "node:child_process";
import path from "node:path";

const [, , mode = "dev", portal = "student"] = process.argv;

const PORTALS = {
  student: { port: "3000", distDir: ".next-student" },
  mentor: { port: "3001", distDir: ".next-mentor" },
  admin: { port: "3002", distDir: ".next-admin" },
};

const cfg = PORTALS[portal];
if (!cfg) {
  console.error(`Unknown portal "${portal}". Use: student | mentor | admin`);
  process.exit(1);
}

const nextBin = path.resolve(process.cwd(), "node_modules", ".bin", process.platform === "win32" ? "next.cmd" : "next");
const args = mode === "start" ? ["start", "-p", cfg.port] : ["dev", "-p", cfg.port];

const child = spawn(nextBin, args, {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    PORT: cfg.port,
    NEXT_DIST_DIR: mode === "start" ? ".next" : cfg.distDir,
    NEXT_PUBLIC_PORTAL_ROLE: portal.toUpperCase(),
  },
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
