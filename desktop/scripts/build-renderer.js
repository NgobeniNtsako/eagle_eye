// Builds the shared React app for file:// loading and copies it into ./renderer.
// Usage: API_URL=https://your-domain.co.za node scripts/build-renderer.js
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const api = process.env.API_URL;
if (!api) { console.error("Set API_URL to your live backend, e.g. API_URL=https://eagleeyemining.co.za"); process.exit(1); }
const frontend = path.join(__dirname, "..", "..", "frontend");
const out = path.join(__dirname, "..", "renderer");

execSync("yarn build", {
  cwd: frontend, stdio: "inherit",
  env: { ...process.env, PUBLIC_URL: ".", REACT_APP_BACKEND_URL: api, REACT_APP_SITE_URL: process.env.SITE_URL || api, GENERATE_SOURCEMAP: "false" },
});
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(frontend, "build"), out, { recursive: true });
console.log("Renderer copied to", out);
