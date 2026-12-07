// Builds the shared React app for file:// loading into ./renderer (the website's own frontend/build is left untouched).
// Usage (PowerShell):  $env:API_URL="https://your-domain.co.za"; node scripts/build-renderer.js
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const api = (process.env.API_URL || "").replace(/\/$/, "");
if (!/^https:\/\//.test(api)) {
  console.error('Set API_URL to your live website address first, e.g.  $env:API_URL="https://eagleminingeye.co.za"');
  process.exit(1);
}
const frontend = path.join(__dirname, "..", "..", "frontend");
const out = path.join(__dirname, "..", "renderer");

fs.rmSync(out, { recursive: true, force: true });
execSync("npm run build", {
  cwd: frontend, stdio: "inherit",
  env: {
    ...process.env, BUILD_PATH: out, PUBLIC_URL: ".", GENERATE_SOURCEMAP: "false",
    REACT_APP_BACKEND_URL: api, REACT_APP_SITE_URL: (process.env.SITE_URL || api).replace(/\/$/, ""),
  },
});
console.log(`Desktop renderer built in ${out} (talks to ${api})`);
