import Link from "next/link";
import type { Block, Inline, LegalDocument } from "../../lib/legal";
import styles from "./legal.module.css";

function InlineText({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((part, index) => {
        if (part.kind === "strong") return <strong key={index}>{part.text}</strong>;
        if (part.kind === "code") return <code key={index}>{part.text}</code>;
        if (part.kind === "link") {
          const external = part.href.startsWith("http");
          return (
            <a
              href={part.href}
              key={index}
              rel={external ? "noreferrer" : undefined}
              target={external ? "_blank" : undefined}
            >
              {part.text}
            </a>
          );
        }
        return <span key={index}>{part.text}</span>;
      })}
    </>
  );
}

function BlockView({ block }: { block: Block }) {
  if (block.kind === "heading") {
    // The id is what the contents list links to, and what someone quoting a
    // section can point at.
    return block.level === 2 ? (
      <h2 id={block.id}><InlineText parts={block.text} /></h2>
    ) : (
      <h3 id={block.id}><InlineText parts={block.text} /></h3>
    );
  }

  if (block.kind === "list") {
    const items = block.items.map((item, index) => (
      <li key={index}><InlineText parts={item} /></li>
    ));
    return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
  }

  if (block.kind === "table") {
    return (
      // Wide content scrolls inside its own box rather than making the page
      // scroll sideways on a phone.
      <div className={styles.tableScroll}>
        <table>
          <thead>
            <tr>{block.head.map((cell, index) => <th key={index}><InlineText parts={cell} /></th>)}</tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, index) => <td key={index}><InlineText parts={cell} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return <p><InlineText parts={block.text} /></p>;
}

export function LegalDocumentView({
  document,
  other,
}: {
  document: LegalDocument;
  other: { href: string; label: string };
}) {
  const sections = document.blocks.filter(
    (block): block is Extract<Block, { kind: "heading" }> =>
      block.kind === "heading" && block.level === 2,
  );

  return (
    <main className={styles.page}>
      <header className={styles.masthead}>
        <Link className={styles.brand} href="/">Trippy</Link>
        <nav aria-label="Legal">
          <Link href={other.href}>{other.label}</Link>
        </nav>
      </header>

      <article className={styles.document}>
        <h1>{document.title}</h1>
        {document.effective || document.updated ? (
          <p className={styles.dates}>
            {document.effective ? <>Effective {document.effective}</> : null}
            {document.effective && document.updated ? " · " : null}
            {document.updated ? <>Last updated {document.updated}</> : null}
          </p>
        ) : null}

        {sections.length ? (
          <nav aria-label="Contents" className={styles.contents}>
            <h2>Contents</h2>
            <ol>
              {sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>
                    <InlineText parts={section.text} />
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        {document.blocks.map((block, index) => <BlockView block={block} key={index} />)}
      </article>

      <footer className={styles.footer}>
        <Link href={other.href}>{other.label}</Link>
        <Link href="/">Back to Trippy</Link>
      </footer>
    </main>
  );
}
