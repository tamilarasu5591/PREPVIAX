import React, { useState } from 'react';
import {
  GripVertical,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  Plus,
  ArrowUp,
  ArrowDown,
  Sparkles,
} from 'lucide-react';
import type { ResumeDocument, ResumeExperience, ResumeSectionKey } from '../../domain/types';
import { SECTION_META_MAP, normalizeResumeOrder } from './studioConfig';
import { createUniqueId } from '../../domain/safeUrl';

interface SectionEditorListProps {
  draft: ResumeDocument;
  activeSection: ResumeSectionKey | 'profile' | null;
  onSelectSection: (section: ResumeSectionKey | 'profile' | null) => void;
  onChange: (next: ResumeDocument) => void;
  onOpenAiForSection: () => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500';
const labelCls = 'block text-[11px] font-medium text-slate-600 dark:text-zinc-400';

export function SectionEditorList({
  draft,
  activeSection,
  onSelectSection,
  onChange,
  onOpenAiForSection,
}: SectionEditorListProps) {
  const [draggingKey, setDraggingKey] = useState<ResumeSectionKey | null>(null);
  const [dragOverKey, setDragOverKey] = useState<ResumeSectionKey | null>(null);

  const orderedKeys = normalizeResumeOrder(draft.sectionOrder);
  const hiddenSet = new Set(draft.hiddenSections || []);

  const toggleVisibility = (key: ResumeSectionKey) => {
    const nextHidden = new Set(draft.hiddenSections || []);
    if (nextHidden.has(key)) nextHidden.delete(key);
    else nextHidden.add(key);
    onChange({ ...draft, hiddenSections: Array.from(nextHidden) });
  };

  const moveSection = (key: ResumeSectionKey, dir: -1 | 1) => {
    const idx = orderedKeys.indexOf(key);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= orderedKeys.length) return;
    const nextOrder = [...orderedKeys];
    const [item] = nextOrder.splice(idx, 1);
    nextOrder.splice(nextIdx, 0, item);
    onChange({ ...draft, sectionOrder: nextOrder });
  };

  const handleDrop = (targetKey: ResumeSectionKey) => {
    if (!draggingKey || draggingKey === targetKey) {
      setDraggingKey(null);
      setDragOverKey(null);
      return;
    }
    const nextOrder = [...orderedKeys];
    const fromIdx = nextOrder.indexOf(draggingKey);
    const toIdx = nextOrder.indexOf(targetKey);
    if (fromIdx >= 0 && toIdx >= 0) {
      const [moved] = nextOrder.splice(fromIdx, 1);
      nextOrder.splice(toIdx, 0, moved);
      onChange({ ...draft, sectionOrder: nextOrder });
    }
    setDraggingKey(null);
    setDragOverKey(null);
  };

  const duplicateSectionEntry = (key: ResumeSectionKey) => {
    if (key === 'experience' && draft.experience.length) {
      const copy = { ...draft.experience[draft.experience.length - 1], id: createUniqueId('exp') };
      onChange({ ...draft, experience: [...draft.experience, copy] });
    } else if (key === 'internships' && draft.internships.length) {
      const copy = { ...draft.internships[draft.internships.length - 1], id: createUniqueId('int') };
      onChange({ ...draft, internships: [...draft.internships, copy] });
    } else if (key === 'education' && draft.education.length) {
      const copy = { ...draft.education[draft.education.length - 1], id: createUniqueId('edu') };
      onChange({ ...draft, education: [...draft.education, copy] });
    } else if (key === 'projects' && draft.projects.length) {
      const copy = { ...draft.projects[draft.projects.length - 1], id: createUniqueId('proj') };
      onChange({ ...draft, projects: [...draft.projects, copy] });
    }
  };

  const clearSection = (key: ResumeSectionKey) => {
    switch (key) {
      case 'summary':
        onChange({ ...draft, summary: '', objective: '' });
        break;
      case 'experience':
        onChange({ ...draft, experience: [] });
        break;
      case 'internships':
        onChange({ ...draft, internships: [] });
        break;
      case 'education':
        onChange({ ...draft, education: [] });
        break;
      case 'projects':
        onChange({ ...draft, projects: [] });
        break;
      case 'skills':
        onChange({ ...draft, technicalSkills: [], softSkills: [] });
        break;
      case 'certifications':
        onChange({ ...draft, certifications: [] });
        break;
      case 'achievements':
        onChange({ ...draft, achievements: [] });
        break;
      case 'languages':
        onChange({ ...draft, languages: [] });
        break;
    }
  };

  const updateExperienceList = (field: 'experience' | 'internships', list: ResumeExperience[]) => {
    onChange({ ...draft, [field]: list });
  };

  const renderExperienceEditor = (field: 'experience' | 'internships') => {
    const list = draft[field];
    return (
      <div className="space-y-3 pt-2">
        {list.map((item, idx) => (
          <div key={item.id} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                {item.company || `Entry ${idx + 1}`}
              </span>
              <button
                type="button"
                aria-label="Remove entry"
                onClick={() => updateExperienceList(field, list.filter((_, i) => i !== idx))}
                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Company / Org"
                value={item.company}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, company: e.target.value };
                  updateExperienceList(field, next);
                }}
                className={inputCls}
              />
              <input
                placeholder="Role / Title"
                value={item.role}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, role: e.target.value };
                  updateExperienceList(field, next);
                }}
                className={inputCls}
              />
              <input
                placeholder="Duration (e.g. Jan 2026 - Present)"
                value={item.duration}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, duration: e.target.value };
                  updateExperienceList(field, next);
                }}
                className={inputCls}
              />
              <input
                placeholder="Location"
                value={item.location || ''}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, location: e.target.value };
                  updateExperienceList(field, next);
                }}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Impact bullets (one per line)</label>
              <textarea
                rows={3}
                value={item.bullets.join('\n')}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, bullets: e.target.value.split('\n') };
                  updateExperienceList(field, next);
                }}
                className={`${inputCls} mt-1 resize-y`}
              />
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            updateExperienceList(field, [
              ...list,
              {
                id: createUniqueId(field),
                company: '',
                role: '',
                duration: '',
                location: '',
                bullets: [''],
              },
            ])
          }
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 py-2 text-xs font-medium text-slate-600 hover:border-blue-500 hover:text-blue-600 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-zinc-500 dark:hover:text-zinc-200"
        >
          <Plus className="h-3.5 w-3.5" /> Add {field === 'experience' ? 'experience' : 'internship'}
        </button>
      </div>
    );
  };

  const renderSectionEditor = (key: ResumeSectionKey) => {
    switch (key) {
      case 'summary':
        return (
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <label className={labelCls}>Professional summary</label>
              <button
                type="button"
                onClick={onOpenAiForSection}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                <Sparkles className="h-3 w-3" /> Zero-Fab AI Rewrite
              </button>
            </div>
            <textarea
              rows={4}
              value={draft.summary || draft.objective}
              onChange={(e) => onChange({ ...draft, summary: e.target.value })}
              placeholder="Write a concise summary using ONLY facts you have verified."
              className={`${inputCls} resize-y`}
            />
          </div>
        );

      case 'experience':
        return renderExperienceEditor('experience');

      case 'internships':
        return renderExperienceEditor('internships');

      case 'education':
        return (
          <div className="space-y-3 pt-2">
            {draft.education.map((edu, idx) => (
              <div key={edu.id} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                    {edu.institution || `Education ${idx + 1}`}
                  </span>
                  <button
                    type="button"
                    aria-label="Remove education"
                    onClick={() => onChange({ ...draft, education: draft.education.filter((_, i) => i !== idx) })}
                    className="rounded p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  placeholder="Institution / University"
                  value={edu.institution}
                  onChange={(e) => {
                    const next = [...draft.education];
                    next[idx] = { ...edu, institution: e.target.value };
                    onChange({ ...draft, education: next });
                  }}
                  className={inputCls}
                />
                <input
                  placeholder="Degree / Program"
                  value={edu.degree}
                  onChange={(e) => {
                    const next = [...draft.education];
                    next[idx] = { ...edu, degree: e.target.value };
                    onChange({ ...draft, education: next });
                  }}
                  className={inputCls}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Year (e.g. 2022 - 2026)"
                    value={edu.year}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, year: e.target.value };
                      onChange({ ...draft, education: next });
                    }}
                    className={inputCls}
                  />
                  <input
                    placeholder="CGPA / %"
                    value={edu.score || ''}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, score: e.target.value };
                      onChange({ ...draft, education: next });
                    }}
                    className={inputCls}
                  />
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...draft,
                  education: [
                    ...draft.education,
                    { id: createUniqueId('edu'), degree: '', institution: '', year: '', score: '' },
                  ],
                })
              }
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 py-2 text-xs font-medium text-slate-600 hover:border-blue-500 hover:text-blue-600 dark:border-zinc-700 dark:text-zinc-400"
            >
              <Plus className="h-3.5 w-3.5" /> Add education
            </button>
          </div>
        );

      case 'projects':
        return (
          <div className="space-y-3 pt-2">
            {draft.projects.map((proj, idx) => (
              <div key={proj.id} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                    {proj.title || `Project ${idx + 1}`}
                  </span>
                  <button
                    type="button"
                    aria-label="Remove project"
                    onClick={() => onChange({ ...draft, projects: draft.projects.filter((_, i) => i !== idx) })}
                    className="rounded p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  placeholder="Project title"
                  value={proj.title}
                  onChange={(e) => {
                    const next = [...draft.projects];
                    next[idx] = { ...proj, title: e.target.value };
                    onChange({ ...draft, projects: next });
                  }}
                  className={inputCls}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Tech stack"
                    value={proj.techStack}
                    onChange={(e) => {
                      const next = [...draft.projects];
                      next[idx] = { ...proj, techStack: e.target.value };
                      onChange({ ...draft, projects: next });
                    }}
                    className={inputCls}
                  />
                  <input
                    placeholder="GitHub / Live URL"
                    value={proj.link || ''}
                    onChange={(e) => {
                      const next = [...draft.projects];
                      next[idx] = { ...proj, link: e.target.value };
                      onChange({ ...draft, projects: next });
                    }}
                    className={inputCls}
                  />
                </div>
                <textarea
                  rows={3}
                  placeholder="One bullet per line"
                  value={proj.bullets.join('\n')}
                  onChange={(e) => {
                    const next = [...draft.projects];
                    next[idx] = { ...proj, bullets: e.target.value.split('\n') };
                    onChange({ ...draft, projects: next });
                  }}
                  className={`${inputCls} resize-y`}
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...draft,
                  projects: [
                    ...draft.projects,
                    { id: createUniqueId('proj'), title: '', techStack: '', link: '', bullets: [''] },
                  ],
                })
              }
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 py-2 text-xs font-medium text-slate-600 hover:border-blue-500 hover:text-blue-600 dark:border-zinc-700 dark:text-zinc-400"
            >
              <Plus className="h-3.5 w-3.5" /> Add project
            </button>
          </div>
        );

      case 'skills':
        return (
          <div className="space-y-2.5 pt-2">
            <div>
              <label className={labelCls}>Technical skills (comma-separated)</label>
              <textarea
                rows={2}
                value={draft.technicalSkills.join(', ')}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    technicalSkills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                placeholder="Python, SQL, React, Git"
                className={`${inputCls} mt-1`}
              />
            </div>
            <div>
              <label className={labelCls}>Core / soft skills (comma-separated)</label>
              <input
                value={draft.softSkills.join(', ')}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    softSkills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                placeholder="Problem Solving, Communication"
                className={`${inputCls} mt-1`}
              />
            </div>
          </div>
        );

      case 'certifications':
        return (
          <div className="space-y-1.5 pt-2">
            <label className={labelCls}>One certification per line</label>
            <textarea
              rows={3}
              value={draft.certifications.join('\n')}
              onChange={(e) => onChange({ ...draft, certifications: e.target.value.split('\n') })}
              placeholder="AWS Cloud Practitioner (2026)"
              className={`${inputCls} resize-y`}
            />
          </div>
        );

      case 'achievements':
        return (
          <div className="space-y-1.5 pt-2">
            <label className={labelCls}>One achievement per line</label>
            <textarea
              rows={3}
              value={draft.achievements.join('\n')}
              onChange={(e) => onChange({ ...draft, achievements: e.target.value.split('\n') })}
              placeholder="Finalist — Smart India Hackathon"
              className={`${inputCls} resize-y`}
            />
          </div>
        );

      case 'languages':
        return (
          <div className="space-y-1.5 pt-2">
            <label className={labelCls}>Languages (comma-separated)</label>
            <input
              value={draft.languages.join(', ')}
              onChange={(e) =>
                onChange({
                  ...draft,
                  languages: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                })
              }
              placeholder="English, Tamil, Hindi"
              className={inputCls}
            />
          </div>
        );
    }
  };

  const isProfileOpen = activeSection === 'profile';

  return (
    <div className="space-y-3">
      {/* Pinned Profile Card */}
      <div
        id="studio-sec-profile"
        className="rounded-xl border border-slate-200 bg-white p-3.5 transition-colors dark:border-zinc-800/90 dark:bg-[#161618]"
      >
        <div className="flex items-start gap-2.5">
          <GripVertical className="mt-1 h-4 w-4 shrink-0 text-slate-300 dark:text-zinc-700" />
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onSelectSection(isProfileOpen ? null : 'profile')}
              className="flex w-full items-start justify-between gap-2 text-left"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100">
                  {SECTION_META_MAP.profile.title}
                </div>
                <p className="truncate text-[11px] text-slate-500 dark:text-zinc-500">
                  {SECTION_META_MAP.profile.description}
                </p>
              </div>
              {isProfileOpen ? (
                <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500" />
              ) : (
                <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500" />
              )}
            </button>

            {isProfileOpen && (
              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 dark:border-zinc-800">
                <div>
                  <label className={labelCls}>Full name</label>
                  <input value={draft.fullName} onChange={(e) => onChange({ ...draft, fullName: e.target.value })} placeholder="First Last" className={`${inputCls} mt-0.5`} />
                </div>
                <div>
                  <label className={labelCls}>Headline / Role</label>
                  <input value={draft.targetRole} onChange={(e) => onChange({ ...draft, targetRole: e.target.value })} placeholder="Software Engineer" className={`${inputCls} mt-0.5`} />
                </div>
                <div>
                  <label className={labelCls}>Email</label>
                  <input type="email" value={draft.email} onChange={(e) => onChange({ ...draft, email: e.target.value })} placeholder="name@example.com" className={`${inputCls} mt-0.5`} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelCls}>Phone</label>
                    <input value={draft.phone} onChange={(e) => onChange({ ...draft, phone: e.target.value })} placeholder="+91 90000 00000" className={`${inputCls} mt-0.5`} />
                  </div>
                  <div>
                    <label className={labelCls}>Location</label>
                    <input value={draft.location} onChange={(e) => onChange({ ...draft, location: e.target.value })} placeholder="Chennai, TN" className={`${inputCls} mt-0.5`} />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Portfolio URL</label>
                  <input value={draft.portfolio} onChange={(e) => onChange({ ...draft, portfolio: e.target.value })} placeholder="https://..." className={`${inputCls} mt-0.5`} />
                </div>
                <div>
                  <label className={labelCls}>GitHub URL</label>
                  <input value={draft.github} onChange={(e) => onChange({ ...draft, github: e.target.value })} placeholder="https://github.com/..." className={`${inputCls} mt-0.5`} />
                </div>
                <div>
                  <label className={labelCls}>LinkedIn URL</label>
                  <input value={draft.linkedin} onChange={(e) => onChange({ ...draft, linkedin: e.target.value })} placeholder="https://linkedin.com/in/..." className={`${inputCls} mt-0.5`} />
                </div>
                <div>
                  <label className={labelCls}>Draft label</label>
                  <input value={draft.label} onChange={(e) => onChange({ ...draft, label: e.target.value })} placeholder="Software Engineer v1" className={`${inputCls} mt-0.5`} />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reorderable Section Cards */}
      {orderedKeys.map((key, idx) => {
        const meta = SECTION_META_MAP[key];
        const isOpen = activeSection === key;
        const isHidden = hiddenSet.has(key);
        const canDuplicate = ['experience', 'internships', 'education', 'projects'].includes(key);

        return (
          <div
            key={key}
            id={`studio-sec-${key}`}
            draggable
            onDragStart={() => setDraggingKey(key)}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverKey(key);
            }}
            onDragLeave={() => setDragOverKey(null)}
            onDrop={() => handleDrop(key)}
            onDragEnd={() => {
              setDraggingKey(null);
              setDragOverKey(null);
            }}
            className={`rounded-xl border p-3.5 transition-colors ${
              dragOverKey === key
                ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/20'
                : isHidden
                  ? 'border-slate-200/70 bg-slate-100/60 opacity-65 dark:border-zinc-800/60 dark:bg-[#121214]'
                  : 'border-slate-200 bg-white dark:border-zinc-800/90 dark:bg-[#161618]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div
                title="Drag to reorder section"
                className="mt-1 shrink-0 cursor-grab text-slate-400 active:cursor-grabbing dark:text-zinc-600"
              >
                <GripVertical className="h-4 w-4" />
              </div>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onSelectSection(isOpen ? null : key)}
                  className="flex w-full items-start justify-between gap-2 text-left"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100">
                        {meta.title}
                      </span>
                      {isHidden && (
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500">Hidden</span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-slate-500 dark:text-zinc-500">
                      {meta.description}
                    </p>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500" />
                  ) : (
                    <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500" />
                  )}
                </button>

                {/* Quick Icon Action Row matching Reference */}
                <div className="mt-2.5 flex items-center gap-3 text-slate-400 dark:text-zinc-500">
                  <button
                    type="button"
                    onClick={() => toggleVisibility(key)}
                    aria-label={isHidden ? `Show ${meta.title}` : `Hide ${meta.title}`}
                    title={isHidden ? 'Show on resume' : 'Hide from resume'}
                    className="transition-colors hover:text-slate-900 dark:hover:text-zinc-100"
                  >
                    {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  {canDuplicate && (
                    <button
                      type="button"
                      onClick={() => duplicateSectionEntry(key)}
                      aria-label={`Duplicate latest ${meta.title} entry`}
                      title="Duplicate latest entry"
                      className="transition-colors hover:text-slate-900 dark:hover:text-zinc-100"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => clearSection(key)}
                    aria-label={`Clear ${meta.title}`}
                    title="Clear section content"
                    className="transition-colors hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(key, -1)}
                      aria-label={`Move ${meta.title} up`}
                      className="rounded p-0.5 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === orderedKeys.length - 1}
                      onClick={() => moveSection(key, 1)}
                      aria-label={`Move ${meta.title} down`}
                      className="rounded p-0.5 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-2.5 border-t border-slate-100 dark:border-zinc-800">
                    {renderSectionEditor(key)}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
