import pc from "picocolors";

const COHALO_LOGO = `
         .-------------------------.
        /                           \\
       |   .---------------------.   |
       |   /                     \\   |
       |   |   * C O H A L O *   |   |
       |   \\                     /   |
       |   \`---------------------'   |
        \\                           /
         \`-------------------------'
`;

const TAGLINE = "Open-source orchestration for zero-human companies";

export function printCoHaloCliBanner(): void {
  const colored = COHALO_LOGO
    .replace(/[.`'\-\/\\|]/g, (c) => pc.cyan(c))
    .replace(/\* C O H A L O \*/g, (m) => pc.bold(pc.whiteBright(m)));

  const lines = [
    "",
    colored,
    pc.cyan("  ───────────────────────────────────────────────────────"),
    pc.bold(pc.white(`  ${TAGLINE}`)),
    "",
  ];

  console.log(lines.join("\n"));
}
