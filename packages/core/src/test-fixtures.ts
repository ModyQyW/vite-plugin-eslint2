export const makeCountingESLintSource = ({
  initLog,
  lintLog,
}: {
  initLog?: string;
  lintLog: string;
}) => {
  const lines = [
    'import { appendFileSync } from "node:fs";',
    "export class ESLint {",
  ];
  if (initLog) {
    lines.push(
      `  constructor() { appendFileSync(new URL("./${initLog}", import.meta.url), "init\\n"); }`,
    );
  }
  lines.push(
    "  async isPathIgnored() { return false; }",
    "  async lintFiles(files) {",
    "    const paths = Array.isArray(files) ? files : [files];",
    `    appendFileSync(new URL("./${lintLog}", import.meta.url), String(paths.length) + "\\n");`,
    "    return paths.map((filePath) => ({",
    "      filePath,",
    "      messages: [],",
    "      suppressedMessages: [],",
    "      errorCount: 0,",
    "      fatalErrorCount: 0,",
    "      warningCount: 0,",
    "      fixableErrorCount: 0,",
    "      fixableWarningCount: 0,",
    "    }));",
    "  }",
    "  async loadFormatter() { return { format: async () => '' }; }",
    "  static async outputFixes() {}",
    "}",
  );
  return lines.join("\n");
};
