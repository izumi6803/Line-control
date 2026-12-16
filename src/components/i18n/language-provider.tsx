"use client";

import * as React from "react";
import { EN_TRANSLATIONS, translatePhrase, type Language } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type LanguageContextValue = {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string) => string;
};

const LanguageContext = React.createContext<LanguageContextValue | null>(null);
const LANG_COOKIE = "lc_lang";

type TextState = { base: string; translated: string };
type AttrState = Map<string, TextState>;

const textState = new WeakMap<Text, TextState>();
const attrState = new WeakMap<Element, AttrState>();
const ATTRS = ["placeholder", "title", "aria-label"] as const;

function preserveWhitespace(value: string): { leading: string; trailing: string; core: string } {
  const leading = value.match(/^\s*/)?.[0] ?? "";
  const trailing = value.match(/\s*$/)?.[0] ?? "";
  return {
    leading,
    trailing,
    core: value.slice(leading.length, value.length - trailing.length),
  };
}

function translateValue(value: string): string | null {
  const { leading, trailing, core } = preserveWhitespace(value);
  if (!core) return null;
  const translated = translatePhrase(core);
  return translated ? `${leading}${translated}${trailing}` : null;
}

function shouldSkip(node: Node): boolean {
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!element) return true;
  if (element.closest("[data-no-i18n], [translate='no']")) return true;
  return Boolean(element.closest("script, style, noscript, textarea, code, pre"));
}

function processTextNode(node: Text) {
  if (shouldSkip(node)) return;
  const current = node.nodeValue ?? "";
  if (!current.trim()) return;

  const existing = textState.get(node);
  if (existing) {
    if (current === existing.translated) return;
    if (current !== existing.base) {
      const translated = translateValue(current) ?? current;
      existing.base = current;
      existing.translated = translated;
    }
    if (existing.translated !== current) node.nodeValue = existing.translated;
    return;
  }

  const translated = translateValue(current);
  if (translated) {
    textState.set(node, { base: current, translated });
    node.nodeValue = translated;
  }
}

function processAttributes(element: Element) {
  if (shouldSkip(element)) return;
  let states = attrState.get(element);
  if (!states) {
    states = new Map();
    attrState.set(element, states);
  }

  for (const attr of ATTRS) {
    const current = element.getAttribute(attr);
    if (!current || !current.trim()) continue;
    const existing = states.get(attr);
    if (existing) {
      if (current === existing.translated) continue;
      if (current !== existing.base) {
        existing.base = current;
        existing.translated = translateValue(current) ?? current;
      }
      if (existing.translated !== current) element.setAttribute(attr, existing.translated);
    } else {
      const translated = translateValue(current);
      if (translated) {
        states.set(attr, { base: current, translated });
        element.setAttribute(attr, translated);
      }
    }
  }
}

function walkEnglish(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    processTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;

  if (root.nodeType === Node.ELEMENT_NODE) processAttributes(root as Element);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) processTextNode(node as Text);
    else processAttributes(node as Element);
    node = walker.nextNode();
  }
}

function restoreVietnamese(root: Node = document.body) {
  if (root.nodeType === Node.TEXT_NODE) {
    const text = root as Text;
    const existing = textState.get(text);
    if (existing && text.nodeValue === existing.translated) {
      text.nodeValue = existing.base;
      textState.delete(text);
    }
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;

  if (root.nodeType === Node.ELEMENT_NODE) {
    const element = root as Element;
    const states = attrState.get(element);
    if (states) {
      for (const [attr, state] of states) {
        if (element.getAttribute(attr) === state.translated) element.setAttribute(attr, state.base);
      }
      attrState.delete(element);
    }
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node as Text;
      const existing = textState.get(text);
      if (existing && text.nodeValue === existing.translated) {
        text.nodeValue = existing.base;
        textState.delete(text);
      }
    } else {
      const element = node as Element;
      const states = attrState.get(element);
      if (states) {
        for (const [attr, state] of states) {
          if (element.getAttribute(attr) === state.translated) element.setAttribute(attr, state.base);
        }
        attrState.delete(element);
      }
    }
    node = walker.nextNode();
  }
}

export function LanguageProvider({
  initialLang,
  children,
}: {
  initialLang: Language;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = React.useState<Language>(initialLang);

  React.useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  React.useEffect(() => {
    const observer = new MutationObserver((mutations) => {
      if (lang !== "en") return;
      for (const mutation of mutations) {
        if (mutation.type === "characterData") processTextNode(mutation.target as Text);
        if (mutation.type === "childList") {
          mutation.addedNodes.forEach((node) => walkEnglish(node));
        }
      }
    });

    if (lang === "en") {
      walkEnglish(document.body);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    } else {
      restoreVietnamese();
    }

    return () => observer.disconnect();
  }, [lang]);

  function setLang(next: Language) {
    setLangState(next);
    document.documentElement.lang = next;
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  const t = React.useCallback(
    (key: string) => (lang === "en" ? EN_TRANSLATIONS[key] ?? key : key),
    [lang],
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = React.useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}

export function LanguageSwitch({ className }: { className?: string }) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      className={cn("inline-flex items-center rounded-lg border border-border bg-surface p-0.5", className)}
      role="group"
      aria-label="Ngôn ngữ / Language"
      data-no-i18n
    >
      <button
        type="button"
        onClick={() => setLang("vi")}
        aria-pressed={lang === "vi"}
        className={cn(
          "h-7 rounded-md px-2 text-[11px] font-semibold transition-colors",
          lang === "vi" ? "bg-primary text-primary-foreground" : "text-muted hover:text-foreground",
        )}
      >
        VI
      </button>
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        className={cn(
          "h-7 rounded-md px-2 text-[11px] font-semibold transition-colors",
          lang === "en" ? "bg-primary text-primary-foreground" : "text-muted hover:text-foreground",
        )}
      >
        EN
      </button>
    </div>
  );
}
