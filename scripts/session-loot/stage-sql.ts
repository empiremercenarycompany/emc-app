// Usage: node --experimental-strip-types scripts/session-loot/stage-sql.ts <batch.json>
// Prints SQL that stages each batch for review. Run the SQL as a database operator
// (SQL editor or psql). This stages only. It never approves and never impersonates a user.
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("Pass the batch JSON file.");
  process.exit(1);
}

const parsed = JSON.parse(readFileSync(file, "utf8"));
const batches = Array.isArray(parsed) ? parsed : [parsed];
const out: string[] = ["begin;"];
for (const batch of batches) {
  out.push(`select public.operator_stage_loot_batch(${lit(JSON.stringify(batch))}::jsonb);`);
}
out.push("commit;");
console.log(out.join("\n"));

function lit(value: string): string {
  return "'" + value.replace(/'/g, "''") + "'";
}
