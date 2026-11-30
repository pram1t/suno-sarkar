// Vercel build: create + seed the SQLite database that ships with the functions, then build Next.
// (Vercel runs `vercel-build` instead of `build` when it exists.)
import { execSync } from "node:child_process";

const env = { ...process.env, DATABASE_URL: "file:./suno.db" }; // relative to prisma/ -> prisma/suno.db
const run = (cmd) => execSync(cmd, { stdio: "inherit", env });

run("npx prisma generate");
run("npx prisma db push --skip-generate --accept-data-loss");
run("npx prisma db seed");
run("npx next build");
