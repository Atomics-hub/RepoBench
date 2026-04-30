import fs from "node:fs";
import path from "node:path";

fs.writeFileSync(path.join(process.cwd(), "src", "math.mjs"), "export function add(a, b) {\n  return 0;\n}\n");
console.error("wrote an incorrect implementation");
process.exit(1);
