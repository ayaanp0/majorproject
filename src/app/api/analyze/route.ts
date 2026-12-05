import { NextResponse } from "next/server";
import { ai, AI_MODELS } from "@/ai/genkit";
import { z } from "genkit";
import { withRetryModels } from "@/ai/retry";

/** Repair the small Mermaid syntax mistakes this prompt most often produces. */
function normalizeMermaid(code: string): string {
  let out = code.trim();

  const fenced = out.match(/^```(?:mermaid)?\s*\n?([\s\S]*?)\n?```$/);
  if (fenced) out = fenced[1].trim();

  // Models often double-quote edge labels: A -- ""label"" --> B
  out = out.replace(/""/g, '"');
  // Mermaid labels render line breaks with <br/>, not literal \n.
  out = out.replace(/\\n/g, "<br/>");
  // Shorten verbose node labels: file["name (description)"] -> file["name"]
  out = out.replace(/(\[\s*")([^"]*?)\s*\([^)]*\)("\s*\])/g, "$1$2$3");

  // `A --> B: label` is not valid Mermaid; use `A -- "label" --> B`.
  out = out.replace(
    /^(\s*)([A-Za-z0-9_]+)\s*-->\s*([A-Za-z0-9_]+)\s*:\s*(.+)$/gm,
    '$1$2 -- "$4" --> $3'
  );
  // `A -- label --> B` needs quotes around the label.
  out = out.replace(
    /^(\s*)([A-Za-z0-9_]+)\s*--\s+([A-Za-z0-9_ /.-]+)\s+-->\s*([A-Za-z0-9_]+)\s*$/gm,
    '$1$2 -- "$3" --> $4'
  );
  // Bare identifier lines are not statements; drop them.
  out = out
    .split("\n")
    .filter((line) => !/^\s*[A-Za-z0-9_]+\s*$/.test(line))
    .join("\n");

  // Models sometimes omit the diagram declaration line entirely. Without it
  // Mermaid cannot render at all, so infer it from the first statement.
  out = ensureDeclaration(out);

  return out;
}

const DECLARATION_RE =
  /^(flowchart|graph|sequenceDiagram|classDiagram|erDiagram|stateDiagram|stateDiagram-v2|gantt|journey|pie|mindmap|timeline)\b/;

/** Prepends a Mermaid declaration if the code starts directly with content. */
function ensureDeclaration(code: string): string {
  const firstLine = code.split("\n").find(line => line.trim().length > 0) ?? "";
  if (DECLARATION_RE.test(firstLine.trim())) return code;

  const trimmed = firstLine.trim();
  let declaration = "graph TD";
  if (/^class\s+\w/.test(trimmed)) declaration = "classDiagram";
  else if (/^(entity|er\s)/i.test(trimmed) || /\|\|--\|\{/.test(code)) declaration = "erDiagram";
  else if (/^\[\w+\]|^\w+\s*-->|^\w+\s*---/.test(trimmed)) declaration = "graph TD";
  else if (/^(actor|participant|note\b)/i.test(trimmed)) declaration = "sequenceDiagram";

  return `${declaration}\n${code}`;
}

const RepoAnalyzeInputSchema = z.object({
  repoUrl: z.string().describe("GitHub repository URL (e.g. https://github.com/owner/repo)"),
  diagramType: z.string().optional().describe("Preferred diagram type (classDiagram, graph TD, etc.)"),
});
export type RepoAnalyzeInput = z.infer<typeof RepoAnalyzeInputSchema>;

const repoAnalyzePrompt = ai.definePrompt({
  name: "repoAnalyzePrompt",
  input: {
    schema: z.object({
      repoName: z.string(),
      fileTree: z.string(),
      preferredType: z.string().optional(),
    }),
  },
  output: {
    schema: z.object({
      diagramCode: z
        .string()
        .describe("Raw Mermaid diagram code only, with no markdown fences"),
      explanation: z
        .string()
        .optional()
        .describe("A brief plain-language explanation of the diagram"),
    }),
  },
  prompt: `You are an expert software architect. Analyze the following GitHub repository file structure and generate a Mermaid diagram representing the project architecture.

Repository: {{repoName}}
Preferred diagram type: {{preferredType}}

File tree (truncated):
\`\`\`
{{fileTree}}
\`\`\`

Rules:
- Generate valid Mermaid code only (no markdown fences, no explanations inside the code block).
- The FIRST line MUST be the diagram type declaration (e.g., \`classDiagram\`, \`graph TD\`). Never omit it.
- Declare every node on its own line using \`id["Label text"]\`. Always quote labels.
- Connect nodes with \`A --> B\` or \`A -- "label" --> B\`. NEVER write \`A --> B: label\`.
- Every line must be a node declaration or an edge. Do not output bare identifiers or prose lines.
- Every node used in an edge must be declared with the same id.
- Group files by directory/module where meaningful.
- Show relationships between modules (imports, dependencies, data flow).
- Keep node labels short: just the file or module name (max 24 characters). No parenthetical descriptions — put details in the explanation field.
- Do not include every single file; focus on the architectural structure.
- If the structure is too flat, organize by top-level directories.
- Return ONLY the raw Mermaid diagram code, no code fences.

Return an object with exactly two fields: \`diagramCode\` (the raw Mermaid code string) and \`explanation\` (a brief plain-language description).`,
});

export async function POST(req: Request) {
  try {
    const body: RepoAnalyzeInput = await req.json();

    const repoUrl = body.repoUrl.trim();
    if (!repoUrl) {
      return NextResponse.json({ error: "repoUrl is required" }, { status: 400 });
    }

    // Parse GitHub URL: https://github.com/owner/repo
    const match = repoUrl.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?(\/.*)?$/);
    if (!match) {
      return NextResponse.json({ error: "Invalid GitHub repository URL" }, { status: 400 });
    }

    const owner = match[1];
    const repo = match[2].replace(/\.git$/, "");
    const repoName = `${owner}/${repo}`;

    // Fetch default branch
    let defaultBranch = "main";
    try {
      const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
      });
      if (repoRes.ok) {
        const repoData = await repoRes.json();
        defaultBranch = repoData.default_branch || defaultBranch;
      }
    } catch {
      // ignore, fall back to "main"
    }

    // Fetch recursive tree
    const treeRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`,
      {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
      }
    );

    if (!treeRes.ok) {
      const errText = await treeRes.text();
      return NextResponse.json(
        { error: `GitHub API error: ${treeRes.status} ${errText}` },
        { status: treeRes.status }
      );
    }

    const treeData = await treeRes.json();
    const tree: Array<{ path: string; type: string; size?: number }> = treeData.tree || [];

    // Filter to meaningful source/config files, skip node_modules, dist, build, .git, etc.
    const skipPatterns = [
      /node_modules/,
      /\/dist\//,
      /\/build\//,
      /\/out\//,
      /\.git\//,
      /\/coverage\//,
      /\/\.next\//,
      /\/target\//,
      /\/vendor\//,
      /\.lock$/,
      /package-lock\.json$/,
      /yarn\.lock$/,
      /pnpm-lock\.yaml$/,
    ];

    const meaningfulExtensions = [
      ".ts", ".tsx", ".js", ".jsx", ".py", ".java", ".kt", ".go", ".rs", ".rb", ".php", ".cs",
      ".cpp", ".c", ".h", ".hpp", ".swift", ".dart", ".scala", ".clj", ".hs", ".ml", ".fs",
      ".json", ".yaml", ".yml", ".toml", ".xml", ".ini", ".cfg", ".conf",
      ".md", ".txt", ".dockerfile", "Dockerfile",
      ".graphql", ".gql",
      ".proto",
      ".sql",
      ".sh", ".bash", ".zsh", ".ps1",
      ".tf", ".hcl",
    ];

    const isMeaningful = (path: string): boolean => {
      if (skipPatterns.some((p) => p.test(path))) return false;
      const lower = path.toLowerCase();
      if (lower === "dockerfile" || lower.endsWith("dockerfile")) return true;
      return meaningfulExtensions.some((ext) => path.endsWith(ext));
    };

    const files = tree.filter((entry) => entry.type === "blob" && isMeaningful(entry.path));

    // Limit file count to keep prompt within token bounds
    const maxFiles = 300;
    const truncatedFiles = files.slice(0, maxFiles);

    const fileTree = truncatedFiles.map((f) => `  ${f.path}`).join("\n");

    let diagramCode = "";
    let explanation = "";

    try {
      const { output } = await withRetryModels(AI_MODELS, (model) =>
        repoAnalyzePrompt(
          {
            repoName,
            fileTree,
            preferredType: body.diagramType || "classDiagram",
          },
          model ? { model } : undefined
        )
      );
      diagramCode = normalizeMermaid(output?.diagramCode || "");
      explanation = output?.explanation || "";
    } catch (aiErr) {
      console.error("AI generation error:", aiErr);
      const detail = aiErr instanceof Error ? aiErr.message : String(aiErr);
      const message = /429|quota/i.test(detail)
        ? "Gemini's free-tier daily limit is used up. Try again later."
        : /503|high demand/i.test(detail)
          ? "The AI model is temporarily overloaded. Please retry in a moment."
          : "Failed to generate diagram from repository structure.";
      return NextResponse.json({ error: message }, { status: 500 });
    }

    return NextResponse.json({
      repoName,
      defaultBranch,
      totalFiles: files.length,
      truncated: files.length > maxFiles,
      diagramCode,
      explanation,
    });
  } catch (err) {
    console.error("Analyze error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
