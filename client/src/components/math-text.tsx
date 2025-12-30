import { Component, type ReactNode, Fragment } from "react";
import { InlineMath, BlockMath } from "react-katex";
import { sanitizeMathInput } from "@/lib/math";

interface MathTextProps {
  text: string | null | undefined;
  className?: string;
}

type Segment =
  | { type: "text"; content: string }
  | { type: "inline"; content: string }
  | { type: "block"; content: string };

function renderTextWithLineBreaks(text: string): ReactNode {
  const lines = text.split('\n');
  return lines.map((line, i) => (
    <Fragment key={i}>
      {line}
      {i < lines.length - 1 && <br />}
    </Fragment>
  ));
}

class MathErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode; fallback: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function parseText(text: string): Segment[] {
  const segments: Segment[] = [];
  let remaining = text;

  while (remaining.length > 0) {
    const blockStart = remaining.indexOf("$$");
    const inlineStart = remaining.indexOf("\\(");

    if (blockStart === -1 && inlineStart === -1) {
      if (remaining) segments.push({ type: "text", content: remaining });
      break;
    }

    let nextStart: number;
    let isBlock: boolean;

    if (blockStart === -1) {
      nextStart = inlineStart;
      isBlock = false;
    } else if (inlineStart === -1) {
      nextStart = blockStart;
      isBlock = true;
    } else {
      isBlock = blockStart < inlineStart;
      nextStart = isBlock ? blockStart : inlineStart;
    }

    if (nextStart > 0) {
      segments.push({ type: "text", content: remaining.slice(0, nextStart) });
    }

    if (isBlock) {
      const endMarker = remaining.indexOf("$$", nextStart + 2);
      if (endMarker === -1) {
        segments.push({ type: "text", content: remaining.slice(nextStart) });
        break;
      }
      const mathContent = remaining.slice(nextStart + 2, endMarker);
      segments.push({ type: "block", content: sanitizeMathInput(mathContent) });
      remaining = remaining.slice(endMarker + 2);
    } else {
      const endMarker = remaining.indexOf("\\)", nextStart + 2);
      if (endMarker === -1) {
        segments.push({ type: "text", content: remaining.slice(nextStart) });
        break;
      }
      const mathContent = remaining.slice(nextStart + 2, endMarker);
      segments.push({ type: "inline", content: sanitizeMathInput(mathContent) });
      remaining = remaining.slice(endMarker + 2);
    }
  }

  return segments;
}

function renderMathError(error: Error, math: string) {
  console.warn("KaTeX rendering error:", error.message);
  return <span className="text-muted-foreground">{math}</span>;
}

export function MathText({ text, className }: MathTextProps) {
  if (!text) return null;

  const segments = parseText(text);

  return (
    <span className={className} style={{ whiteSpace: "pre-wrap" }}>
      {segments.map((segment, index) => {
        if (segment.type === "text") {
          return <span key={index}>{renderTextWithLineBreaks(segment.content)}</span>;
        }
        if (segment.type === "inline") {
          return (
            <MathErrorBoundary key={index} fallback={<span>\({segment.content}\)</span>}>
              <InlineMath 
                math={segment.content} 
                renderError={(error) => renderMathError(error, segment.content)}
              />
            </MathErrorBoundary>
          );
        }
        if (segment.type === "block") {
          return (
            <MathErrorBoundary key={index} fallback={<span>$${segment.content}$$</span>}>
              <span style={{ display: "block", textAlign: "center", margin: "0.5em 0" }}>
                <BlockMath 
                  math={segment.content} 
                  renderError={(error) => renderMathError(error, segment.content)}
                />
              </span>
            </MathErrorBoundary>
          );
        }
        return null;
      })}
    </span>
  );
}
