import fs from "node:fs";
import path from "node:path";

fs.writeFileSync(path.join(process.cwd(), "src", "math.mjs"), "export function add(a, b) {\n  return a + b;\n}\n");
console.log(JSON.stringify({ costUsd: 0.01, inputTokens: 100, outputTokens: 20 }));
