/** Renders plain-text content safely (React escapes everything); blank lines become paragraphs. */
export function Body({ text, className }: { text?: string | null; className?: string }) {
  if (!text) return null;
  return (
    <div className={`space-y-4 leading-7 ${className ?? ""}`}>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className="whitespace-pre-line">{p}</p>
      ))}
    </div>
  );
}
