"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type MouseEvent,
} from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  articleContentToHtml,
  safeArticleHref,
  sanitizeArticleHtml,
} from "@/lib/article-formatting";
import { estimateArticleReadingTime } from "@/lib/blog-reading-time";

type ToolbarAction =
  | { label: string; title: string; command: "formatBlock"; value: "h2" | "h3" }
  | { label: string; title: string; command: "bold" | "italic" | "underline" }
  | {
      label: string;
      title: string;
      command: "insertUnorderedList" | "insertOrderedList";
    };

const TOOLBAR_ACTIONS: ToolbarAction[] = [
  { label: "H2", title: "Heading level 2", command: "formatBlock", value: "h2" },
  { label: "H3", title: "Heading level 3", command: "formatBlock", value: "h3" },
  { label: "Bold", title: "Bold (Ctrl/Command+B)", command: "bold" },
  { label: "Italic", title: "Italic (Ctrl/Command+I)", command: "italic" },
  { label: "Underline", title: "Underline (Ctrl/Command+U)", command: "underline" },
  { label: "Bulleted List", title: "Bulleted list", command: "insertUnorderedList" },
  { label: "Numbered List", title: "Numbered list", command: "insertOrderedList" },
];

function isEditorSelection(editor: HTMLDivElement): boolean {
  const selection = window.getSelection();
  return Boolean(
    selection?.rangeCount &&
      editor.contains(selection.getRangeAt(0).commonAncestorContainer),
  );
}

export function ArticleContentEditor({
  defaultValue = "",
  onContentChange,
}: {
  defaultValue?: string;
  onContentChange?: (content: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const linkRangeRef = useRef<Range | null>(null);
  const hasSelectedLinkTextRef = useRef(false);
  const [serializedContent, setSerializedContent] = useState(() =>
    articleContentToHtml(defaultValue),
  );
  const [linkError, setLinkError] = useState("");
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState("link text");
  const linkDialogFields = useMemo(
    () => [
      {
        name: "label",
        label: "Link text",
        defaultValue: linkLabel,
        required: true,
      },
      {
        name: "href",
        label: "Link URL",
        placeholder: "https://example.com or /calculator",
        required: true,
      },
    ],
    [linkLabel],
  );

  useEffect(() => {
    document.execCommand("defaultParagraphSeparator", false, "p");
    if (editorRef.current) {
      editorRef.current.innerHTML = articleContentToHtml(defaultValue);
    }
  }, [defaultValue]);

  function syncContent() {
    const editor = editorRef.current;
    if (!editor) return;
    const sanitized = sanitizeArticleHtml(editor.innerHTML);
    setSerializedContent(sanitized);
    onContentChange?.(sanitized);
    setLinkError("");
  }

  function keepSelection(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
  }

  function applyCommand(action: ToolbarAction) {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    if (!isEditorSelection(editor)) {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    }
    if (action.command === "formatBlock") {
      document.execCommand(action.command, false, `<${action.value}>`);
    } else {
      document.execCommand(action.command, false);
    }
    syncContent();
  }

  function insertLink() {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const selection = window.getSelection();
    const hasSelection = Boolean(
      selection?.rangeCount &&
        !selection.isCollapsed &&
        editor.contains(selection.getRangeAt(0).commonAncestorContainer),
    );
    const selectedText = hasSelection ? selection?.toString() ?? "" : "";
    linkRangeRef.current =
      selection?.rangeCount &&
      editor.contains(selection.getRangeAt(0).commonAncestorContainer)
        ? selection.getRangeAt(0).cloneRange()
        : null;
    hasSelectedLinkTextRef.current = hasSelection;
    setLinkLabel(selectedText || "link text");
    setLinkError("");
    setLinkDialogOpen(true);
  }

  function confirmLink(fields: Record<string, string>): boolean {
    const editor = editorRef.current;
    if (!editor) return false;
    const href = safeArticleHref(fields.href ?? "");
    if (!href) {
      setLinkError(
        "Use a secure https:// link or an internal path beginning with /.",
      );
      return false;
    }

    const selection = window.getSelection();
    const range = linkRangeRef.current ?? document.createRange();
    if (!linkRangeRef.current) {
      range.selectNodeContents(editor);
      range.collapse(false);
    }
    const link = document.createElement("a");
    link.href = href;
    if (hasSelectedLinkTextRef.current) {
      link.append(range.extractContents());
    } else {
      link.textContent = (fields.label ?? "").trim() || "link text";
    }
    range.insertNode(link);
    range.setStartAfter(link);
    range.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(range);
    linkRangeRef.current = null;
    syncContent();
    return true;
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    const editor = editorRef.current;
    if (!editor) return;
    event.preventDefault();
    editor.focus();

    const selection = window.getSelection();
    const range =
      selection?.rangeCount && isEditorSelection(editor)
        ? selection.getRangeAt(0)
        : document.createRange();
    if (!selection?.rangeCount || !isEditorSelection(editor)) {
      range.selectNodeContents(editor);
      range.collapse(false);
    }

    const clipboardHtml = event.clipboardData.getData("text/html");
    const sanitizedHtml = clipboardHtml ? sanitizeArticleHtml(clipboardHtml) : "";
    let insertedNode: Node;
    if (sanitizedHtml) {
      const template = document.createElement("template");
      template.innerHTML = sanitizedHtml;
      const fragment = template.content;
      insertedNode = fragment.lastChild ?? document.createTextNode("");
      range.deleteContents();
      range.insertNode(fragment);
    } else {
      const plainText = event.clipboardData.getData("text/plain");
      insertedNode = document.createTextNode(plainText);
      range.deleteContents();
      range.insertNode(insertedNode);
    }

    if (insertedNode.parentNode) {
      range.setStartAfter(insertedNode);
      range.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    syncContent();
  }

  function preventDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
  }

  function insertOutline(template: string) {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);

    const separator = editor.textContent?.trim() ? "<p><br></p>" : "";
    const templateElement = document.createElement("template");
    templateElement.innerHTML = sanitizeArticleHtml(`${separator}${template}`);
    const fragment = templateElement.content;
    const lastNode = fragment.lastChild;
    if (lastNode) {
      range.insertNode(fragment);
      range.setStartAfter(lastNode);
      range.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    syncContent();
  }

  const readingTime = estimateArticleReadingTime(serializedContent);

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">
          Starter outlines (append to draft)
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            onClick={() =>
              insertOutline(
                "<h2>Understand your energy needs</h2><p>List the appliances and estimate daily energy use.</p>" +
                  "<h2>Assess the site</h2><p>Describe roof space, shading, wiring, and location considerations in Kenya.</p>" +
                  "<h2>Choose system components</h2><p>Explain panels, inverter, battery, protection, and sizing trade-offs.</p>" +
                  "<h2>Plan installation and costs</h2><p>Cover quotations, permits where applicable, installation, and maintenance.</p>" +
                  '<h2>Next steps</h2><p><a href="/calculator">Estimate your system</a> or ' +
                  '<a href="/book-survey">book a site survey</a>.</p>',
              )
            }
            onMouseDown={keepSelection}
            type="button"
          >
            Kenyan solar guide
          </button>
          <button
            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            onClick={() =>
              insertOutline(
                "<h2>Start with essential loads</h2><p>Identify what must stay powered during an outage.</p>" +
                  "<h2>Size inverter and battery</h2><p>Explain power, energy capacity, runtime, and limits.</p>" +
                  "<h2>Check site and safety requirements</h2><p>Discuss wiring, ventilation, protection, and qualified installation.</p>" +
                  "<h2>Compare options and maintenance</h2><p>Set expectations for costs, warranties, and routine checks.</p>" +
                  '<h2>Next steps</h2><p><a href="/calculator">Estimate backup needs</a> or ' +
                  '<a href="/book-survey">arrange a site assessment</a>.</p>',
              )
            }
            onMouseDown={keepSelection}
            type="button"
          >
            Backup power guide
          </button>
        </div>
      </div>
      <div
        aria-label="Article formatting toolbar"
        className="flex flex-wrap items-center gap-2"
        role="toolbar"
      >
        {TOOLBAR_ACTIONS.map((action) => (
          <button
            aria-label={action.title}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            key={action.label}
            onClick={() => applyCommand(action)}
            onMouseDown={keepSelection}
            title={action.title}
            type="button"
          >
            {action.label}
          </button>
        ))}
        <button
          aria-label="Insert link"
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          onClick={insertLink}
          onMouseDown={keepSelection}
          type="button"
        >
          Link
        </button>
      </div>
      <div
        aria-label="Article content editor"
        className="min-h-[260px] rounded-md border border-input bg-white px-4 py-3 text-base leading-7 text-slate-800 outline-none focus-within:ring-2 focus-within:ring-emerald-700 [&_a]:text-emerald-800 [&_a]:underline [&_h2]:my-4 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:my-3 [&_h3]:text-xl [&_h3]:font-bold [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_strong]:font-bold [&_u]:underline [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6"
        contentEditable
        onInput={syncContent}
        onKeyUp={syncContent}
        onPaste={handlePaste}
        onDrop={preventDrop}
        ref={editorRef}
        role="textbox"
        spellCheck
        suppressContentEditableWarning
        aria-multiline="true"
      />
      <input name="content" type="hidden" value={serializedContent} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Format selected text or the active paragraph. Use Ctrl/Command+B, Ctrl/Command+I, and Ctrl/Command+U for emphasis.
        </span>
        <span
          aria-live="polite"
          className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700"
        >
          Estimated reading time: {readingTime.label}
        </span>
      </div>
      <ConfirmDialog
        description="Add a link using a secure HTTPS address or an internal path beginning with /."
        fields={linkDialogFields}
        onConfirm={({ fields }) => confirmLink(fields)}
        onOpenChange={setLinkDialogOpen}
        open={linkDialogOpen}
        title="Insert article link"
        validationError={linkError}
      />
    </div>
  );
}
