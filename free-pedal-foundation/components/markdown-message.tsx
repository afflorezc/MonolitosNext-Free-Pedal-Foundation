import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const allowedElements = [
  "p", "br", "strong", "em", "del", "ul", "ol", "li", "input", "blockquote",
  "h1", "h2", "h3", "a", "code", "pre", "table", "thead", "tbody", "tr", "th", "td", "hr",
];

function safeHref(href?: string) {
  if (!href) return undefined;
  if (href.startsWith("/")) return href;
  try {
    const url = new URL(href);
    return url.protocol === "http:" || url.protocol === "https:" ? href : undefined;
  } catch {
    return undefined;
  }
}

export function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="markdown-body">
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        allowedElements={allowedElements}
        unwrapDisallowed
        components={{
          a: ({ href, children }) => (
            <a href={safeHref(href)} target="_blank" rel="noopener noreferrer">{children}</a>
          ),
          table: ({ children }) => (
            <div className="artifact-scroll my-4 rounded-xl border border-line" role="region" aria-label="Tabla de la respuesta" tabIndex={0}>
              <table className="w-full min-w-[560px] border-collapse text-sm">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th scope="col" className="border-b border-line bg-canvas px-3 py-2 text-left font-semibold">{children}</th>
          ),
          input: ({ checked }) => (
            <input type="checkbox" checked={Boolean(checked)} readOnly disabled aria-label="Elemento de lista de tareas" />
          ),
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}
