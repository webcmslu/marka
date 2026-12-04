import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { Menu, Search as SearchIcon, Printer, FileDown, Info, AArrowDown, AArrowUp } from 'lucide-react';
import { listen } from '@tauri-apps/api/event';
import { getVersion } from '@tauri-apps/api/app';
import { open, save, message } from '@tauri-apps/plugin-dialog';
import { join } from '@tauri-apps/api/path';
import { openUrl } from '@tauri-apps/plugin-opener';
import { invoke } from '@tauri-apps/api/core';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { marked } from 'marked';
import hljs from 'highlight.js';
import 'github-markdown-css/github-markdown.css';
import './App.css';
import { THEMES, type ThemeId } from './themes';
import { Toc, type TocItem } from './Toc';
import { FileBrowser } from './FileBrowser';
import { Search } from './Search';
import { EditorToolbar, type Transform } from './EditorToolbar';

const LS_THEME          = 'markdown-reader:theme';
const LS_FONT           = 'markdown-reader:font-size';
const LS_RECENT         = 'markdown-reader:recent';
const LS_SIDEBAR        = 'markdown-reader:sidebar';
const LS_SIDEBAR_VISIBLE = 'markdown-reader:sidebar-visible';
const LS_SIDEBAR_WIDTH   = 'markdown-reader:sidebar-width';

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
}

const WRAP_LANGS = new Set(['text', 'email', 'plain', 'txt', 'letter', 'plaintext']);

const COPY_ICON  = '<svg class="icon-copy" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z"/><path fill="currentColor" d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"/></svg>';
const CHECK_ICON = '<svg class="icon-check" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>';

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Fallback for webviews that refuse the async clipboard API.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

function buildRenderer(tocItems: TocItem[]) {
  const renderer = new marked.Renderer();
  renderer.code = ({ text, lang }) => {
    const isWrap = !!lang && WRAP_LANGS.has(lang);
    const hljsLang = lang && hljs.getLanguage(lang) ? lang : 'plaintext';
    const highlighted = hljs.highlight(text, { language: hljsLang }).value;
    const dataLang = isWrap ? ` data-lang="${lang}"` : '';
    // Icon-only button (no text node), so in-page search never matches it.
    return `<div class="code-block"><pre${dataLang}><code class="hljs language-${isWrap ? lang : hljsLang}">${highlighted}</code></pre>`
      + `<button type="button" class="code-copy" title="Copy" aria-label="Copy">${COPY_ICON}${CHECK_ICON}</button></div>`;
  };
  renderer.heading = ({ text, depth }) => {
    const id = slugify(text);
    const plain = text.replace(/<[^>]+>/g, '');
    tocItems.push({ id, text: plain, level: depth });
    return `<h${depth} id="${id}">${text}</h${depth}>`;
  };
  return renderer;
}

async function parseMarkdown(text: string): Promise<{ html: string; items: TocItem[] }> {
  const items: TocItem[] = [];
  marked.use({ renderer: buildRenderer(items) });
  const html = await marked.parse(text);
  return { html, items };
}

/** "Export to PDF" writes the PDF itself, through WebView2, so it is Windows only (#1). */
const CAN_EXPORT_PDF = navigator.userAgent.includes('Windows');

function parentDir(path: string) {
  const parts = path.split('/');
  parts.pop();
  return parts.join('/') || '/';
}

/** Title used when printing, which "Save as PDF" turns into the file name: "notes.md" -> "notes". */
function printTitle(filePath: string) {
  const name = filePath.split(/[\\/]/).pop() ?? '';
  return name.replace(/\.(md|markdown|mdown|mkd|txt)$/i, '') || 'Marka';
}

export default function App() {
  const [html, setHtml]               = useState('');
  const [rawContent, setRawContent]   = useState('');
  const [tocItems, setTocItems]       = useState<TocItem[]>([]);
  const [activeId, setActiveId]       = useState('');
  const [filePath, setFilePath]       = useState('');
  const [currentDir, setCurrentDir]   = useState('');
  const [isDirty, setIsDirty]         = useState(false);
  const [editMode, setEditMode]       = useState(false);
  const [recentFiles, setRecentFiles] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(LS_RECENT) ?? '[]'); }
    catch { return []; }
  });
  const [themeId, setThemeId]         = useState<ThemeId>(
    () => (localStorage.getItem(LS_THEME) as ThemeId) ?? 'github-light'
  );
  const [sidebarMode, setSidebarMode] = useState<'files' | 'toc'>(
    () => (localStorage.getItem(LS_SIDEBAR) as 'files' | 'toc') ?? 'files'
  );
  const [fontSize, setFontSize]       = useState(
    () => parseInt(localStorage.getItem(LS_FONT) ?? '16')
  );
  const [searchVisible, setSearchVisible] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(
    () => localStorage.getItem(LS_SIDEBAR_VISIBLE) !== 'false'
  );
  const [isDragging, setIsDragging]   = useState(false);
  const [showAbout, setShowAbout]     = useState(false);
  const [appVersion, setAppVersion]   = useState('');
  const [updateInfo, setUpdateInfo]   = useState<{ version: string; url: string } | null>(null);
  // Signed in-app update (tauri-plugin-updater), when one is published for this system
  const [signedUpdate, setSignedUpdate] = useState<Update | null>(null);
  const [installing, setInstalling]     = useState<{ received: number; total: number | null } | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);
  const [toast, setToast]             = useState({ text: '', visible: false });

  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const v = localStorage.getItem(LS_SIDEBAR_WIDTH);
    return v ? parseInt(v, 10) : 220;
  });

  const contentRef         = useRef<HTMLElement>(null);
  const observerRef        = useRef<IntersectionObserver | null>(null);
  const textareaRef        = useRef<HTMLTextAreaElement>(null);
  const scrollRatioRef     = useRef(0);
  const activePaneRef      = useRef<'editor' | 'preview'>('editor');
  const restoringRef       = useRef(false);
  const sidebarDragRef     = useRef<{ startX: number; startWidth: number } | null>(null);
  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];

  // Highlight.js CSS injection
  useEffect(() => {
    let el = document.getElementById('hl-theme') as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = 'hl-theme';
      document.head.appendChild(el);
    }
    el.textContent = theme.hlCss;
  }, [theme.hlCss]);

  // Apply data-theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeId);
    localStorage.setItem(LS_THEME, themeId);
  }, [themeId]);

  // Persist font size, sidebar mode, sidebar visibility
  useEffect(() => { localStorage.setItem(LS_FONT, String(fontSize)); }, [fontSize]);
  useEffect(() => { localStorage.setItem(LS_SIDEBAR, sidebarMode); }, [sidebarMode]);
  useEffect(() => { localStorage.setItem(LS_SIDEBAR_VISIBLE, String(sidebarVisible)); }, [sidebarVisible]);
  useEffect(() => { localStorage.setItem(LS_SIDEBAR_WIDTH, String(sidebarWidth)); }, [sidebarWidth]);

  // Scroll-spy
  useEffect(() => {
    observerRef.current?.disconnect();
    if (!html || tocItems.length === 0) return;
    const headings = contentRef.current?.querySelectorAll('h1,h2,h3,h4,h5,h6') ?? [];
    observerRef.current = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length > 0) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-10% 0px -80% 0px', threshold: 0 }
    );
    headings.forEach((h) => observerRef.current!.observe(h));
    return () => observerRef.current?.disconnect();
  }, [html, tocItems]);

  // Live preview: re-render when rawContent changes in edit mode (debounced)
  useEffect(() => {
    if (!editMode) return;
    const timer = setTimeout(async () => {
      const { html: rendered, items } = await parseMarkdown(rawContent);
      setHtml(rendered);
      setTocItems(items);
    }, 250);
    return () => clearTimeout(timer);
  }, [rawContent, editMode]);

  // Bidirectional scroll sync driven by which pane the mouse is over.
  // mouseenter on each pane sets activePaneRef; only the active pane
  // acts as the source so programmatic scrollTop writes on the destination
  // never feed back into a reverse sync.
  useEffect(() => {
    if (!editMode) return;
    const textarea = textareaRef.current;
    const scroller = contentRef.current;
    if (!textarea || !scroller) return;

    const setEditor  = () => { activePaneRef.current = 'editor'; };
    const setPreview = () => { activePaneRef.current = 'preview'; };

    const syncFromEditor = () => {
      if (restoringRef.current || activePaneRef.current !== 'editor') return;
      const maxSrc = textarea.scrollHeight - textarea.clientHeight;
      if (maxSrc <= 0) return;
      const ratio = textarea.scrollTop / maxSrc;
      scrollRatioRef.current = ratio;
      const maxDst = scroller.scrollHeight - scroller.clientHeight;
      if (maxDst <= 0) return;
      scroller.scrollTop = ratio * maxDst;
    };

    const syncFromPreview = () => {
      if (restoringRef.current || activePaneRef.current !== 'preview') return;
      const maxSrc = scroller.scrollHeight - scroller.clientHeight;
      if (maxSrc <= 0) return;
      const ratio = scroller.scrollTop / maxSrc;
      scrollRatioRef.current = ratio;
      const maxDst = textarea.scrollHeight - textarea.clientHeight;
      if (maxDst <= 0) return;
      textarea.scrollTop = ratio * maxDst;
    };

    textarea.addEventListener('mouseenter', setEditor);
    scroller.addEventListener('mouseenter', setPreview);
    textarea.addEventListener('scroll', syncFromEditor, { passive: true });
    scroller.addEventListener('scroll', syncFromPreview, { passive: true });
    return () => {
      textarea.removeEventListener('mouseenter', setEditor);
      scroller.removeEventListener('mouseenter', setPreview);
      textarea.removeEventListener('scroll', syncFromEditor);
      scroller.removeEventListener('scroll', syncFromPreview);
    };
  }, [editMode]);

  // After each HTML update restore the preview position. restoringRef blocks
  // syncFromPreview so the programmatic scrollTop write is not treated as a
  // user scroll and does not feed back into the textarea.
  useLayoutEffect(() => {
    if (!editMode || !contentRef.current) return;
    const scroller = contentRef.current;
    const maxDst = scroller.scrollHeight - scroller.clientHeight;
    if (maxDst <= 0) return;
    restoringRef.current = true;
    scroller.scrollTop = scrollRatioRef.current * maxDst;
    restoringRef.current = false;
  }, [html, editMode]);

  // Printed page header shows the file name (the rest of the margin boxes are in App.css)
  useEffect(() => {
    let el = document.getElementById('print-page-title') as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = 'print-page-title';
      document.head.appendChild(el);
    }
    const name = filePath.split(/[\\/]/).pop() ?? '';
    const css = name.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    el.textContent = `@media print { @page { @top-left { content: "${css}"; } } }`;
    // "Save as PDF" names the file after the page title (#1)
    document.title = printTitle(filePath);
  }, [filePath]);

  // Window title reflects dirty state
  useEffect(() => {
    const name = filePath.split(/[\\/]/).pop() ?? '';
    if (!name) return;
    const title = `${isDirty ? '• ' : ''}${name} — Marka`;
    invoke('set_window_title', { title }).catch(() => {});
  }, [isDirty, filePath]);

  const saveFile = useCallback(async () => {
    let path = filePath;
    if (!path) {
      const chosen = await save({
        filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }],
        defaultPath: 'untitled.md',
      });
      if (!chosen) return;
      path = chosen;
      setFilePath(path);
      setCurrentDir(parentDir(path));
      setRecentFiles((prev) => {
        const updated = [path, ...prev.filter((p) => p !== path)].slice(0, 10);
        localStorage.setItem(LS_RECENT, JSON.stringify(updated));
        return updated;
      });
    }
    await invoke('write_file', { path, content: rawContent });
    setIsDirty(false);
    showToast('✓ Saved');
  }, [filePath, rawContent]);

  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  function showToast(text: string) {
    setToast({ text, visible: true });
    clearTimeout(toastTimer.current);
    // Keep the text while the toast fades out
    toastTimer.current = setTimeout(() => setToast((t) => ({ ...t, visible: false })), 2000);
  }

  const newFile = useCallback(() => {
    setHtml('');
    setRawContent('');
    setTocItems([]);
    setActiveId('');
    setFilePath('');
    setIsDirty(false);
    setEditMode(true);
    setTimeout(() => textareaRef.current?.focus(), 50);
  }, []);

  const printDocument = useCallback(async () => {
    if (!html) return;
    try {
      await invoke('print_document', { html, title: printTitle(filePath) });
    } catch (err) {
      console.error('[print] failed:', err);
    }
  }, [html, filePath]);

  // Writes the PDF directly, without the print dialog or a printer driver, for Windows machines
  // where "Microsoft Print to PDF" fails (#1). Unlike that printer, it can suggest a file name.
  const exportPdf = useCallback(async () => {
    if (!html) return;
    const name = `${printTitle(filePath)}.pdf`;
    const dir = filePath.replace(/[\\/][^\\/]*$/, '');
    const path = await save({
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      defaultPath: dir && dir !== filePath ? await join(dir, name) : name,
    });
    if (!path) return;
    try {
      await invoke('export_pdf', { path });
      showToast('✓ PDF exported');
    } catch (err) {
      console.error('[export-pdf] failed:', err);
      await message(`The PDF could not be written.\n\n${err}`, { title: 'Export to PDF', kind: 'error' });
    }
  }, [html, filePath]);

  // Keyboard shortcuts
  useEffect(() => {
    // ⌘ on macOS, Ctrl on Windows and Linux (where metaKey is the Windows/Super key).
    const isMac = navigator.userAgent.includes('Mac');
    const handler = (e: KeyboardEvent) => {
      if (!(isMac ? e.metaKey : e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'n') { e.preventDefault(); newFile(); }
      if (key === 'f') { e.preventDefault(); setSearchVisible(true); }
      if (key === 'p') { e.preventDefault(); printDocument(); }
      if (key === 's') { e.preventDefault(); if (editMode) saveFile(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [editMode, newFile, saveFile, printDocument]);

  const loadFile = useCallback(async (path: string) => {
    try {
      const text = await invoke<string>('read_file', { path });
      const { html: rendered, items } = await parseMarkdown(text);
      setHtml(rendered);
      setRawContent(text);
      setTocItems(items);
      setActiveId(items[0]?.id ?? '');
      setFilePath(path);
      setCurrentDir(parentDir(path));
      setIsDirty(false);
      setEditMode(false);
      setRecentFiles((prev) => {
        const updated = [path, ...prev.filter((p) => p !== path)].slice(0, 10);
        localStorage.setItem(LS_RECENT, JSON.stringify(updated));
        return updated;
      });
    } catch (err) {
      console.error('Failed to read file:', err);
    }
  }, []);

  useEffect(() => { getVersion().then(setAppVersion); }, []);

  useEffect(() => {
    if (!appVersion) return;
    Promise.all([
      fetch('https://api.github.com/repos/webcmslu/marka/releases/latest').then(r => r.json()),
      invoke<string | null>('release_asset_suffix'),
    ])
      .then(([data, suffix]) => {
        const latest = String(data.tag_name ?? '').replace(/^v/, '');
        if (!latest) return;
        const parse = (v: string) => v.split('.').map(Number);
        const [la, lb, lc] = parse(latest);
        const [ca, cb, cc] = parse(appVersion);
        const newer = la > ca || (la === ca && lb > cb) || (la === ca && lb === cb && lc > cc);
        if (!newer) return;
        // Direct link to the installer for this OS/arch; otherwise the website's download section
        const asset = suffix
          ? (data.assets ?? []).find((a: { name: string }) => a.name.endsWith(suffix))
          : undefined;
        setUpdateInfo({ version: latest, url: asset?.browser_download_url ?? 'https://marka.webcms.lu/#download' });
        // Installed some other way (no known asset, e.g. a distro package): leave it to that
        // package manager. Otherwise look for a signed update the app can install in place.
        if (!suffix) return;
        return check().then(update => {
          if (update) setSignedUpdate(update);
        });
      })
      .catch(() => {}); // silent fail — no network, no signed update: the download link remains
  }, [appVersion]);

  const installUpdate = useCallback(async () => {
    if (!signedUpdate || installing) return;
    setInstallError(null);
    setInstalling({ received: 0, total: null });
    try {
      await signedUpdate.downloadAndInstall(event => {
        if (event.event === 'Started') {
          setInstalling({ received: 0, total: event.data.contentLength ?? null });
        } else if (event.event === 'Progress') {
          const chunk = event.data.chunkLength;
          setInstalling(p => p && { ...p, received: p.received + chunk });
        }
      });
      // Windows closes the app itself to run the installer
      await relaunch();
    } catch (err) {
      setInstallError(String(err));
      setSignedUpdate(null); // fall back to the download link
    } finally {
      setInstalling(null);
    }
  }, [signedUpdate, installing]);

  // On startup: open file from Finder if any, otherwise restore last recent file
  useEffect(() => {
    invoke<string | null>('get_open_file').then(pending => {
      if (pending) {
        loadFile(pending);
      } else {
        const [last] = JSON.parse(localStorage.getItem(LS_RECENT) ?? '[]') as string[];
        if (last) loadFile(last);
      }
    });
  }, [loadFile]);

  // Handle files opened via Finder while the app is already running
  useEffect(() => {
    const unlisten = listen<string>('open-file', (event) => {
      loadFile(event.payload);
    });
    return () => { unlisten.then(fn => fn()); };
  }, [loadFile]);

  const openFile = async () => {
    const selected = await open({
      multiple: false,
      filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }],
    });
    if (selected && typeof selected === 'string') await loadFile(selected);
  };

  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const onDragLeave = () => setIsDragging(false);
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    const path = (file as File & { path?: string }).path;
    if (path && (path.endsWith('.md') || path.endsWith('.markdown'))) await loadFile(path);
  };

  // Sidebar resize drag
  const onSidebarResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    sidebarDragRef.current = { startX: e.clientX, startWidth: sidebarWidth };
    const onMove = (ev: MouseEvent) => {
      if (!sidebarDragRef.current) return;
      const w = Math.min(480, Math.max(160, sidebarDragRef.current.startWidth + ev.clientX - sidebarDragRef.current.startX));
      setSidebarWidth(w);
    };
    const onUp = () => {
      sidebarDragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [sidebarWidth]);

  const applyFormat = useCallback((transform: Transform) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const { content, selStart, selEnd } = transform(ta, rawContent);
    setRawContent(content);
    setIsDirty(true);
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = selStart;
      ta.selectionEnd   = selEnd;
    });
  }, [rawContent]);

  // Tab key → insert 2 spaces in textarea
  const onTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = rawContent.substring(0, start) + '  ' + rawContent.substring(end);
    setRawContent(next);
    setIsDirty(true);
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + 2;
    });
  };

  const fileName = filePath.split('/').pop() ?? '';
  const hasToc   = tocItems.length > 0;

  const handlePreviewClick = (e: React.MouseEvent) => {
    const copyBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('.code-copy');
    if (copyBtn) {
      const code = copyBtn.parentElement?.querySelector('code');
      if (code) {
        copyText(code.textContent ?? '').then(() => {
          copyBtn.classList.add('copied');
          copyBtn.title = 'Copied';
          setTimeout(() => { copyBtn.classList.remove('copied'); copyBtn.title = 'Copy'; }, 1500);
        });
      }
      return;
    }
    const link = (e.target as HTMLElement).closest('a');
    if (!link) return;
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#')) return;
    e.preventDefault();

    const hasProtocol = /^https?:\/\/|^mailto:|^\/\//.test(href);

    // Note: bare domain detection (e.g. "webcms.lu", "www.example.com") is intentionally
    // excluded to follow strict Markdown/CommonMark spec — links without a protocol are
    // treated as relative file paths. Use full URLs (https://...) for external links.

    if (hasProtocol) {
      openUrl(href);
    } else {
      const resolved = new URL(href, `file://${currentDir}/`);
      loadFile(resolved.pathname);
    }
  };

  // Used in read-only mode (no scroll sync needed).
  const preview = (
    <article
      className="markdown-body"
      data-theme={theme.dark ? 'dark' : 'light'}
      style={{ fontSize: `${fontSize}px` }}
      dangerouslySetInnerHTML={{ __html: html }}
      onClick={handlePreviewClick}
    />
  );

  return (
    <>
    <div
      className={`app${isDragging ? ' dragging' : ''}`}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* ── Toolbar ─────────────────────────────────────────────────── */}
      <header className="toolbar">
        <button
          className={`btn btn-icon sidebar-toggle${sidebarVisible ? ' active' : ''}`}
          onClick={() => setSidebarVisible(v => !v)}
          title="Toggle sidebar"
        >
          <Menu size={16} />
        </button>
        <button className="btn" onClick={newFile} title="New file (⌘N)">New</button>
        <button className="btn" onClick={openFile}>Open</button>
        <span className="file-name">
          {isDirty && <span className="dirty-dot" title="Unsaved changes">●</span>}
          {fileName || (editMode ? 'Untitled' : '')}
        </span>

        <div className="toolbar-right">
          {editMode ? (
            <>
              <button className="btn btn-save" onClick={saveFile} title="Save (⌘S)">
                Save
              </button>
              {html && (
                <button className="btn" onClick={() => setEditMode(false)} title="Back to preview">
                  Preview
                </button>
              )}
            </>
          ) : (
            html && (
              <button className="btn" onClick={() => { setEditMode(true); setTimeout(() => textareaRef.current?.focus(), 50); }}>
                Edit
              </button>
            )
          )}
          <button className="btn btn-icon" onClick={() => setSearchVisible((v) => !v)} title="Search (⌘F)"><SearchIcon size={15} /></button>
          <div className="font-controls">
            <button className="btn btn-icon" onClick={() => setFontSize((s) => Math.max(12, s - 1))} title="Smaller"><AArrowDown size={15} /></button>
            <button className="btn btn-icon" onClick={() => setFontSize((s) => Math.min(24, s + 1))} title="Larger"><AArrowUp size={15} /></button>
          </div>
          <button className="btn btn-icon" onClick={printDocument} title="Print (⌘P)"><Printer size={15} /></button>
          {CAN_EXPORT_PDF && (
            <button className="btn btn-icon" onClick={exportPdf} title="Export to PDF"><FileDown size={15} /></button>
          )}
          <button className="btn btn-icon about-btn" onClick={() => setShowAbout(true)} title="About Marka">
            <Info size={15} />{updateInfo && <span className="update-dot" />}
          </button>
          <select className="theme-select" value={themeId} onChange={(e) => setThemeId(e.target.value as ThemeId)}>
            {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
      </header>

      {/* ── Search bar ──────────────────────────────────────────────── */}
      {searchVisible && (
        <Search contentEl={contentRef.current} onClose={() => setSearchVisible(false)} />
      )}

      {/* ── Body ────────────────────────────────────────────────────── */}
      {!html && !editMode ? (
        <div className="empty-state">
          <div className="empty-icon">📄</div>
          <p>Open a markdown file or drag it here</p>
          <button className="btn btn-primary" onClick={openFile}>Choose File</button>
        </div>
      ) : (
        <div className="layout">
          {/* Sidebar */}
          {sidebarVisible && (
            <aside className="sidebar" style={{ width: sidebarWidth, minWidth: sidebarWidth }}>
              <div className="sidebar-resizer" onMouseDown={onSidebarResizeStart} />
              <div className="sidebar-tabs">
                <button className={`sidebar-tab${sidebarMode === 'files' ? ' active' : ''}`} onClick={() => setSidebarMode('files')}>
                  Files
                </button>
                <button
                  className={`sidebar-tab${sidebarMode === 'toc' ? ' active' : ''}${!hasToc ? ' disabled' : ''}`}
                  onClick={() => hasToc && setSidebarMode('toc')}
                  disabled={!hasToc}
                  title={!hasToc ? 'No headings in this document' : undefined}
                >
                  Contents
                </button>
              </div>
              {sidebarMode === 'files' ? (
                <FileBrowser
                  currentFile={filePath}
                  currentDir={currentDir}
                  recentFiles={recentFiles}
                  onFileSelect={loadFile}
                  onDirChange={setCurrentDir}
                />
              ) : (
                <Toc items={tocItems} activeId={activeId} />
              )}
            </aside>
          )}

          {/* Content: preview or split editor */}
          {editMode ? (
            <div className="editor-split">
              <div className="editor-pane">
                <EditorToolbar onAction={applyFormat} />
                <textarea
                  ref={textareaRef}
                  className="editor-textarea"
                  value={rawContent}
                  spellCheck={false}
                  onChange={(e) => { setRawContent(e.target.value); setIsDirty(true); }}
                  onKeyDown={onTextareaKeyDown}
                />
              </div>
              <div className="editor-divider" />
              <main
                className="editor-preview content-wrapper"
                ref={contentRef}
              >
                {preview}
              </main>
            </div>
          ) : (
            <main className="content-wrapper" ref={contentRef}>
              {preview}
            </main>
          )}
        </div>
      )}

      {isDragging && <div className="drop-overlay">Drop your markdown file here</div>}
      <div className={`toast${toast.visible ? ' toast-visible' : ''}`}>{toast.text}</div>

      {showAbout && (
        <div className="modal-backdrop" onClick={() => setShowAbout(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-logo">M</span>
              <span className="modal-app-name">Marka</span>
              {appVersion && <span className="modal-version">v{appVersion}</span>}
            </div>
            {updateInfo && (
              <div className="modal-update">
                <span className="modal-update-text">
                  {installing
                    ? installing.total
                      ? `Downloading… ${Math.round((installing.received / installing.total) * 100)}%`
                      : 'Downloading…'
                    : `v${updateInfo.version} is available`}
                </span>
                {signedUpdate ? (
                  <button
                    className="modal-update-link modal-update-button"
                    onClick={installUpdate}
                    disabled={!!installing}
                  >
                    {installing ? 'Installing…' : 'Install & restart'}
                  </button>
                ) : (
                  <a
                    className="modal-update-link"
                    href={updateInfo.url}
                    onClick={(e) => { e.preventDefault(); openUrl(updateInfo.url); }}
                  >
                    Download ↗
                  </a>
                )}
              </div>
            )}
            {updateInfo && installError && (
              <div className="modal-update-error">Update failed: {installError}</div>
            )}
            <div className="modal-body">
              <p className="modal-dev-label">Developed by</p>
              <p className="modal-dev-name">WebCMS Sàrl</p>
              <a
                className="modal-dev-link"
                href="https://webcms.lu"
                onClick={(e) => { e.preventDefault(); openUrl('https://webcms.lu'); }}
              >
                webcms.lu
              </a>
            </div>
            <div className="modal-footer">
              <span>© 2026 WebCMS Sàrl · GPL v3</span>
            </div>
            <button className="modal-close" onClick={() => setShowAbout(false)} title="Close">✕</button>
          </div>
        </div>
      )}
    </div>

    {/* Print-only copy of the document, always light (see `@media print` in App.css) */}
    <article
      className="markdown-body print-root"
      data-dark={theme.dark || undefined}
      dangerouslySetInnerHTML={{ __html: html }}
    />
    </>
  );
}
