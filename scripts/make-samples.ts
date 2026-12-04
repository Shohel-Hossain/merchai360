import { writeFile } from "node:fs/promises";
import { demoPack } from "./demo-content";
for (const v of [1, 2] as const) await writeFile(`samples/NV-KT-2417-tech-pack-v${v}.pdf`, await demoPack(v).pdf());
