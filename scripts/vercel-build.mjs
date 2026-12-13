// Vercel build: apply the schema + seed scheme data on the production Postgres (Supabase), then build.
// Both steps are idempotent. (Vercel runs `vercel-build` instead of `build` when it exists.)
import { execSync } from "node:child_process";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });
run("npx prisma generate");
run("npx prisma db push --skip-generate");
run("npx prisma db seed");
run("npx next build");
