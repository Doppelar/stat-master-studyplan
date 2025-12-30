import { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

interface MathTextProps {
  text: string | null | undefined;
  className?: string;
}

export function MathText({ text, className }: MathTextProps) {
  const stableKey = useMemo(() => {
    if (!text) return "empty";
    return `math-${text.length}-${text.slice(0, 50).replace(/\s/g, "")}`;
  }, [text]);

  if (!text) return null;

  return (
    <div key={stableKey} className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
