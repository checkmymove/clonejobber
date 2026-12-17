"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bold } from "lucide-react";
import { cn } from "@/lib/cn";
import { boldSegments, escapeHtml } from "@/lib/bold-text";

/** Stored text → editor HTML: one <div> per line, <b> for bold runs. */
function toEditorHtml(value: string): string {
  if (!value) return "";
  return value
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => {
      const inner = boldSegments(line)
        .map((s) => (s.bold ? `<b>${escapeHtml(s.text)}</b>` : escapeHtml(s.text)))
        .join("");
      return `<div>${inner || "<br>"}</div>`;
    })
    .join("");
}

type Token = { text: string; bold: boolean } | "\n";

function isBoldElement(el: HTMLElement, inherited: boolean): boolean {
  const weight = el.style.fontWeight;
  if (weight === "normal" || weight === "400" || weight === "lighter") return false;
  if (el.tagName === "B" || el.tagName === "STRONG") return true;
  if (weight === "bold" || weight === "bolder" || Number(weight) >= 600) return true;
  return inherited;
}

/** Editor DOM → stored text, with "**" opened and closed on every line. */
function fromEditor(root: HTMLElement): string {
  const tokens: Token[] = [];
  const newline = () => {
    if (tokens.length && tokens[tokens.length - 1] !== "\n") tokens.push("\n");
  };
  const walk = (node: Node, bold: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const parts = (node.textContent ?? "").replace(/\u00a0/g, " ").split("\n");
      parts.forEach((part, i) => {
        if (i > 0) tokens.push("\n");
        if (part) tokens.push({ text: part, bold });
      });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === "BR") {
      tokens.push("\n");
      return;
    }
    const block = /^(DIV|P|LI|UL|OL|H[1-6]|BLOCKQUOTE)$/.test(node.tagName);
    if (block) newline();
    const b = isBoldElement(node, bold);
    node.childNodes.forEach((child) => walk(child, b));
    if (block) newline();
  };
  root.childNodes.forEach((child) => walk(child, false));

  const lines: string[] = [];
  let runs: { text: string; bold: boolean }[] = [];
  const flush = () => {
    lines.push(
      runs
        .map(({ text, bold }) => {
          if (!bold || !text.trim()) return text;
          const [, lead, core, trail] = text.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
          return `${lead}**${core}**${trail}`;
        })
        .join(""),
    );
    runs = [];
  };
  for (const t of tokens) {
    if (t === "\n") {
      flush();
      continue;
    }
    const last = runs[runs.length - 1];
    if (last && last.bold === t.bold) last.text += t.text;
    else runs.push({ ...t });
  }
  flush();
  return lines.join("\n").replace(/\n+$/, "");
}

/**
 * A text box where selected words can be made bold (B button or Ctrl/⌘+B).
 * The value stays plain text, with bold runs wrapped in "**".
 */
export function BoldTextArea({
  value,
  onChange,
  ariaLabel,
  className,
  editorClassName,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
  editorClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const emitted = useRef<string | null>(null);
  const [boldOn, setBoldOn] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || value === emitted.current) return;
    el.innerHTML = toEditorHtml(value);
    emitted.current = value;
  }, [value]);

  useEffect(() => {
    const update = () => {
      const el = ref.current;
      const sel = document.getSelection();
      if (!el || !sel?.anchorNode || !el.contains(sel.anchorNode)) return setBoldOn(false);
      setBoldOn(document.queryCommandState("bold"));
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, []);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    const next = fromEditor(el);
    if (next === emitted.current) return;
    emitted.current = next;
    onChange(next);
  };

  const toggleBold = () => {
    ref.current?.focus();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand("bold");
    setBoldOn(document.queryCommandState("bold"));
    emit();
  };

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-line bg-white focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20",
        className,
      )}
    >
      <div className="flex items-center gap-1 border-b border-line bg-cream/50 px-1.5 py-1">
        <button
          type="button"
          // Keep the selection in the text while the button is pressed.
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleBold}
          aria-label="Bold"
          aria-pressed={boldOn}
          title="Bold (Ctrl+B / ⌘B): select words, then click"
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-md text-ink-soft hover:bg-white hover:text-ink",
            boldOn && "bg-white text-ink shadow-sm ring-1 ring-line",
          )}
        >
          <Bold className="h-4 w-4" strokeWidth={2.75} aria-hidden />
        </button>
        <span className="text-xs text-ink-mute">Select text and press B to highlight it</span>
      </div>
      <div
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        onKeyDown={(e) => {
          if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
          const key = e.key.toLowerCase();
          if (key === "b") {
            e.preventDefault();
            toggleBold();
          } else if (key === "i" || key === "u") {
            // Only bold is kept: italic and underline would be lost on save.
            e.preventDefault();
          }
        }}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        className={cn(
          "min-h-[180px] resize-y overflow-auto whitespace-pre-wrap break-words px-3 py-2 text-[15px] leading-6 text-ink outline-none [&_b]:font-bold [&_strong]:font-bold",
          editorClassName,
        )}
      />
    </div>
  );
}
