/** The Rollo skill: the one place where the rules for good films live. The app and any agent that uses the skill read the same files. */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const beside = dirname(process.execPath);
export const SKILL = [process.env.ROLLO_SKILL_DIR, join(import.meta.dir, "../skills/rollo"), join(beside, "skills/rollo"), join(beside, "../Resources/skills/rollo")].find((p) => p && existsSync(join(p, "SKILL.md"))) ?? "";
/** Read fresh every time, so a change to the skill counts from the next scene on. */
export function rule(...names: string[]) { if (!SKILL) throw new Error("The Rollo skill is missing. Reinstall Rollo."); return names.map((n) => readFileSync(join(SKILL, "references", n + ".md"), "utf8").trim()).join("\n\n"); }
