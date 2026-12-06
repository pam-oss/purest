/**
 * Renders the small markdown subset used by the local Science article:
 * headings, paragraphs, lists, bold, italic, and links.
 */

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderEmphasis(source: string): string {
  return escapeHtml(source)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function renderLink(text: string, url: string): string {
  const pubmed = url.startsWith("https://pubmed.ncbi.nlm.nih.gov/");
  const extra = pubmed ? ' target="_blank" rel="noopener noreferrer"' : "";
  return `<a href="${escapeHtml(url)}" class="text-foreground underline underline-offset-4"${extra}>${renderEmphasis(text)}</a>`;
}

function renderInline(source: string): string {
  const pieces: string[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  for (const match of source.matchAll(re)) {
    const index = match.index ?? 0;
    pieces.push(renderEmphasis(source.slice(last, index)));
    pieces.push(renderLink(match[1], match[2]));
    last = index + match[0].length;
  }
  pieces.push(renderEmphasis(source.slice(last)));
  return pieces.join("");
}

/** Swaps the large jar price for the amount the catalog currently shows. */
export function applyLargeJarPrice(markdown: string, price: string | null): string {
  if (!price) return markdown;
  const pattern = /large jar \(20 servings, \$[0-9]+(?:\.[0-9]{2})?\)/;
  if (!pattern.test(markdown)) {
    throw new Error("Could not find the large jar price in the science article");
  }
  return markdown.replace(pattern, `large jar (20 servings, ${price})`);
}

/**
 * The file's h1 is the page title and its italic first line is the date.
 * Those render in the article header, so the body starts at the first paragraph.
 */
export function renderScienceBody(markdown: string): string {
  const blocks = markdown.replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  const html: string[] = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("# ") && !trimmed.startsWith("## ")) continue;
    if (trimmed === "*December 1, 2026*") continue;
    if (trimmed === "---") {
      html.push('<hr class="my-10 border-foreground/20" />');
      continue;
    }
    if (trimmed.startsWith("## ")) {
      html.push(
        `<h2 class="pt-8 font-serif text-2xl tracking-tight text-foreground md:text-3xl">${renderInline(trimmed.slice(3).trim())}</h2>`,
      );
      continue;
    }

    const lines = trimmed.split("\n").map((line) => line.trim()).filter(Boolean);
    if (lines.every((line) => line.startsWith("- "))) {
      const items = lines.map((line) => `<li>${renderInline(line.slice(2).trim())}</li>`).join("");
      html.push(`<ul class="list-disc space-y-3 pl-5">${items}</ul>`);
      continue;
    }
    if (lines.every((line) => /^\d+\.\s/.test(line))) {
      const items = lines.map((line) => `<li>${renderInline(line.replace(/^\d+\.\s+/, ""))}</li>`).join("");
      html.push(`<ol class="list-decimal space-y-3 pl-5">${items}</ol>`);
      continue;
    }

    html.push(`<p>${renderInline(trimmed)}</p>`);
  }

  return html.join("\n");
}
