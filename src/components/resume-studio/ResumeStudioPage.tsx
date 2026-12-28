import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import {
  ArrowLeft,
  Sun,
  Moon,
  Save,
  Download,
  MoreHorizontal,
  ZoomIn,
  ZoomOut,
  Search,
  User,
  AlignLeft,
  Briefcase,
  GraduationCap,
  FolderKanban,
  Wrench,
  Award,
  Trophy,
  Languages,
  Sparkles,
  History,
  Undo2,
  Redo2,
  FileJson,
  FileText,
  Printer,
  Copy,
  FileSearch,
  Layers,
} from 'lucide-react';
import { usePrepViax } from '../../store/PrepViaxContext';
import type { ResumeAppearance, ResumeDocument, ResumeSectionKey } from '../../domain/types';
import {
  DEFAULT_APPEARANCE,
  createSampleLayoutDraft,
  normalizeResumeOrder,
  resumeToPlainText,
} from './studioConfig';
import { ResumePaperPreview } from './ResumePaperPreview';
import { SectionEditorList } from './SectionEditorList';
import { AppearanceInspector, type InspectorTab } from './AppearanceInspector';

const RAIL_ITEMS: Array<{ key: ResumeSectionKey | 'profile'; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'profile', label: 'Profile', icon: User },
  { key: 'summary', label: 'Summary', icon: AlignLeft },
  { key: 'experience', label: 'Experience', icon: Briefcase },
  { key: 'education', label: 'Education', icon: GraduationCap },
  { key: 'projects', label: 'Projects', icon: FolderKanban },
  { key: 'skills', label: 'Skills', icon: Wrench },
  { key: 'certifications', label: 'Certifications', icon: Award },
  { key: 'achievements', label: 'Achievements', icon: Trophy },
  { key: 'languages', label: 'Languages', icon: Languages },
];

export function ResumeStudioPage() {
  const { state, theme, setTheme, saveResumeVersion } = usePrepViax();
  const initialDoc = state.resumes[0];

  const [draft, setDraft] = useState<ResumeDocument>({
    ...initialDoc,
    sectionOrder: normalizeResumeOrder(initialDoc.sectionOrder),
    appearance: initialDoc.appearance || DEFAULT_APPEARANCE,
  });
  const [undoStack, setUndoStack] = useState<ResumeDocument[]>([]);
  const [redoStack, setRedoStack] = useState<ResumeDocument[]>([]);

  const [activeSection, setActiveSection] = useState<ResumeSectionKey | 'profile' | null>('profile');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('design');
  const [mobileView, setMobileView] = useState<'editor' | 'preview' | 'design'>('preview');

  const [zoom, setZoom] = useState(() => {
    if (typeof window === 'undefined') return 0.82;
    if (window.innerWidth < 520) return 0.44;
    if (window.innerWidth < 1280) return 0.68;
    return 0.82;
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const editorScrollRef = useRef<HTMLDivElement>(null);

  const appearance: ResumeAppearance = draft.appearance || DEFAULT_APPEARANCE;

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(''), 2800);
  };

  const commitDraft = (next: ResumeDocument) => {
    setUndoStack((prev) => [draft, ...prev].slice(0, 25));
    setRedoStack([]);
    setDraft(next);
  };

  const handleAppearanceChange = (nextApp: ResumeAppearance) => {
    commitDraft({ ...draft, appearance: nextApp });
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    setRedoStack((r) => [draft, ...r].slice(0, 25));
    setDraft(undoStack[0]);
    setUndoStack((u) => u.slice(1));
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    setUndoStack((u) => [draft, ...u].slice(0, 25));
    setDraft(redoStack[0]);
    setRedoStack((r) => r.slice(1));
  };

  const handleSave = async () => {
    await saveResumeVersion(draft);
    flashStatus('Saved snapshot to workspace & Career Passport.');
  };

  const jumpToSection = (key: ResumeSectionKey | 'profile') => {
    setActiveSection(key);
    setMobileView('editor');
    window.setTimeout(() => {
      const el = document.getElementById(`studio-sec-${key}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const matchCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return 0;
    const text = resumeToPlainText(draft).toLowerCase();
    return text.split(q).length - 1;
  }, [draft, searchQuery]);

  const cycleDensity = () => {
    const order: ResumeAppearance['density'][] = ['compact', 'standard', 'spacious'];
    const next = order[(order.indexOf(appearance.density) + 1) % order.length];
    handleAppearanceChange({ ...appearance, density: next });
    flashStatus(`Spacing set to ${next}.`);
  };

  const exportPdf = () => {
    setDownloadOpen(false);
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 44;
    let y = 48;

    const hexToRgb = (hex: string): [number, number, number] => {
      const clean = hex.replace('#', '');
      const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
      return Number.isNaN(n) ? [17, 24, 39] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };

    const [hr, hg, hb] = hexToRgb(appearance.headingColor);
    const [br, bg, bb] = hexToRgb(appearance.bodyColor);

    const ensureSpace = (needed = 40) => {
      if (y + needed > 800) {
        doc.addPage();
        y = 48;
      }
    };

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(hr, hg, hb);
    doc.text(draft.fullName || 'Your Name', margin, y);
    y += 18;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(br, bg, bb);
    doc.text(draft.targetRole || '', margin, y);
    y += 14;

    const contact = [draft.email, draft.phone, draft.location].filter(Boolean).join('  |  ');
    doc.setFontSize(9);
    doc.text(contact, margin, y);
    y += 16;

    const drawHeading = (title: string) => {
      ensureSpace(32);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(hr, hg, hb);
      doc.text(title.toUpperCase(), margin, y);
      y += 4;
      doc.setDrawColor(hr, hg, hb);
      doc.setLineWidth(0.5);
      doc.line(margin, y, pageW - margin, y);
      y += 13;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(br, bg, bb);
    };

    const drawLines = (text: string, indent = 0) => {
      const wrapped = doc.splitTextToSize(text, pageW - margin * 2 - indent) as string[];
      for (const line of wrapped) {
        ensureSpace(14);
        doc.text(line, margin + indent, y);
        y += 12.5;
      }
    };

    const hidden = new Set(draft.hiddenSections || []);
    for (const key of normalizeResumeOrder(draft.sectionOrder)) {
      if (hidden.has(key)) continue;
      if (key === 'summary' && (draft.summary || draft.objective)) {
        drawHeading('Summary');
        drawLines(draft.summary || draft.objective);
        y += 8;
      } else if ((key === 'experience' || key === 'internships') && draft[key].length) {
        drawHeading(key === 'experience' ? 'Experience' : 'Internships');
        for (const item of draft[key]) {
          ensureSpace(28);
          doc.setFont('helvetica', 'bold');
          doc.text(`${item.company} — ${item.role}`, margin, y);
          doc.setFont('helvetica', 'normal');
          doc.text(item.duration || '', pageW - margin, y, { align: 'right' });
          y += 12;
          for (const b of item.bullets.filter((x) => x.trim())) {
            drawLines(`• ${b}`, 8);
          }
          y += 5;
        }
      } else if (key === 'education' && draft.education.length) {
        drawHeading('Education');
        for (const edu of draft.education) {
          ensureSpace(24);
          doc.setFont('helvetica', 'bold');
          doc.text(edu.institution, margin, y);
          doc.setFont('helvetica', 'normal');
          doc.text(edu.year || '', pageW - margin, y, { align: 'right' });
          y += 12;
          drawLines(`${edu.degree}${edu.score ? ` · ${edu.score}` : ''}`);
          y += 4;
        }
      } else if (key === 'projects' && draft.projects.length) {
        drawHeading('Projects');
        for (const p of draft.projects) {
          ensureSpace(24);
          doc.setFont('helvetica', 'bold');
          doc.text(`${p.title}${p.techStack ? ` (${p.techStack})` : ''}`, margin, y);
          y += 12;
          doc.setFont('helvetica', 'normal');
          for (const b of p.bullets.filter((x) => x.trim())) {
            drawLines(`• ${b}`, 8);
          }
          y += 5;
        }
      } else if (key === 'skills' && (draft.technicalSkills.length || draft.softSkills.length)) {
        drawHeading('Skills');
        if (draft.technicalSkills.length) drawLines(`Technical: ${draft.technicalSkills.join(', ')}`);
        if (draft.softSkills.length) drawLines(`Core: ${draft.softSkills.join(', ')}`);
        y += 6;
      } else if (key === 'certifications' && draft.certifications.length) {
        drawHeading('Certifications');
        for (const c of draft.certifications.filter((x) => x.trim())) drawLines(`• ${c}`, 6);
        y += 6;
      } else if (key === 'achievements' && draft.achievements.length) {
        drawHeading('Achievements');
        for (const a of draft.achievements.filter((x) => x.trim())) drawLines(`• ${a}`, 6);
        y += 6;
      } else if (key === 'languages' && draft.languages.length) {
        drawHeading('Languages');
        drawLines(draft.languages.join(' · '));
        y += 6;
      }
    }

    doc.save(`${(draft.label || 'prepviax-resume').replace(/\s+/g, '-').toLowerCase()}.pdf`);
    flashStatus('Downloaded PDF.');
  };

  const exportDocx = async () => {
    setDownloadOpen(false);
    const children: Paragraph[] = [
      new Paragraph({ text: draft.fullName || 'Your Name', heading: HeadingLevel.HEADING_1 }),
      new Paragraph({
        children: [
          new TextRun({
            text: [draft.targetRole, draft.email, draft.phone, draft.location].filter(Boolean).join(' | '),
          }),
        ],
      }),
    ];

    const hidden = new Set(draft.hiddenSections || []);
    for (const key of normalizeResumeOrder(draft.sectionOrder)) {
      if (hidden.has(key)) continue;
      if (key === 'summary' && (draft.summary || draft.objective)) {
        children.push(new Paragraph({ text: 'Summary', heading: HeadingLevel.HEADING_2 }));
        children.push(new Paragraph({ text: draft.summary || draft.objective }));
      } else if ((key === 'experience' || key === 'internships') && draft[key].length) {
        children.push(new Paragraph({ text: key === 'experience' ? 'Experience' : 'Internships', heading: HeadingLevel.HEADING_2 }));
        for (const item of draft[key]) {
          children.push(new Paragraph({ text: `${item.company} — ${item.role} (${item.duration})` }));
          for (const b of item.bullets.filter((x) => x.trim())) {
            children.push(new Paragraph({ text: `• ${b}` }));
          }
        }
      } else if (key === 'education' && draft.education.length) {
        children.push(new Paragraph({ text: 'Education', heading: HeadingLevel.HEADING_2 }));
        for (const edu of draft.education) {
          children.push(new Paragraph({ text: `${edu.institution} — ${edu.degree} (${edu.year}) ${edu.score || ''}` }));
        }
      } else if (key === 'projects' && draft.projects.length) {
        children.push(new Paragraph({ text: 'Projects', heading: HeadingLevel.HEADING_2 }));
        for (const p of draft.projects) {
          children.push(new Paragraph({ text: `${p.title}${p.techStack ? ` (${p.techStack})` : ''}` }));
          for (const b of p.bullets.filter((x) => x.trim())) {
            children.push(new Paragraph({ text: `• ${b}` }));
          }
        }
      } else if (key === 'skills' && (draft.technicalSkills.length || draft.softSkills.length)) {
        children.push(new Paragraph({ text: 'Skills', heading: HeadingLevel.HEADING_2 }));
        children.push(new Paragraph({ text: [...draft.technicalSkills, ...draft.softSkills].join(', ') }));
      } else if (key === 'certifications' && draft.certifications.length) {
        children.push(new Paragraph({ text: 'Certifications', heading: HeadingLevel.HEADING_2 }));
        for (const c of draft.certifications.filter((x) => x.trim())) children.push(new Paragraph({ text: `• ${c}` }));
      } else if (key === 'achievements' && draft.achievements.length) {
        children.push(new Paragraph({ text: 'Achievements', heading: HeadingLevel.HEADING_2 }));
        for (const a of draft.achievements.filter((x) => x.trim())) children.push(new Paragraph({ text: `• ${a}` }));
      } else if (key === 'languages' && draft.languages.length) {
        children.push(new Paragraph({ text: 'Languages', heading: HeadingLevel.HEADING_2 }));
        children.push(new Paragraph({ text: draft.languages.join(', ') }));
      }
    }

    const docx = new Document({ sections: [{ children }] });
    const blob = await Packer.toBlob(docx);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(draft.label || 'prepviax-resume').replace(/\s+/g, '-').toLowerCase()}.docx`;
    a.click();
    URL.revokeObjectURL(url);
    flashStatus('Downloaded DOCX.');
  };

  const exportJson = () => {
    setDownloadOpen(false);
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(draft.label || 'prepviax-resume').replace(/\s+/g, '-').toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashStatus('Exported JSON backup.');
  };

  const copyPlainText = async () => {
    setMoreOpen(false);
    try {
      await navigator.clipboard.writeText(resumeToPlainText(draft));
      flashStatus('Copied plain-text ATS version.');
    } catch {
      flashStatus('Clipboard permission denied.');
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-[#09090B] dark:text-zinc-100 print:h-auto print:overflow-visible print:bg-white">
      {/* Studio Top Bar */}
      <header className="no-print relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:gap-4 sm:px-4 dark:border-zinc-800 dark:bg-[#0C0C0E]">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link
            to="/dashboard"
            title="Back to PrepViax Workspace"
            aria-label="Back to PrepViax Workspace"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <span className="font-display truncate text-sm font-bold tracking-tight whitespace-nowrap text-slate-900 sm:text-base dark:text-white">
            PrepViax <span className="hidden sm:inline">Studio</span>
          </span>
          <button
            type="button"
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={cycleDensity}
            title={`Spacing density: ${appearance.density} (click to cycle)`}
            className="hidden rounded-lg px-2 py-1 font-serif text-sm font-semibold text-slate-600 hover:bg-slate-100 sm:inline-flex dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
          >
            Aa
          </button>
          {statusMessage && (
            <span className="hidden truncate text-xs font-medium text-emerald-700 md:inline dark:text-emerald-400">
              {statusMessage}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!undoStack.length}
            aria-label="Undo"
            title="Undo"
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 sm:inline-flex dark:text-zinc-400 dark:hover:bg-zinc-900"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!redoStack.length}
            aria-label="Redo"
            title="Redo"
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 sm:inline-flex dark:text-zinc-400 dark:hover:bg-zinc-900"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            aria-label="Update saved version"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 sm:h-9 sm:px-3.5 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Update</span>
          </button>

          {/* Download Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setDownloadOpen((v) => !v);
                setMoreOpen(false);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 sm:h-9 sm:px-4 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
            {downloadOpen && (
              <div className="absolute right-0 mt-1.5 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-[#161618]">
                <button type="button" onClick={exportPdf} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-zinc-800">
                  <FileText className="h-3.5 w-3.5" /> Download PDF (A4)
                </button>
                <button type="button" onClick={() => void exportDocx()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-zinc-800">
                  <FileText className="h-3.5 w-3.5" /> Download DOCX
                </button>
                <button type="button" onClick={exportJson} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-zinc-800">
                  <FileJson className="h-3.5 w-3.5" /> Export JSON Backup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDownloadOpen(false);
                    window.print();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  <Printer className="h-3.5 w-3.5" /> Print A4 Sheet
                </button>
              </div>
            )}
          </div>

          {/* Overflow Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMoreOpen((v) => !v);
                setDownloadOpen(false);
              }}
              aria-label="More options"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {moreOpen && (
              <div className="absolute right-0 mt-1.5 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-[#161618]">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    commitDraft(createSampleLayoutDraft(draft));
                    flashStatus('Inserted blank resume section slots for your details.');
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  <Layers className="h-3.5 w-3.5" /> Insert Blank Sections
                </button>
                <button type="button" onClick={() => void copyPlainText()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-zinc-800">
                  <Copy className="h-3.5 w-3.5" /> Copy Plain Text
                </button>
                <Link
                  to="/ats-checker"
                  onClick={() => setMoreOpen(false)}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  <FileSearch className="h-3.5 w-3.5" /> Open Full ATS Checker
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Segmented View Switcher */}
      <div className="no-print flex shrink-0 border-b border-slate-200 bg-white p-2 lg:hidden dark:border-zinc-800 dark:bg-[#0C0C0E]">
        <div className="grid w-full grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-zinc-900">
          {([
            { id: 'editor', label: 'Editor' },
            { id: 'preview', label: 'Preview' },
            { id: 'design', label: 'Design' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileView(tab.id)}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                mobileView === tab.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3-Pane Studio Workspace */}
      <div
        className="flex min-h-0 flex-1 overflow-hidden print:block print:overflow-visible"
        onClick={() => {
          if (downloadOpen) setDownloadOpen(false);
          if (moreOpen) setMoreOpen(false);
        }}
      >
        {/* Slim Vertical Icon Rail (Desktop) */}
        <aside className="no-print hidden w-12 shrink-0 flex-col items-center justify-between border-r border-slate-200 bg-white py-3 lg:flex dark:border-zinc-800/80 dark:bg-[#0C0C0E]">
          <div className="flex flex-col items-center gap-1.5">
            {RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  onClick={() => jumpToSection(item.key)}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 dark:bg-zinc-800 dark:text-white'
                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-500 dark:hover:bg-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              title="Zero-Fabrication AI Coach"
              aria-label="Open AI Coach"
              onClick={() => setInspectorTab('ai')}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                inspectorTab === 'ai'
                  ? 'bg-blue-50 text-blue-700 dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-500 dark:hover:bg-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Sparkles className="h-4 w-4" />
            </button>
            <button
              type="button"
              title="Saved Versions"
              aria-label="Open Saved Versions"
              onClick={() => setInspectorTab('versions')}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                inspectorTab === 'versions'
                  ? 'bg-blue-50 text-blue-700 dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:text-zinc-500 dark:hover:bg-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <History className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* Left Pane — Draggable Section Editor Stack */}
        <section
          ref={editorScrollRef}
          aria-label="Resume sections editor"
          className={`no-print w-full shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50 p-3.5 lg:block lg:w-[320px] xl:w-[340px] dark:border-zinc-800/80 dark:bg-[#0D0D0F] ${
            mobileView === 'editor' ? 'block' : 'hidden'
          }`}
        >
          <SectionEditorList
            draft={draft}
            activeSection={activeSection}
            onSelectSection={setActiveSection}
            onChange={commitDraft}
            onOpenAiForSection={() => {
              setInspectorTab('ai');
              setMobileView('design');
            }}
          />
          <p className="mt-4 px-1 text-[10px] leading-relaxed text-slate-400 dark:text-zinc-600">
            Verify every claim before exporting. PrepViax never auto-adds unverified skills or metrics.
          </p>
        </section>

        {/* Center Pane — Interactive A4 Live Preview Canvas */}
        <section
          aria-label="Live resume preview"
          className={`relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-200/70 lg:flex dark:bg-[#09090B] print:block print:overflow-visible print:bg-white ${
            mobileView === 'preview' ? 'flex' : 'hidden'
          }`}
        >
          {/* Floating Preview Toolbar matching Reference */}
          <div className="no-print z-10 flex shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 py-2 backdrop-blur dark:border-zinc-800/80 dark:bg-[#141417]/95">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.42, Number((z - 0.1).toFixed(2))))}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(0.82)}
                title="Reset zoom"
                className="min-w-[42px] text-center font-mono text-[11px] tabular-nums text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search..."
                  aria-label="Search resume text"
                  className="h-7 w-36 rounded-md border border-slate-300 bg-slate-50 pl-8 pr-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none sm:w-48 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>
              {searchQuery.trim() && (
                <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-zinc-400">
                  {matchCount}
                </span>
              )}
              <button
                type="button"
                onClick={cycleDensity}
                title={`Typography density: ${appearance.density}`}
                className="inline-flex h-7 items-center justify-center rounded-md border border-slate-200 px-2 font-serif text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Aa
              </button>
            </div>
          </div>

          {/* Scrollable Scaled A4 Stage */}
          <div className="flex-1 overflow-auto p-3 sm:p-6 print:overflow-visible print:p-0">
            <div
              className="relative mx-auto print:static print:w-full"
              style={{
                width: `${Math.round(794 * zoom)}px`,
                height: `${Math.round(1123 * zoom)}px`,
              }}
            >
              <div
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  width: '794px',
                }}
                className="transition-transform duration-150 print:w-full print:!transform-none"
              >
                <ResumePaperPreview
                  draft={draft}
                  appearance={appearance}
                  searchQuery={searchQuery}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Right Pane — Themes & Appearance Inspector */}
        <aside
          aria-label="Themes and appearance inspector"
          className={`no-print w-full shrink-0 overflow-hidden border-l border-slate-200 bg-white lg:block lg:w-[290px] xl:w-[305px] dark:border-zinc-800/80 dark:bg-[#0D0D0F] ${
            mobileView === 'design' ? 'block' : 'hidden'
          }`}
        >
          <AppearanceInspector
            draft={draft}
            appearance={appearance}
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            onAppearanceChange={handleAppearanceChange}
            onApplySummary={(summary) => {
              commitDraft({ ...draft, summary });
              flashStatus('Applied rewritten summary.');
            }}
            onLoadVersion={(ver) => {
              commitDraft({
                ...ver,
                sectionOrder: normalizeResumeOrder(ver.sectionOrder),
                appearance: ver.appearance || DEFAULT_APPEARANCE,
              });
              flashStatus(`Loaded "${ver.label}".`);
            }}
            onSaveVersion={handleSave}
          />
        </aside>
      </div>
    </div>
  );
}
