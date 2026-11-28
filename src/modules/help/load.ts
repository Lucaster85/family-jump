import { readFile } from "node:fs/promises";
import path from "node:path";
import { HELP_TOPICS, type HelpTopic } from "@/content/help";

export function getHelpTopic(id: string): HelpTopic | undefined {
  return HELP_TOPICS.find((topic) => topic.id === id);
}

/** Lee el Markdown de un tema (sin el comentario `<!-- ref: … -->` del final). */
export async function readHelpTopic(topic: HelpTopic): Promise<string> {
  const file = path.join(process.cwd(), "src/content/help", topic.file);
  return (await readFile(file, "utf8")).replace(/<!--[\s\S]*?-->/g, "").trim();
}
