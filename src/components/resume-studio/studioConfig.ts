import type { ResumeAppearance, ResumeDocument, ResumeSectionKey, ResumeThemeId } from '../../domain/types';

export interface ResumeThemeDefinition {
  id: ResumeThemeId;
  name: string;
  subtitle: string;
  defaults: Partial<ResumeAppearance>;
}

export const RESUME_THEMES: ResumeThemeDefinition[] = [
  {
    id: 'classic-split',
    name: 'Classic Split',
    subtitle: 'Left identity, right links, crisp dividers',
    defaults: {
      headingColor: '#111827',
      bodyColor: '#1f2937',
      backgroundColor: '#ffffff',
      linkColor: '#1d4ed8',
      fontFamily: 'DM Sans',
    },
  },
  {
    id: 'centered-editorial',
    name: 'Centered Editorial',
    subtitle: 'Balanced serif header for formal roles',
    defaults: {
      headingColor: '#0f172a',
      bodyColor: '#334155',
      backgroundColor: '#ffffff',
      linkColor: '#0f172a',
      fontFamily: 'Source Serif 4',
    },
  },
  {
    id: 'modern-minimal',
    name: 'Modern Minimal',
    subtitle: 'Clean hierarchy with top accent bar',
    defaults: {
      headingColor: '#0f172a',
      bodyColor: '#334155',
      backgroundColor: '#ffffff',
      linkColor: '#0284c7',
      fontFamily: 'Plus Jakarta Sans',
    },
  },
  {
    id: 'compact-tech',
    name: 'Compact Tech',
    subtitle: 'Dense single-column SWE & campus layout',
    defaults: {
      headingColor: '#111111',
      bodyColor: '#262626',
      backgroundColor: '#ffffff',
      linkColor: '#2563eb',
      fontFamily: 'DM Sans',
    },
  },
];

export const RESUME_FONT_OPTIONS: Array<{ label: string; value: string; cssFamily: string }> = [
  { label: 'DM Sans', value: 'DM Sans', cssFamily: '"DM Sans", system-ui, -apple-system, sans-serif' },
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans', cssFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif' },
  { label: 'Source Serif 4', value: 'Source Serif 4', cssFamily: '"Source Serif 4", Georgia, "Times New Roman", serif' },
  { label: 'Georgia (Serif)', value: 'Georgia', cssFamily: 'Georgia, "Times New Roman", serif' },
  { label: 'JetBrains Mono', value: 'JetBrains Mono', cssFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace' },
];

export const DEFAULT_APPEARANCE: ResumeAppearance = {
  themeId: 'classic-split',
  headingColor: '#111827',
  bodyColor: '#1f2937',
  backgroundColor: '#ffffff',
  linkColor: '#1d4ed8',
  fontFamily: 'DM Sans',
  density: 'standard',
};

export interface SectionMeta {
  key: ResumeSectionKey | 'profile';
  title: string;
  description: string;
}

export const SECTION_META_MAP: Record<ResumeSectionKey | 'profile', SectionMeta> = {
  profile: {
    key: 'profile',
    title: 'Profile',
    description: 'Basic contact details and profile info.',
  },
  summary: {
    key: 'summary',
    title: 'Summary',
    description: 'Rich text for career statements and goals.',
  },
  experience: {
    key: 'experience',
    title: 'Experience',
    description: 'Structured entries with role, org, and impact.',
  },
  internships: {
    key: 'internships',
    title: 'Internships',
    description: 'Industrial training and internship highlights.',
  },
  education: {
    key: 'education',
    title: 'Education',
    description: 'Degrees, institutions, years, and scores.',
  },
  projects: {
    key: 'projects',
    title: 'Projects',
    description: 'Hands-on builds with stack and verified results.',
  },
  skills: {
    key: 'skills',
    title: 'Skills',
    description: 'Verified technical and core placement skills.',
  },
  certifications: {
    key: 'certifications',
    title: 'Certifications',
    description: 'Courses, verified badges, and credentials.',
  },
  achievements: {
    key: 'achievements',
    title: 'Achievements',
    description: 'Hackathons, ranks, scholarships, and awards.',
  },
  languages: {
    key: 'languages',
    title: 'Languages',
    description: 'Spoken and written language proficiency.',
  },
};

export function getFontCssFamily(fontName: string): string {
  return RESUME_FONT_OPTIONS.find((f) => f.value === fontName)?.cssFamily || RESUME_FONT_OPTIONS[0].cssFamily;
}

export function normalizeResumeOrder(order?: ResumeSectionKey[]): ResumeSectionKey[] {
  const canonical: ResumeSectionKey[] = [
    'summary',
    'experience',
    'education',
    'projects',
    'skills',
    'certifications',
    'internships',
    'achievements',
    'languages',
  ];
  const existing = (order || []).filter((k) => canonical.includes(k));
  const missing = canonical.filter((k) => !existing.includes(k));
  return [...existing, ...missing];
}

export function resumeToPlainText(draft: ResumeDocument): string {
  const hidden = new Set(draft.hiddenSections || []);
  const lines: string[] = [];
  if (draft.fullName) lines.push(draft.fullName);
  if (draft.targetRole) lines.push(draft.targetRole);
  const contact = [draft.email, draft.phone, draft.location, draft.github, draft.linkedin, draft.portfolio].filter(Boolean);
  if (contact.length) lines.push(contact.join(' | '));
  lines.push('');

  for (const key of normalizeResumeOrder(draft.sectionOrder)) {
    if (hidden.has(key)) continue;
    switch (key) {
      case 'summary':
        if (draft.summary || draft.objective) {
          lines.push('SUMMARY', draft.summary || draft.objective, '');
        }
        break;
      case 'experience':
        if (draft.experience.length) {
          lines.push('EXPERIENCE');
          for (const e of draft.experience) {
            lines.push(`${e.company} — ${e.role} (${e.duration}${e.location ? `, ${e.location}` : ''})`);
            for (const b of e.bullets) lines.push(`- ${b}`);
          }
          lines.push('');
        }
        break;
      case 'internships':
        if (draft.internships.length) {
          lines.push('INTERNSHIPS');
          for (const e of draft.internships) {
            lines.push(`${e.company} — ${e.role} (${e.duration}${e.location ? `, ${e.location}` : ''})`);
            for (const b of e.bullets) lines.push(`- ${b}`);
          }
          lines.push('');
        }
        break;
      case 'education':
        if (draft.education.length) {
          lines.push('EDUCATION');
          for (const e of draft.education) {
            lines.push(`${e.institution} — ${e.degree} (${e.year}${e.score ? `, ${e.score}` : ''})`);
          }
          lines.push('');
        }
        break;
      case 'projects':
        if (draft.projects.length) {
          lines.push('PROJECTS');
          for (const p of draft.projects) {
            lines.push(`${p.title}${p.techStack ? ` | ${p.techStack}` : ''}`);
            for (const b of p.bullets) lines.push(`- ${b}`);
          }
          lines.push('');
        }
        break;
      case 'skills':
        if (draft.technicalSkills.length || draft.softSkills.length) {
          lines.push('SKILLS');
          if (draft.technicalSkills.length) lines.push(`Technical: ${draft.technicalSkills.join(', ')}`);
          if (draft.softSkills.length) lines.push(`Core: ${draft.softSkills.join(', ')}`);
          lines.push('');
        }
        break;
      case 'certifications':
        if (draft.certifications.length) {
          lines.push('CERTIFICATIONS', ...draft.certifications.map((c) => `- ${c}`), '');
        }
        break;
      case 'achievements':
        if (draft.achievements.length) {
          lines.push('ACHIEVEMENTS', ...draft.achievements.map((a) => `- ${a}`), '');
        }
        break;
      case 'languages':
        if (draft.languages.length) {
          lines.push('LANGUAGES', draft.languages.join(', '), '');
        }
        break;
    }
  }
  return lines.join('\n').trim();
}

export function createSampleLayoutDraft(existing: ResumeDocument): ResumeDocument {
  return {
    ...existing,
    id: existing.id,
    label: existing.label || 'My Resume Draft',
    targetRole: existing.targetRole || '',
    fullName: existing.fullName || '',
    email: existing.email || '',
    phone: existing.phone || '',
    location: existing.location || '',
    portfolio: existing.portfolio || '',
    github: existing.github || '',
    linkedin: existing.linkedin || '',
    summary: existing.summary || '',
    experience: existing.experience.length
      ? existing.experience
      : [{ id: 'exp-1', company: '', role: '', duration: '', location: '', bullets: [''] }],
    education: existing.education.length
      ? existing.education
      : [{ id: 'edu-1', degree: '', institution: '', year: '', score: '' }],
    projects: existing.projects.length
      ? existing.projects
      : [{ id: 'proj-1', title: '', techStack: '', link: '', bullets: [''] }],
    technicalSkills: existing.technicalSkills,
    softSkills: existing.softSkills,
    certifications: existing.certifications,
    achievements: existing.achievements,
    languages: existing.languages,
    sectionOrder: [
      'summary',
      'experience',
      'education',
      'projects',
      'skills',
      'certifications',
      'achievements',
      'languages',
      'internships',
    ],
    hiddenSections: [],
    appearance: existing.appearance || DEFAULT_APPEARANCE,
    updatedAt: new Date().toISOString(),
  };
}
