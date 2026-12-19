export type TemplateCategory =
  | 'Executive'
  | 'Modern'
  | 'Professional'
  | 'ATS-first'
  | 'Academic'
  | 'Technical'
  | 'Creative'
  | 'Entry-Level'

export type TemplateOrder =
  | 'executive'
  | 'modern'
  | 'professional'
  | 'technical'
  | 'academic'
  | 'graduate'
  | 'impact'
  | 'chronological'
  | 'cert-first'
  | 'portfolio'

export type TemplatePreviewStyle = 'classic' | 'modern' | 'compact' | 'plain'
export type TemplateHeaderRule = 'none' | 'top' | 'bottom' | 'framed'
export type TemplateHeadlineStyle = 'regular' | 'italic' | 'muted' | 'bold'
export type TemplateContactLayout = 'inline' | 'stacked'

type TemplateDefinition = {
  id: string
  name: string
  description: string
  category: TemplateCategory
  fontFamily: 'Helvetica' | 'Times-Roman'
  baseSizePt: number
  lineHeight: number
  marginMm: number
  accent: string
  nameAlign: 'left' | 'center'
  nameSizePt: number
  headingStyle: 'bold' | 'uppercase' | 'rule-below' | 'uppercase-rule'
  headerRule: TemplateHeaderRule
  headlineStyle: TemplateHeadlineStyle
  contactLayout: TemplateContactLayout
  sectionGapPt: number
  datePlacement: 'right' | 'below'
  photoAlign: 'left' | 'center' | 'right'
  order: TemplateOrder
  previewStyle: TemplatePreviewStyle
  recommendedTitles?: Partial<Record<string, string>>
}

const definitions = [
  // Original 4 core templates
  {
    id: 'executive', name: 'Executive', category: 'Executive',
    description: 'Formal serif hierarchy with a prominent summary and measured experience sections.',
    fontFamily: 'Times-Roman', baseSizePt: 10.5, lineHeight: 1.3, marginMm: 21,
    accent: '#26364B', nameAlign: 'center', nameSizePt: 26, headingStyle: 'uppercase-rule',
    headerRule: 'bottom', headlineStyle: 'italic', contactLayout: 'inline', sectionGapPt: 14,
    datePlacement: 'right', photoAlign: 'left', order: 'executive', previewStyle: 'classic',
  },
  {
    id: 'modern-minimal', name: 'Modern Minimal', category: 'Modern',
    description: 'Open sans-serif styling, generous whitespace, and clear section dividers.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.35, marginMm: 21,
    accent: '#20536B', nameAlign: 'left', nameSizePt: 27, headingStyle: 'rule-below',
    headerRule: 'top', headlineStyle: 'muted', contactLayout: 'inline', sectionGapPt: 15,
    datePlacement: 'right', photoAlign: 'left', order: 'modern', previewStyle: 'modern',
  },
  {
    id: 'professional', name: 'Professional', category: 'Professional',
    description: 'Balanced single-column format with compact contact details and grouped skills.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.25, marginMm: 18,
    accent: '#365746', nameAlign: 'left', nameSizePt: 24, headingStyle: 'bold',
    headerRule: 'framed', headlineStyle: 'regular', contactLayout: 'stacked', sectionGapPt: 10,
    datePlacement: 'below', photoAlign: 'left', order: 'professional', previewStyle: 'plain',
  },
  {
    id: 'technical-ats', name: 'Technical / ATS-First', category: 'ATS-first',
    description: 'Compact, conventional text-first layout with standard headings and simple chronology.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.18, marginMm: 15,
    accent: '#2B4355', nameAlign: 'left', nameSizePt: 22, headingStyle: 'uppercase',
    headerRule: 'none', headlineStyle: 'regular', contactLayout: 'inline', sectionGapPt: 8,
    datePlacement: 'below', photoAlign: 'left', order: 'technical', previewStyle: 'compact',
  },

  // 30 new distinct templates with varied structures, typography, and recommended section titles
  {
    id: 'boardroom-director', name: 'Boardroom Director', category: 'Executive',
    description: 'Centered authority serif with framed header and leadership-first structure.',
    fontFamily: 'Times-Roman', baseSizePt: 11, lineHeight: 1.34, marginMm: 22,
    accent: '#1F2937', nameAlign: 'center', nameSizePt: 28, headingStyle: 'uppercase-rule',
    headerRule: 'framed', headlineStyle: 'bold', contactLayout: 'inline', sectionGapPt: 15,
    datePlacement: 'right', photoAlign: 'left', order: 'executive', previewStyle: 'classic',
    recommendedTitles: { summary: 'Executive Profile', work: 'Leadership Experience', skills: 'Core Competencies' },
  },
  {
    id: 'c-suite-brief', name: 'C-Suite Brief', category: 'Executive',
    description: 'Left-aligned serif brief prioritizing impact, certifications, and governance.',
    fontFamily: 'Times-Roman', baseSizePt: 10.5, lineHeight: 1.28, marginMm: 20,
    accent: '#3B2F2F', nameAlign: 'left', nameSizePt: 25, headingStyle: 'rule-below',
    headerRule: 'top', headlineStyle: 'italic', contactLayout: 'stacked', sectionGapPt: 13,
    datePlacement: 'right', photoAlign: 'left', order: 'impact', previewStyle: 'classic',
    recommendedTitles: { summary: 'Executive Mandate', work: 'Career Track Record', awards: 'Board & Honors' },
  },
  {
    id: 'partner-counsel', name: 'Partner & Legal', category: 'Executive',
    description: 'Traditional legal/advisory serif with chronological practice history.',
    fontFamily: 'Times-Roman', baseSizePt: 10.5, lineHeight: 1.26, marginMm: 22,
    accent: '#2C3E50', nameAlign: 'center', nameSizePt: 24, headingStyle: 'uppercase',
    headerRule: 'bottom', headlineStyle: 'regular', contactLayout: 'inline', sectionGapPt: 12,
    datePlacement: 'below', photoAlign: 'left', order: 'chronological', previewStyle: 'classic',
    recommendedTitles: { work: 'Practice Experience', education: 'Bar & Academic Credentials', certificates: 'Admissions & Licenses' },
  },
  {
    id: 'management-consulting', name: 'Strategy Consultant', category: 'Executive',
    description: 'Crisp sans-serif impact layout built around quantified client engagements.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.24, marginMm: 17,
    accent: '#1E3A5F', nameAlign: 'left', nameSizePt: 24, headingStyle: 'uppercase-rule',
    headerRule: 'bottom', headlineStyle: 'bold', contactLayout: 'inline', sectionGapPt: 11,
    datePlacement: 'right', photoAlign: 'left', order: 'impact', previewStyle: 'modern',
    recommendedTitles: { summary: 'Consultant Profile', work: 'Engagement History', projects: 'Key Case Studies' },
  },

  {
    id: 'swiss-grid', name: 'Swiss Clean', category: 'Modern',
    description: 'High-contrast modernist sans with tight top rule and right-aligned dates.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.32, marginMm: 20,
    accent: '#111111', nameAlign: 'left', nameSizePt: 29, headingStyle: 'uppercase',
    headerRule: 'top', headlineStyle: 'muted', contactLayout: 'inline', sectionGapPt: 14,
    datePlacement: 'right', photoAlign: 'left', order: 'modern', previewStyle: 'modern',
    recommendedTitles: { summary: 'Profile', work: 'Experience', projects: 'Selected Work' },
  },
  {
    id: 'nordic-air', name: 'Nordic Air', category: 'Modern',
    description: 'Generous margins and airy line spacing for senior product and design roles.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.4, marginMm: 24,
    accent: '#2D4A53', nameAlign: 'left', nameSizePt: 26, headingStyle: 'bold',
    headerRule: 'none', headlineStyle: 'muted', contactLayout: 'stacked', sectionGapPt: 16,
    datePlacement: 'right', photoAlign: 'left', order: 'portfolio', previewStyle: 'modern',
    recommendedTitles: { projects: 'Selected Projects', work: 'Experience', skills: 'Capabilities' },
  },
  {
    id: 'metro-slate', name: 'Metro Slate', category: 'Modern',
    description: 'Framed modern header with bold subtitle and skills-forward hierarchy.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.28, marginMm: 18,
    accent: '#374151', nameAlign: 'left', nameSizePt: 25, headingStyle: 'rule-below',
    headerRule: 'framed', headlineStyle: 'bold', contactLayout: 'inline', sectionGapPt: 12,
    datePlacement: 'below', photoAlign: 'left', order: 'impact', previewStyle: 'modern',
    recommendedTitles: { summary: 'Overview', skills: 'Core Toolkit', work: 'Career Experience' },
  },
  {
    id: 'editorial-sans', name: 'Editorial Sans', category: 'Modern',
    description: 'Centered contemporary header with italic focus and clean section rules.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.33, marginMm: 20,
    accent: '#4A3B32', nameAlign: 'center', nameSizePt: 26, headingStyle: 'uppercase-rule',
    headerRule: 'none', headlineStyle: 'italic', contactLayout: 'inline', sectionGapPt: 13,
    datePlacement: 'right', photoAlign: 'left', order: 'modern', previewStyle: 'modern',
    recommendedTitles: { summary: 'Editorial Bio', work: 'Experience', projects: 'Featured Initiatives' },
  },

  {
    id: 'corporate-classic', name: 'Corporate Classic', category: 'Professional',
    description: 'Dependable business layout with clear chronology and stacked contact details.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.25, marginMm: 19,
    accent: '#223843', nameAlign: 'left', nameSizePt: 23, headingStyle: 'uppercase-rule',
    headerRule: 'bottom', headlineStyle: 'regular', contactLayout: 'stacked', sectionGapPt: 11,
    datePlacement: 'right', photoAlign: 'left', order: 'chronological', previewStyle: 'plain',
    recommendedTitles: { work: 'Employment History', education: 'Education & Training', skills: 'Professional Skills' },
  },
  {
    id: 'finance-precision', name: 'Finance & Audit', category: 'Professional',
    description: 'Structured serif prioritizing certifications, licenses, and analytical roles.',
    fontFamily: 'Times-Roman', baseSizePt: 10, lineHeight: 1.22, marginMm: 17,
    accent: '#1B4332', nameAlign: 'left', nameSizePt: 23, headingStyle: 'uppercase-rule',
    headerRule: 'top', headlineStyle: 'bold', contactLayout: 'inline', sectionGapPt: 10,
    datePlacement: 'right', photoAlign: 'left', order: 'cert-first', previewStyle: 'classic',
    recommendedTitles: { certificates: 'Licenses & Credentials', work: 'Financial Experience', skills: 'Analytical Tools' },
  },
  {
    id: 'operations-lead', name: 'Operations Lead', category: 'Professional',
    description: 'Compact professional flow highlighting process metrics and team leadership.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.24, marginMm: 16,
    accent: '#2F4858', nameAlign: 'left', nameSizePt: 24, headingStyle: 'bold',
    headerRule: 'bottom', headlineStyle: 'muted', contactLayout: 'inline', sectionGapPt: 10,
    datePlacement: 'below', photoAlign: 'left', order: 'professional', previewStyle: 'plain',
    recommendedTitles: { summary: 'Operations Summary', work: 'Operational Experience', skills: 'Systems & Methodologies' },
  },
  {
    id: 'healthcare-clinical', name: 'Clinical & Healthcare', category: 'Professional',
    description: 'Credential-first layout tailored for medical, nursing, and clinical practitioners.',
    fontFamily: 'Times-Roman', baseSizePt: 10.5, lineHeight: 1.26, marginMm: 19,
    accent: '#1D4E5F', nameAlign: 'center', nameSizePt: 24, headingStyle: 'rule-below',
    headerRule: 'framed', headlineStyle: 'regular', contactLayout: 'inline', sectionGapPt: 11,
    datePlacement: 'right', photoAlign: 'left', order: 'cert-first', previewStyle: 'plain',
    recommendedTitles: { certificates: 'Licensure & Certifications', work: 'Clinical Experience', volunteer: 'Community Health' },
  },

  {
    id: 'software-architect', name: 'Software Architect', category: 'Technical',
    description: 'Systems-focused layout leading with technical stack, work, and shipped projects.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.2, marginMm: 15,
    accent: '#1E293B', nameAlign: 'left', nameSizePt: 23, headingStyle: 'uppercase-rule',
    headerRule: 'top', headlineStyle: 'bold', contactLayout: 'inline', sectionGapPt: 9,
    datePlacement: 'right', photoAlign: 'left', order: 'technical', previewStyle: 'compact',
    recommendedTitles: { skills: 'Technical Stack', work: 'Engineering Experience', projects: 'Architecture & Systems' },
  },
  {
    id: 'devops-sre', name: 'DevOps & Cloud', category: 'Technical',
    description: 'Dense, ultra-parseable format emphasizing infrastructure skills and certifications.',
    fontFamily: 'Helvetica', baseSizePt: 9.5, lineHeight: 1.18, marginMm: 14,
    accent: '#0F172A', nameAlign: 'left', nameSizePt: 22, headingStyle: 'uppercase',
    headerRule: 'none', headlineStyle: 'muted', contactLayout: 'inline', sectionGapPt: 8,
    datePlacement: 'right', photoAlign: 'left', order: 'cert-first', previewStyle: 'compact',
    recommendedTitles: { certificates: 'Cloud Certifications', skills: 'Infrastructure & Tooling', work: 'Reliability Experience' },
  },
  {
    id: 'data-science', name: 'Data & ML Scientist', category: 'Technical',
    description: 'Projects and quantitative stack upfront, followed by applied research and degrees.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.22, marginMm: 16,
    accent: '#27374D', nameAlign: 'left', nameSizePt: 24, headingStyle: 'rule-below',
    headerRule: 'bottom', headlineStyle: 'regular', contactLayout: 'inline', sectionGapPt: 10,
    datePlacement: 'right', photoAlign: 'left', order: 'portfolio', previewStyle: 'modern',
    recommendedTitles: { projects: 'Applied ML & Research', skills: 'Models & Data Stack', work: 'Industry Experience' },
  },
  {
    id: 'cybersecurity-pro', name: 'Security Engineer', category: 'Technical',
    description: 'Certification-led security layout with crisp uppercase headings and dates below.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.2, marginMm: 16,
    accent: '#312E81', nameAlign: 'left', nameSizePt: 22, headingStyle: 'uppercase-rule',
    headerRule: 'framed', headlineStyle: 'bold', contactLayout: 'stacked', sectionGapPt: 9,
    datePlacement: 'below', photoAlign: 'left', order: 'cert-first', previewStyle: 'compact',
    recommendedTitles: { certificates: 'Security Credentials', skills: 'Security Domains & Tools', work: 'Security Experience' },
  },

  {
    id: 'workday-clean', name: 'Workday Parser', category: 'ATS-first',
    description: 'Zero-frills standard parser layout tuned for enterprise ATS portals.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.2, marginMm: 16,
    accent: '#1F2937', nameAlign: 'left', nameSizePt: 21, headingStyle: 'uppercase',
    headerRule: 'none', headlineStyle: 'regular', contactLayout: 'inline', sectionGapPt: 9,
    datePlacement: 'right', photoAlign: 'left', order: 'chronological', previewStyle: 'compact',
  },
  {
    id: 'greenhouse-standard', name: 'Greenhouse Standard', category: 'ATS-first',
    description: 'Clean top-to-bottom hierarchy with plain bold headings and inline contact.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.22, marginMm: 16,
    accent: '#264653', nameAlign: 'left', nameSizePt: 22, headingStyle: 'bold',
    headerRule: 'bottom', headlineStyle: 'regular', contactLayout: 'inline', sectionGapPt: 9,
    datePlacement: 'right', photoAlign: 'left', order: 'impact', previewStyle: 'compact',
  },
  {
    id: 'federal-resume', name: 'Public Sector', category: 'ATS-first',
    description: 'Detailed chronological format with stacked contact block and dates below titles.',
    fontFamily: 'Times-Roman', baseSizePt: 10.5, lineHeight: 1.24, marginMm: 18,
    accent: '#2B2D42', nameAlign: 'left', nameSizePt: 22, headingStyle: 'uppercase-rule',
    headerRule: 'none', headlineStyle: 'regular', contactLayout: 'stacked', sectionGapPt: 10,
    datePlacement: 'below', photoAlign: 'left', order: 'chronological', previewStyle: 'plain',
    recommendedTitles: { work: 'Detailed Work History', education: 'Education & Coursework', certificates: 'Clearances & Training' },
  },
  {
    id: 'compact-one-pager', name: 'Dense One-Pager', category: 'ATS-first',
    description: 'Tightest ATS margins and spacing to fit extensive careers onto a single page.',
    fontFamily: 'Helvetica', baseSizePt: 9.5, lineHeight: 1.15, marginMm: 14,
    accent: '#222222', nameAlign: 'left', nameSizePt: 20, headingStyle: 'uppercase-rule',
    headerRule: 'none', headlineStyle: 'muted', contactLayout: 'inline', sectionGapPt: 7,
    datePlacement: 'right', photoAlign: 'left', order: 'technical', previewStyle: 'compact',
  },

  {
    id: 'academic-cv', name: 'Academic Scholar', category: 'Academic',
    description: 'Education, research projects, and honors first in a formal centered serif.',
    fontFamily: 'Times-Roman', baseSizePt: 10.5, lineHeight: 1.3, marginMm: 21,
    accent: '#3C1E26', nameAlign: 'center', nameSizePt: 25, headingStyle: 'uppercase-rule',
    headerRule: 'bottom', headlineStyle: 'italic', contactLayout: 'inline', sectionGapPt: 13,
    datePlacement: 'right', photoAlign: 'left', order: 'academic', previewStyle: 'classic',
    recommendedTitles: { education: 'Academic Background', projects: 'Research & Publications', awards: 'Grants & Honors' },
  },
  {
    id: 'research-fellow', name: 'Research Fellow', category: 'Academic',
    description: 'Left-aligned academic serif highlighting fellowships, teaching, and grants.',
    fontFamily: 'Times-Roman', baseSizePt: 10.5, lineHeight: 1.28, marginMm: 20,
    accent: '#2B3A42', nameAlign: 'left', nameSizePt: 24, headingStyle: 'rule-below',
    headerRule: 'top', headlineStyle: 'regular', contactLayout: 'stacked', sectionGapPt: 12,
    datePlacement: 'below', photoAlign: 'left', order: 'academic', previewStyle: 'classic',
    recommendedTitles: { education: 'Degrees & Fellowships', projects: 'Publications & Talks', work: 'Teaching & Research Appointments' },
  },
  {
    id: 'phd-candidate', name: 'Doctoral Candidate', category: 'Academic',
    description: 'Structured sans-serif academic layout with clear separation for lab and grant work.',
    fontFamily: 'Helvetica', baseSizePt: 10, lineHeight: 1.26, marginMm: 19,
    accent: '#2C4A3E', nameAlign: 'left', nameSizePt: 24, headingStyle: 'bold',
    headerRule: 'framed', headlineStyle: 'italic', contactLayout: 'inline', sectionGapPt: 11,
    datePlacement: 'right', photoAlign: 'left', order: 'academic', previewStyle: 'plain',
    recommendedTitles: { education: 'Doctoral & Prior Degrees', projects: 'Dissertations & Papers', awards: 'Scholarships & Awards' },
  },

  {
    id: 'product-designer', name: 'Product Designer', category: 'Creative',
    description: 'Portfolio-first layout putting shipped case studies and craft skills upfront.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.36, marginMm: 22,
    accent: '#3F2E3E', nameAlign: 'left', nameSizePt: 28, headingStyle: 'rule-below',
    headerRule: 'none', headlineStyle: 'muted', contactLayout: 'inline', sectionGapPt: 15,
    datePlacement: 'right', photoAlign: 'left', order: 'portfolio', previewStyle: 'modern',
    recommendedTitles: { projects: 'Selected Case Studies', work: 'Design Experience', skills: 'Design Craft & Tools' },
  },
  {
    id: 'creative-director', name: 'Creative Director', category: 'Creative',
    description: 'Centered editorial typography with bold name presence and curated portfolio order.',
    fontFamily: 'Times-Roman', baseSizePt: 11, lineHeight: 1.35, marginMm: 22,
    accent: '#4A2C2A', nameAlign: 'center', nameSizePt: 29, headingStyle: 'uppercase',
    headerRule: 'top', headlineStyle: 'italic', contactLayout: 'inline', sectionGapPt: 15,
    datePlacement: 'right', photoAlign: 'left', order: 'portfolio', previewStyle: 'classic',
    recommendedTitles: { projects: 'Campaigns & Exhibitions', work: 'Creative Leadership', awards: 'Industry Recognition' },
  },
  {
    id: 'marketing-growth', name: 'Growth & Brand', category: 'Creative',
    description: 'Impact-driven layout pairing campaign results with skills and metrics.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.3, marginMm: 19,
    accent: '#5C3D2E', nameAlign: 'left', nameSizePt: 26, headingStyle: 'uppercase-rule',
    headerRule: 'bottom', headlineStyle: 'bold', contactLayout: 'inline', sectionGapPt: 12,
    datePlacement: 'right', photoAlign: 'left', order: 'impact', previewStyle: 'modern',
    recommendedTitles: { summary: 'Brand & Growth Focus', work: 'Campaign Experience', projects: 'Key Launches' },
  },
  {
    id: 'journalist-writer', name: 'Editorial & Media', category: 'Creative',
    description: 'Clean literary serif prioritizing bylines, publications, and editorial roles.',
    fontFamily: 'Times-Roman', baseSizePt: 10.5, lineHeight: 1.32, marginMm: 21,
    accent: '#2B2B2B', nameAlign: 'left', nameSizePt: 26, headingStyle: 'bold',
    headerRule: 'bottom', headlineStyle: 'italic', contactLayout: 'stacked', sectionGapPt: 13,
    datePlacement: 'below', photoAlign: 'left', order: 'portfolio', previewStyle: 'classic',
    recommendedTitles: { projects: 'Selected Publications', work: 'Editorial Roles', awards: 'Press Honors' },
  },

  {
    id: 'graduate-launch', name: 'Graduate Launch', category: 'Entry-Level',
    description: 'Education, capstone projects, and skills placed before early work history.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.28, marginMm: 19,
    accent: '#254E58', nameAlign: 'left', nameSizePt: 24, headingStyle: 'rule-below',
    headerRule: 'top', headlineStyle: 'regular', contactLayout: 'inline', sectionGapPt: 11,
    datePlacement: 'right', photoAlign: 'left', order: 'graduate', previewStyle: 'modern',
    recommendedTitles: { education: 'Education & Honors', projects: 'Academic Projects', work: 'Internships & Experience' },
  },
  {
    id: 'internship-starter', name: 'Internship Starter', category: 'Entry-Level',
    description: 'Highlights coursework, projects, volunteer leadership, and technical skills.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.28, marginMm: 18,
    accent: '#2E5A44', nameAlign: 'center', nameSizePt: 24, headingStyle: 'uppercase-rule',
    headerRule: 'none', headlineStyle: 'muted', contactLayout: 'inline', sectionGapPt: 11,
    datePlacement: 'below', photoAlign: 'left', order: 'graduate', previewStyle: 'plain',
    recommendedTitles: { education: 'University & Coursework', projects: 'Hands-On Projects', volunteer: 'Campus & Volunteer Leadership' },
  },
  {
    id: 'career-pivot', name: 'Career Pivot', category: 'Entry-Level',
    description: 'Leads with transferable skills, certifications, and recent projects before past roles.',
    fontFamily: 'Helvetica', baseSizePt: 10.5, lineHeight: 1.28, marginMm: 18,
    accent: '#3B4252', nameAlign: 'left', nameSizePt: 25, headingStyle: 'bold',
    headerRule: 'framed', headlineStyle: 'bold', contactLayout: 'inline', sectionGapPt: 12,
    datePlacement: 'right', photoAlign: 'left', order: 'impact', previewStyle: 'plain',
    recommendedTitles: { summary: 'Transition Summary', skills: 'Transferable Skills', projects: 'Recent Applied Projects' },
  },
] as const satisfies readonly TemplateDefinition[]

export type TemplateId = typeof definitions[number]['id']
export type TemplateTokens = TemplateDefinition & { id: TemplateId }

export const templates: TemplateTokens[] = definitions as unknown as TemplateTokens[]
export const templateIds = templates.map((template) => template.id) as [TemplateId, ...TemplateId[]]
export const templateCategories: TemplateCategory[] = [...new Set(templates.map((template) => template.category))]

type RgbColor = { red: number; green: number; blue: number }

function parseRgbChannel(value: string) {
  const trimmed = value.trim()
  if (trimmed.endsWith('%')) {
    const percentage = Number.parseFloat(trimmed)
    return Number.isFinite(percentage) && percentage >= 0 && percentage <= 100 ? Math.round((percentage / 100) * 255) : null
  }
  const channel = Number(trimmed)
  return Number.isFinite(channel) && channel >= 0 && channel <= 255 ? Math.round(channel) : null
}

function parseHue(value: string) {
  const trimmed = value.trim().toLowerCase()
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:deg|turn|rad)?$/u.test(trimmed)) return null
  const number = Number.parseFloat(trimmed)
  if (!Number.isFinite(number)) return null
  const degrees = trimmed.endsWith('turn') ? number * 360 : trimmed.endsWith('rad') ? number * (180 / Math.PI) : number
  return ((degrees % 360) + 360) % 360
}

function parsePercentage(value: string) {
  const trimmed = value.trim()
  if (!trimmed.endsWith('%')) return null
  const percentage = Number.parseFloat(trimmed)
  return Number.isFinite(percentage) && percentage >= 0 && percentage <= 100 ? percentage / 100 : null
}

/** Parses the opaque CSS formats used by Coloris when its format toggle is enabled. */
export function parseResumeColor(value: string): RgbColor | null {
  const trimmed = value.trim()
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/iu.exec(trimmed)
  if (hex) {
    const digits = hex[1]!.length === 3 ? [...hex[1]!].map((digit) => digit + digit).join('') : hex[1]!
    return {
      red: Number.parseInt(digits.slice(0, 2), 16),
      green: Number.parseInt(digits.slice(2, 4), 16),
      blue: Number.parseInt(digits.slice(4, 6), 16),
    }
  }

  const rgb = /^rgb\((.*)\)$/iu.exec(trimmed)
  if (rgb) {
    const values = rgb[1]!.split(/\s*,\s*|\s+/u).filter(Boolean)
    if (values.length !== 3) return null
    const [red, green, blue] = values.map(parseRgbChannel)
    return red === null || green === null || blue === null ? null : { red, green, blue }
  }

  const hsl = /^hsl\((.*)\)$/iu.exec(trimmed)
  if (!hsl) return null
  const values = hsl[1]!.split(/\s*,\s*|\s+/u).filter(Boolean)
  if (values.length !== 3) return null
  const hue = parseHue(values[0]!)
  const saturation = parsePercentage(values[1]!)
  const lightness = parsePercentage(values[2]!)
  if (hue === null || saturation === null || lightness === null) return null
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const secondary = chroma * (1 - Math.abs(((hue / 60) % 2) - 1))
  const offset = lightness - chroma / 2
  const channels = hue < 60 ? [chroma, secondary, 0] : hue < 120 ? [secondary, chroma, 0] : hue < 180 ? [0, chroma, secondary] : hue < 240 ? [0, secondary, chroma] : hue < 300 ? [secondary, 0, chroma] : [chroma, 0, secondary]
  return { red: Math.round((channels[0]! + offset) * 255), green: Math.round((channels[1]! + offset) * 255), blue: Math.round((channels[2]! + offset) * 255) }
}

export function isResumeColor(value: string) {
  return parseResumeColor(value) !== null
}

function toHex({ red, green, blue }: RgbColor) {
  return `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

export function getTemplate(id: string) {
  return templates.find((template) => template.id === id) ?? templates[0]!
}

export function getTemplateOrder(id: string): string[] {
  const order = getTemplate(id).order
  if (order === 'executive') return ['summary', 'work', 'education', 'skills', 'certificates', 'projects', 'languages', 'volunteer', 'awards']
  if (order === 'modern') return ['summary', 'work', 'projects', 'skills', 'education', 'certificates', 'languages', 'volunteer', 'awards']
  if (order === 'professional') return ['summary', 'work', 'education', 'skills', 'projects', 'certificates', 'languages', 'volunteer', 'awards']
  if (order === 'technical') return ['skills', 'work', 'projects', 'education', 'summary', 'certificates', 'languages', 'volunteer', 'awards']
  if (order === 'academic') return ['education', 'projects', 'awards', 'certificates', 'work', 'skills', 'summary', 'languages', 'volunteer']
  if (order === 'graduate') return ['education', 'projects', 'skills', 'summary', 'work', 'volunteer', 'certificates', 'languages', 'awards']
  if (order === 'impact') return ['summary', 'skills', 'work', 'projects', 'certificates', 'education', 'languages', 'volunteer', 'awards']
  if (order === 'chronological') return ['work', 'education', 'skills', 'summary', 'certificates', 'projects', 'languages', 'volunteer', 'awards']
  if (order === 'cert-first') return ['summary', 'certificates', 'skills', 'work', 'education', 'projects', 'languages', 'volunteer', 'awards']
  return ['projects', 'skills', 'work', 'summary', 'education', 'certificates', 'languages', 'volunteer', 'awards']
}

export function readableAccent(color: string) {
  const normalized = toHex(parseResumeColor(color) ?? parseResumeColor('#26364B')!)
  const toRgb = (hex: string) => hex.slice(1).match(/.{2}/gu)!.map((value) => Number.parseInt(value, 16))
  const luminance = (hex: string) => {
    const [red, green, blue] = toRgb(hex).map((value) => value / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!
  }
  const contrast = (color: string) => 1.05 / (luminance(color) + 0.05)
  if (contrast(normalized) >= 4.5) return normalized
  const [red, green, blue] = toRgb(normalized)
  for (let step = 1; step <= 20; step += 1) {
    const factor = 1 - step * 0.05
    const candidate = `#${[red, green, blue].map((channel) => Math.round(channel * factor).toString(16).padStart(2, '0')).join('')}`
    if (contrast(candidate) >= 4.5) return candidate
  }
  return '#333333'
}

export function getResumeAccent(templateId: string, customColor = '') {
  return readableAccent(customColor || getTemplate(templateId).accent)
}

export function migrateTemplateId(templateId: unknown): TemplateId {
  if (typeof templateId === 'string' && templateIds.includes(templateId as TemplateId)) return templateId as TemplateId
  if (templateId === 'classic' || templateId === 'serif-heritage' || templateId === 'executive-brief' || templateId === 'consulting-focus' || templateId === 'legal-formal') return 'executive'
  if (templateId === 'modern' || templateId === 'swiss-modern' || templateId === 'ocean-blue' || templateId === 'evergreen' || templateId === 'terracotta' || templateId === 'plum-editorial' || templateId === 'modern-left-rule' || templateId === 'editorial-center') return 'modern-minimal'
  if (templateId === 'student' || templateId === 'career-pivot') return 'professional'
  if (templateId === 'compact' || templateId === 'compact-impact' || templateId === 'plain' || templateId === 'technical-plain' || templateId === 'engineering-detail' || templateId === 'charcoal-minimal' || templateId === 'international-simple') return 'technical-ats'
  return 'professional'
}
