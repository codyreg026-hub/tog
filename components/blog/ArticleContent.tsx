"use client";

import type { ReactNode } from "react";
import {
  looksLikeRichArticleHtml,
  parseArticleContent,
  parseRichArticleHtml,
  type ArticleInlineNode,
  type RichArticleNode,
} from "@/lib/article-formatting";

function renderInline(nodes: ArticleInlineNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === "text") {
      return node.value;
    }
    if (node.type === "link") {
      return (
        <a
          className="font-medium text-emerald-800 underline underline-offset-4 hover:text-emerald-950"
          href={node.href}
          key={key}
          rel={node.href.startsWith("https://") ? "noopener noreferrer" : undefined}
          target={node.href.startsWith("https://") ? "_blank" : undefined}
        >
          {renderInline(node.label, key)}
        </a>
      );
    }

    const children = renderInline(node.children, key);
    switch (node.type) {
      case "bold":
        return <strong key={key}>{children}</strong>;
      case "italic":
        return <em key={key}>{children}</em>;
      case "underline":
        return <u key={key}>{children}</u>;
    }
  });
}

function renderRichNodes(nodes: RichArticleNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === "text") return node.value;

    const children = renderRichNodes(node.children, key);
    switch (node.tag) {
      case "h2":
        return (
          <h2 className="pt-3 text-2xl font-bold tracking-tight text-slate-950" key={key}>
            {children}
          </h2>
        );
      case "h3":
        return (
          <h3 className="pt-2 text-xl font-bold text-slate-950" key={key}>
            {children}
          </h3>
        );
      case "p":
        return <p key={key}>{children}</p>;
      case "strong":
        return <strong key={key}>{children}</strong>;
      case "em":
        return <em key={key}>{children}</em>;
      case "u":
        return <u key={key}>{children}</u>;
      case "ul":
      case "ol": {
        const List = node.tag;
        return (
          <List
            className={`space-y-2 pl-6 ${node.tag === "ul" ? "list-disc" : "list-decimal"}`}
            key={key}
          >
            {children}
          </List>
        );
      }
      case "li":
        return <li key={key}>{children}</li>;
      case "a":
        return node.href ? (
          <a
            className="font-medium text-emerald-800 underline underline-offset-4 hover:text-emerald-950"
            href={node.href}
            key={key}
            rel={node.href.startsWith("https://") ? "noopener noreferrer" : undefined}
            target={node.href.startsWith("https://") ? "_blank" : undefined}
          >
            {children}
          </a>
        ) : (
          <span key={key}>{children}</span>
        );
      case "br":
        return <br key={key} />;
    }
  });
}

export function ArticleContent({
  content,
  className = "",
}: {
  content: string;
  className?: string;
}) {
  if (looksLikeRichArticleHtml(content)) {
    return (
      <div className={`space-y-6 text-base leading-8 text-slate-700 ${className}`}>
        {renderRichNodes(parseRichArticleHtml(content), "rich")}
      </div>
    );
  }

  const blocks = parseArticleContent(content);

  return (
    <div className={`space-y-6 text-base leading-8 text-slate-700 ${className}`}>
      {blocks.map((block, index) => {
        const key = `block-${index}`;
        if (block.type === "h2") {
          return (
            <h2
              className="pt-3 text-2xl font-bold tracking-tight text-slate-950"
              key={key}
            >
              {renderInline(block.children, key)}
            </h2>
          );
        }
        if (block.type === "h3") {
          return (
            <h3 className="pt-2 text-xl font-bold text-slate-950" key={key}>
              {renderInline(block.children, key)}
            </h3>
          );
        }
        if (block.type === "unordered-list" || block.type === "ordered-list") {
          const List = block.type === "unordered-list" ? "ul" : "ol";
          return (
            <List
              className={`space-y-2 pl-6 ${
                block.type === "unordered-list" ? "list-disc" : "list-decimal"
              }`}
              key={key}
            >
              {block.items.map((item, itemIndex) => (
                <li key={`${key}-${itemIndex}`}>
                  {renderInline(item, `${key}-${itemIndex}`)}
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={key}>{renderInline(block.children, key)}</p>
        );
      })}
    </div>
  );
}
