import React from 'react';
import { Mail, Phone, MapPin, Link2, Github, Linkedin, ExternalLink } from 'lucide-react';
import type { ResumeAppearance, ResumeDocument, ResumeSectionKey } from '../../domain/types';
import { getFontCssFamily, normalizeResumeOrder } from './studioConfig';
import { safeExternalHref, safeMailtoHref } from '../../domain/safeUrl';

interface ResumePaperPreviewProps {
  draft: ResumeDocument;
  appearance: ResumeAppearance;
  searchQuery: string;
}

function safeHref(raw: string | undefined, fallbackPrefix = ''): string | null {
  const val = (raw || '').trim();
  if (!val) return null;
  if (fallbackPrefix === 'mailto:') return safeMailtoHref(val) ?? null;
  if (fallbackPrefix === 'tel:') {
    const cleaned = val.replace(/[^+\d]/g, '');
    return cleaned.length >= 6 && cleaned.length <= 16 ? `tel:${cleaned}` : null;
  }
  if (/^https?:\/\//i.test(val)) return safeExternalHref(val) ?? null;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/i.test(val)) return safeExternalHref(`https://${val}`) ?? null;
  return null;
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark key={i} className="rounded-[2px] bg-amber-200 px-0.5 text-slate-950">
            {part}
          </mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

export function ResumePaperPreview({ draft, appearance, searchQuery }: ResumePaperPreviewProps) {
  const hidden = new Set(draft.hiddenSections || []);
  const orderedKeys = normalizeResumeOrder(draft.sectionOrder).filter((k) => !hidden.has(k));
  const isCentered = appearance.themeId === 'centered-editorial';
  const isMinimal = appearance.themeId === 'modern-minimal';
  const isCompact = appearance.themeId === 'compact-tech' || appearance.density === 'compact';
  const isSpacious = appearance.density === 'spacious' && appearance.themeId !== 'compact-tech';

  const padClass = isCompact ? 'px-10 py-8' : isSpacious ? 'px-14 py-12' : 'px-12 py-10';
  const sectionGap = isCompact ? 'mt-3.5' : isSpacious ? 'mt-6' : 'mt-5';
  const bodySize = isCompact ? 'text-[10.5px] leading-[1.42]' : isSpacious ? 'text-[12px] leading-[1.58]' : 'text-[11px] leading-[1.5]';
  const headingSize = isCompact ? 'text-[10.5px]' : 'text-[11px]';

  const fontCss = getFontCssFamily(appearance.fontFamily);

  const sectionHeadingStyle: React.CSSProperties = {
    color: appearance.headingColor,
    borderBottomColor: isMinimal ? 'transparent' : `${appearance.headingColor}33`,
  };

  const linkItems: Array<{ label: string; href: string; icon: React.ComponentType<{ className?: string }> }> = [];
  const portfolioHref = safeHref(draft.portfolio);
  const githubHref = safeHref(draft.github);
  const linkedinHref = safeHref(draft.linkedin);
  if (portfolioHref) linkItems.push({ label: 'Portfolio', href: portfolioHref, icon: Link2 });
  if (githubHref) linkItems.push({ label: 'GitHub', href: githubHref, icon: Github });
  if (linkedinHref) linkItems.push({ label: 'LinkedIn', href: linkedinHref, icon: Linkedin });

  const renderSectionTitle = (title: string) => (
    <h3
      style={sectionHeadingStyle}
      className={`${headingSize} font-bold tracking-[0.09em] ${
        isCentered
          ? 'border-b pb-1 text-center uppercase'
          : isMinimal
            ? 'pb-1 uppercase'
            : 'border-b pb-1 uppercase'
      }`}
    >
      <HighlightText text={title} query={searchQuery} />
      {isMinimal && (
        <span
          aria-hidden="true"
          className="mt-1 block h-[1.5px] w-8"
          style={{ backgroundColor: appearance.linkColor }}
        />
      )}
    </h3>
  );

  const renderSection = (key: ResumeSectionKey) => {
    switch (key) {
      case 'summary': {
        const text = draft.summary || draft.objective;
        if (!text.trim()) return null;
        return (
          <section key={key} className={sectionGap}>
            {renderSectionTitle('Summary')}
            <p className={`mt-2 ${bodySize}`} style={{ color: appearance.bodyColor }}>
              <HighlightText text={text} query={searchQuery} />
            </p>
          </section>
        );
      }

      case 'experience':
      case 'internships': {
        const list = key === 'experience' ? draft.experience : draft.internships;
        if (!list.length) return null;
        return (
          <section key={key} className={sectionGap}>
            {renderSectionTitle(key === 'experience' ? 'Experience' : 'Internships')}
            <div className="mt-2 space-y-3">
              {list.map((item) => (
                <div key={item.id}>
                  <div className="flex items-baseline justify-between gap-4">
                    <div className="min-w-0">
                      <div className={`${bodySize} font-bold`} style={{ color: appearance.headingColor }}>
                        <HighlightText text={item.company || 'Organization'} query={searchQuery} />
                      </div>
                      <div className={`${bodySize} italic opacity-90`} style={{ color: appearance.bodyColor }}>
                        <HighlightText text={item.role || 'Role Title'} query={searchQuery} />
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className={`${bodySize} font-semibold tabular-nums`} style={{ color: appearance.headingColor }}>
                        <HighlightText text={item.duration || ''} query={searchQuery} />
                      </div>
                      {item.location && (
                        <div className="text-[10px] opacity-80" style={{ color: appearance.bodyColor }}>
                          <HighlightText text={item.location} query={searchQuery} />
                        </div>
                      )}
                    </div>
                  </div>
                  {item.bullets.filter(Boolean).length > 0 && (
                    <ul className={`mt-1 list-disc space-y-0.5 pl-4 ${bodySize}`} style={{ color: appearance.bodyColor }}>
                      {item.bullets
                        .filter((b) => b.trim())
                        .map((bullet, idx) => (
                          <li key={idx}>
                            <HighlightText text={bullet} query={searchQuery} />
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'education': {
        if (!draft.education.length) return null;
        return (
          <section key={key} className={sectionGap}>
            {renderSectionTitle('Education')}
            <div className="mt-2 space-y-2.5">
              {draft.education.map((edu) => (
                <div key={edu.id} className="flex items-baseline justify-between gap-4">
                  <div className="min-w-0">
                    <div className={`${bodySize} font-bold`} style={{ color: appearance.headingColor }}>
                      <HighlightText text={edu.institution || 'Institution'} query={searchQuery} />
                    </div>
                    <div className={bodySize} style={{ color: appearance.bodyColor }}>
                      <HighlightText text={edu.degree || 'Degree'} query={searchQuery} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`${bodySize} font-semibold tabular-nums`} style={{ color: appearance.headingColor }}>
                      <HighlightText text={edu.year || ''} query={searchQuery} />
                    </div>
                    {edu.score && (
                      <div className="text-[10px] tabular-nums opacity-80" style={{ color: appearance.bodyColor }}>
                        <HighlightText text={edu.score} query={searchQuery} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'projects': {
        if (!draft.projects.length) return null;
        return (
          <section key={key} className={sectionGap}>
            {renderSectionTitle('Projects')}
            <div className="mt-2 space-y-3">
              {draft.projects.map((proj) => {
                const projHref = safeHref(proj.link);
                return (
                  <div key={proj.id}>
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="min-w-0">
                        <div className={`${bodySize} font-bold`} style={{ color: appearance.headingColor }}>
                          <HighlightText text={proj.title || 'Project Title'} query={searchQuery} />
                        </div>
                        {proj.techStack && (
                          <div className="text-[10px] opacity-80" style={{ color: appearance.bodyColor }}>
                            <HighlightText text={proj.techStack} query={searchQuery} />
                          </div>
                        )}
                      </div>
                      {projHref && (
                        <a
                          href={projHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium underline underline-offset-2"
                          style={{ color: appearance.linkColor }}
                        >
                          Repository <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                    {proj.bullets.filter(Boolean).length > 0 && (
                      <ul className={`mt-1 list-disc space-y-0.5 pl-4 ${bodySize}`} style={{ color: appearance.bodyColor }}>
                        {proj.bullets
                          .filter((b) => b.trim())
                          .map((bullet, idx) => (
                            <li key={idx}>
                              <HighlightText text={bullet} query={searchQuery} />
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      }

      case 'skills': {
        if (!draft.technicalSkills.length && !draft.softSkills.length) return null;
        return (
          <section key={key} className={sectionGap}>
            {renderSectionTitle('Skills')}
            <div className={`mt-2 space-y-1 ${bodySize}`} style={{ color: appearance.bodyColor }}>
              {draft.technicalSkills.length > 0 && (
                <div>
                  <span className="font-bold" style={{ color: appearance.headingColor }}>
                    Technical:{' '}
                  </span>
                  <HighlightText text={draft.technicalSkills.join(', ')} query={searchQuery} />
                </div>
              )}
              {draft.softSkills.length > 0 && (
                <div>
                  <span className="font-bold" style={{ color: appearance.headingColor }}>
                    Core:{' '}
                  </span>
                  <HighlightText text={draft.softSkills.join(', ')} query={searchQuery} />
                </div>
              )}
            </div>
          </section>
        );
      }

      case 'certifications': {
        const items = draft.certifications.filter((c) => c.trim());
        if (!items.length) return null;
        return (
          <section key={key} className={sectionGap}>
            {renderSectionTitle('Certifications')}
            <ul className={`mt-2 list-disc space-y-0.5 pl-4 ${bodySize}`} style={{ color: appearance.bodyColor }}>
              {items.map((cert, idx) => (
                <li key={idx}>
                  <HighlightText text={cert} query={searchQuery} />
                </li>
              ))}
            </ul>
          </section>
        );
      }

      case 'achievements': {
        const items = draft.achievements.filter((a) => a.trim());
        if (!items.length) return null;
        return (
          <section key={key} className={sectionGap}>
            {renderSectionTitle('Achievements')}
            <ul className={`mt-2 list-disc space-y-0.5 pl-4 ${bodySize}`} style={{ color: appearance.bodyColor }}>
              {items.map((item, idx) => (
                <li key={idx}>
                  <HighlightText text={item} query={searchQuery} />
                </li>
              ))}
            </ul>
          </section>
        );
      }

      case 'languages': {
        const items = draft.languages.filter((l) => l.trim());
        if (!items.length) return null;
        return (
          <section key={key} className={sectionGap}>
            {renderSectionTitle('Languages')}
            <p className={`mt-2 ${bodySize}`} style={{ color: appearance.bodyColor }}>
              <HighlightText text={items.join(' · ')} query={searchQuery} />
            </p>
          </section>
        );
      }
    }
  };

  return (
    <article
      id="prepviax-resume-paper"
      className={`relative mx-auto w-[794px] min-h-[1123px] shrink-0 overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.35)] print:m-0 print:w-full print:min-h-0 print:shadow-none ${padClass}`}
      style={{
        backgroundColor: appearance.backgroundColor,
        color: appearance.bodyColor,
        fontFamily: fontCss,
      }}
    >
      {isMinimal && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: appearance.linkColor }}
        />
      )}

      {/* Header */}
      {isCentered ? (
        <header className="pb-2 text-center">
          <h1
            className="text-[28px] font-bold tracking-tight"
            style={{ color: appearance.headingColor, fontFamily: fontCss }}
          >
            <HighlightText text={draft.fullName || 'Your Name'} query={searchQuery} />
          </h1>
          <p className="mt-0.5 text-[13px] font-medium opacity-85" style={{ color: appearance.bodyColor }}>
            <HighlightText text={draft.targetRole || 'Target Role'} query={searchQuery} />
          </p>
          <div
            className={`mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10.5px]`}
            style={{ color: appearance.bodyColor }}
          >
            {draft.email && (
              safeMailtoHref(draft.email) ? (
                <a href={safeMailtoHref(draft.email)} className="hover:underline">
                  <HighlightText text={draft.email} query={searchQuery} />
                </a>
              ) : (
                <span><HighlightText text={draft.email} query={searchQuery} /></span>
              )
            )}
            {draft.phone && <span>· {draft.phone}</span>}
            {draft.location && <span>· {draft.location}</span>}
          </div>
          {linkItems.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[10.5px]">
              {linkItems.map((l) => (
                <a
                  key={l.label}
                  href={l.href}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium underline underline-offset-2"
                  style={{ color: appearance.linkColor }}
                >
                  {l.label}
                </a>
              ))}
            </div>
          )}
        </header>
      ) : (
        <header className="flex items-start justify-between gap-6 pb-1">
          <div className="min-w-0">
            <h1
              className="text-[28px] font-bold leading-tight tracking-tight"
              style={{ color: appearance.headingColor, fontFamily: fontCss }}
            >
              <HighlightText text={draft.fullName || 'Your Name'} query={searchQuery} />
            </h1>
            <p className="mt-0.5 text-[13.5px] font-medium opacity-85" style={{ color: appearance.bodyColor }}>
              <HighlightText text={draft.targetRole || 'Target Role'} query={searchQuery} />
            </p>
            <div className="mt-2.5 space-y-0.5 text-[10.5px]" style={{ color: appearance.bodyColor }}>
              {draft.email && (
                <div className="flex items-center gap-1.5">
                  <Mail className="h-3 w-3 shrink-0 opacity-70" />
                  {safeMailtoHref(draft.email) ? (
                    <a href={safeMailtoHref(draft.email)} className="hover:underline">
                      <HighlightText text={draft.email} query={searchQuery} />
                    </a>
                  ) : (
                    <span><HighlightText text={draft.email} query={searchQuery} /></span>
                  )}
                </div>
              )}
              {draft.phone && (
                <div className="flex items-center gap-1.5 tabular-nums">
                  <Phone className="h-3 w-3 shrink-0 opacity-70" />
                  <span><HighlightText text={draft.phone} query={searchQuery} /></span>
                </div>
              )}
              {draft.location && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3 w-3 shrink-0 opacity-70" />
                  <span><HighlightText text={draft.location} query={searchQuery} /></span>
                </div>
              )}
            </div>
          </div>

          {linkItems.length > 0 && (
            <div className="flex shrink-0 flex-col items-end gap-1 pt-2 text-[10.5px]">
              {linkItems.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium underline underline-offset-2"
                    style={{ color: appearance.linkColor }}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span>{item.label}</span>
                  </a>
                );
              })}
            </div>
          )}
        </header>
      )}

      {/* Body Sections */}
      <div>{orderedKeys.map(renderSection)}</div>
    </article>
  );
}
