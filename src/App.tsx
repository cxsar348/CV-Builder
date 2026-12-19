import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ChangeEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { del, get, set } from 'idb-keyval'
import Coloris from '@melloware/coloris'
import {
  ArrowDown, ArrowDownToLine, ArrowUp, Award, Briefcase, Calendar, Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, CircleHelp, ClipboardCopy, Code2, Copy,
  FileCode2, FileDown, FileJson, FileText, FileUp, FolderOpen, GraduationCap, GripVertical, Heart, History, ImagePlus, Keyboard, Layers, Languages, Minimize2, Maximize2, Minus, Moon, Palette, Pencil, Plus, Printer, QrCode, RotateCcw, RotateCw, Search, ShieldCheck, Sparkles, Sun, Trash2, Trophy, User, Wand2, X,
} from 'lucide-react'
import { atsRuleHelp, getSkillRecommendations, lintResume, type AtsCheck, type SkillRecommendation } from './ats/lint'
import { createEmptyResume, createEntry, createId, createSampleResume, languageProficiencyLevels, migrateResumeInput, ResumeSchema, sanitizeText, sectionLabels, type ResumeData, type ResumeEntry, type SectionKey, type SkillCategory } from './data/model'
import { computeResumeStats, createResumeHtml, createResumeMarkdown, polishResume } from './data/resumeTools'
import { getSkillSuggestions } from './data/skillSuggestions'
import { emailValidationError, normalizeHttpUrl, normalizePhone, phoneValidationError, urlValidationError } from './data/validation'
import { blobToDataUrl, dataUrlToBlob, generateQrDataUrl, isSafePhotoDataUrl, processCornerImage, processProfilePhoto } from './photo/profilePhoto'
import type { CornerImagePosition } from './pdf/document'
import { useResumeStore } from './store/resumeStore'
import { getResumeAccent, getTemplate, getTemplateOrder, isResumeColor, templateCategories, templates, type TemplateId } from './templates/registry'
import { formatMonth } from './data/cvText'
import { getUiLocale, uiText, type UiLocale } from './data/uiText'

const STORAGE_KEY = 'cv-builder-resume-v1'
const PHOTO_STORAGE_KEY = 'cv-builder-profile-photo-v1'
const SECONDARY_IMAGE_STORAGE_KEY = 'cv-builder-secondary-image-v1'
const SECONDARY_POSITION_KEY = 'cv-builder-secondary-position-v1'
const PROFILES_STORAGE_KEY = 'cv-builder-profiles-v1'
const ACTIVE_PROFILE_KEY = 'cv-builder-active-profile-v1'
const SNAPSHOTS_STORAGE_KEY = 'cv-builder-snapshots-v1'
const UI_LOCALE_KEY = 'cv-builder-ui-locale'
const THEME_STORAGE_KEY = 'cv-builder-theme'
const supportedCategories: SectionKey[] = ['summary', 'work', 'education', 'skills', 'certificates', 'projects', 'languages', 'volunteer', 'awards']
let colorisBoundInput: HTMLInputElement | null = null
let colorisInitialized = false

type ResumeProfile = {
  id: string
  name: string
  updatedAt: number
  resume: ResumeData
  photoDataUrl: string
  secondaryImageDataUrl: string
  secondaryImagePosition: CornerImagePosition
}

type ResumeSnapshot = {
  id: string
  label: string
  createdAt: number
  resume: ResumeData
  photoDataUrl: string
  secondaryImageDataUrl: string
  secondaryImagePosition: CornerImagePosition
}

type SaveStatusKey = 'loading' | 'saving' | 'saved' | 'error' | 'imported'

type ModalState =
  | { kind: 'confirm'; title: string; message: string; confirmLabel: string; danger?: boolean; onConfirm: () => void }
  | { kind: 'prompt'; title: string; message?: string; label: string; initialValue: string; placeholder?: string; confirmLabel: string; onSubmit: (value: string) => void }
  | { kind: 'shortcuts' }

function translateLabel(data: ResumeData, key: string, uiLocale: UiLocale) {
  if (key.startsWith('custom:')) return data.customSections.find((section) => section.id === key.slice(7))?.title || (uiLocale === 'es' ? 'Sección personalizada' : 'Custom section')
  const customTitle = data.meta.sectionTitles?.[key]?.trim()
  if (customTitle) return customTitle
  return sectionLabels[key as SectionKey]?.[uiLocale] ?? key
}

function sanitizeImported(value: unknown): unknown {
  if (typeof value === 'string') return sanitizeText(value)
  if (Array.isArray(value)) return value.map(sanitizeImported)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, sanitizeImported(child)]))
  }
  return value
}

function cleanSymbols(data: ResumeData): ResumeData {
  const strip = (value: unknown): unknown => {
    if (typeof value === 'string') return value.replace(/[→✓✔☑☒✅☐➡️🔹🔸⭐]/gu, ' ').replace(/\s{2,}/gu, ' ').trim()
    if (Array.isArray(value)) return value.map(strip)
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, strip(child)]))
    return value
  }
  return strip(data) as ResumeData
}

function fileBaseName(name: string) {
  const normalized = name.normalize('NFKD').replace(/\p{Diacritic}/gu, '').trim()
  const firstLast = normalized.split(/\s+/u).filter(Boolean).join('_').replace(/[^\w.-]/gu, '') || 'CV'
  return `${firstLast}_CV`
}

function sanitizeCustomFileBase(raw: string, fallback: string) {
  const cleaned = raw.normalize('NFKD').replace(/\p{Diacritic}/gu, '').trim().replace(/\s+/gu, '_').replace(/[^\w.-]/gu, '')
  return cleaned || fallback
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = window.document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function IconButton({ label, children, onClick, disabled = false, className = '' }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean; className?: string }) {
  return <button className={`icon-button ${className}`} type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}>{children}</button>
}

function AppModal({ state, locale, onClose }: { state: ModalState; locale: UiLocale; onClose: () => void }) {
  const [draft, setDraft] = useState(state.kind === 'prompt' ? state.initialValue : '')
  const inputRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const copy = uiText[locale].modal

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    if (state.kind === 'prompt') requestAnimationFrame(() => { inputRef.current?.focus(); inputRef.current?.select() })
    else requestAnimationFrame(() => confirmRef.current?.focus())
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose, state.kind])

  if (state.kind === 'shortcuts') {
    const shortcuts = uiText[locale].shortcuts
    return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="app-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="app-modal__head">
          <h2 id="modal-title">{shortcuts.title}</h2>
          <IconButton label={copy.close} onClick={onClose}><X size={16} /></IconButton>
        </div>
        <ul className="shortcuts-list">
          {shortcuts.items.map((item) => <li key={item.keys}><kbd>{item.keys}</kbd><span>{item.desc}</span></li>)}
        </ul>
        <div className="app-modal__actions">
          <button ref={confirmRef} type="button" className="button button--subtle" onClick={onClose}>{copy.close}</button>
        </div>
      </section>
    </div>
  }

  if (state.kind === 'prompt') {
    return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <form className="app-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onSubmit={(event) => {
        event.preventDefault()
        const cleaned = draft.trim()
        if (!cleaned) return
        onClose()
        state.onSubmit(cleaned)
      }}>
        <div className="app-modal__head">
          <h2 id="modal-title">{state.title}</h2>
          <IconButton label={copy.close} onClick={onClose}><X size={16} /></IconButton>
        </div>
        {state.message && <p className="app-modal__message">{state.message}</p>}
        <div className="field">
          <label htmlFor="app-modal-input">{state.label}</label>
          <input ref={inputRef} id="app-modal-input" type="text" value={draft} placeholder={state.placeholder} onChange={(event) => setDraft(event.currentTarget.value)} />
        </div>
        <div className="app-modal__actions">
          <button type="button" className="button button--subtle" onClick={onClose}>{copy.cancel}</button>
          <button type="submit" className="button button--primary" disabled={!draft.trim()}>{state.confirmLabel}</button>
        </div>
      </form>
    </div>
  }

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="app-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="app-modal__head">
        <h2 id="modal-title">{state.title}</h2>
        <IconButton label={copy.close} onClick={onClose}><X size={16} /></IconButton>
      </div>
      <p className="app-modal__message">{state.message}</p>
      <div className="app-modal__actions">
        <button type="button" className="button button--subtle" onClick={onClose}>{copy.cancel}</button>
        <button ref={confirmRef} type="button" className={`button ${state.danger ? 'button--primary' : 'button--subtle'}`} onClick={() => { onClose(); state.onConfirm() }}>{state.confirmLabel}</button>
      </div>
    </section>
  </div>
}

function CommandPaletteModal({
  locale,
  commands,
  onClose,
}: {
  locale: UiLocale
  commands: { id: string; label: string; run: () => void }[]
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const copy = uiText[locale].commandPalette

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    requestAnimationFrame(() => inputRef.current?.focus())
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const filtered = commands.filter((cmd) => !query.trim() || cmd.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="app-modal command-palette" role="dialog" aria-modal="true" aria-label={uiText[locale].topbar.commandPalette}>
      <div className="command-palette__search">
        <Search size={16} aria-hidden="true" />
        <input ref={inputRef} type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder={copy.placeholder} onKeyDown={(event) => {
          if (event.key === 'Enter' && filtered[0]) {
            event.preventDefault()
            onClose()
            filtered[0].run()
          }
        }} />
        <IconButton label={uiText[locale].modal.close} onClick={onClose}><X size={15} /></IconButton>
      </div>
      <ul className="command-palette__list">
        {filtered.map((cmd) => <li key={cmd.id}>
          <button type="button" onClick={() => { onClose(); cmd.run() }}>{cmd.label}</button>
        </li>)}
        {filtered.length === 0 && <li className="command-palette__empty">{copy.empty}</li>}
      </ul>
    </section>
  </div>
}

function SnapshotsModal({
  locale,
  snapshots,
  onSaveNow,
  onRestore,
  onDelete,
  onClose,
}: {
  locale: UiLocale
  snapshots: ResumeSnapshot[]
  onSaveNow: () => void
  onRestore: (snapshot: ResumeSnapshot) => void
  onDelete: (id: string) => void
  onClose: () => void
}) {
  const copy = uiText[locale].snapshots
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="app-modal import-modal" role="dialog" aria-modal="true" aria-labelledby="snapshots-title">
      <div className="app-modal__head">
        <div>
          <p className="eyebrow-small">HISTORY</p>
          <h2 id="snapshots-title">{copy.title}</h2>
        </div>
        <IconButton label={uiText[locale].modal.close} onClick={onClose}><X size={16} /></IconButton>
      </div>
      <p className="app-modal__message">{copy.subtitle}</p>
      <div>
        <button type="button" className="button button--primary" onClick={onSaveNow}><History size={14} /> {copy.saveNow}</button>
      </div>
      {snapshots.length === 0
        ? <p className="health-empty">{copy.empty}</p>
        : <ul className="snapshots-list">
          {snapshots.map((snap) => <li className="snapshot-item" key={snap.id}>
            <div>
              <strong>{snap.label}</strong>
              <small>{snap.resume.basics.name.trim() || uiText[locale].untitled} · {new Date(snap.createdAt).toLocaleString(locale === 'es' ? 'es-ES' : 'en-US', { dateStyle: 'short', timeStyle: 'short' })}</small>
            </div>
            <div className="snapshot-item__actions">
              <button type="button" className="button button--subtle button--tiny" onClick={() => { onRestore(snap); onClose() }}>{copy.restore}</button>
              <IconButton label={uiText[locale].modal.delete} onClick={() => onDelete(snap.id)} className="icon-button--quiet"><Trash2 size={14} /></IconButton>
            </div>
          </li>)}
        </ul>}
    </section>
  </div>
}

function TextField({ label, value, onChange, placeholder, type = 'text', required = false, hint, className = '', validate, onValidBlur, autoComplete, inputMode }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; type?: string; required?: boolean; hint?: string; className?: string;
  validate?: (value: string) => string; onValidBlur?: (value: string) => void; autoComplete?: string; inputMode?: 'text' | 'email' | 'tel' | 'url'
}) {
  const id = useId()
  const [error, setError] = useState('')
  return <div className={`field ${className}`}>
    <label htmlFor={id}>{label}{required && <span className="required-mark"> *</span>}</label>
    <input id={id} type={type} value={value} placeholder={placeholder} required={required} autoComplete={autoComplete} inputMode={inputMode} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} onChange={(event) => onChange(sanitizeText(event.currentTarget.value))} onBlur={(event) => {
      const message = validate?.(event.currentTarget.value) ?? ''
      setError(message)
      if (!message) onValidBlur?.(event.currentTarget.value)
    }} />
    {error && <small className="field-error" id={`${id}-error`} role="alert">{error}</small>}
    {hint && <small id={`${id}-hint`}>{hint}</small>}
  </div>
}

function TextArea({ label, value, onChange, placeholder, rows = 3, hint, badge }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; rows?: number; hint?: string; badge?: { text: string; ok: boolean }
}) {
  const id = useId()
  return <div className="field">
    <div className="field__label-row">
      <label htmlFor={id}>{label}</label>
      {badge && <span className={`sweet-badge ${badge.ok ? 'is-ok' : ''}`}>{badge.text}</span>}
    </div>
    <textarea id={id} value={value} placeholder={placeholder} rows={rows} onChange={(event) => onChange(sanitizeText(event.currentTarget.value))} />
    {hint && <small>{hint}</small>}
  </div>
}

function MonthField({ label, value, onChange, locale, disabled = false }: { label: string; value: string; onChange: (value: string) => void; locale: UiLocale; disabled?: boolean }) {
  const id = useId()
  const dialogId = `${id}-month-picker`
  const copy = uiText[locale].datePicker
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(() => Number(value.slice(0, 4)) || new Date().getFullYear())
  const [position, setPosition] = useState<CSSProperties>({})
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const activeMonth = useRef<HTMLButtonElement>(null)
  const months = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat(locale === 'es' ? 'es-ES' : 'en-US', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, index, 1))))

  useLayoutEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const anchor = trigger.current?.getBoundingClientRect()
      const popup = panel.current?.getBoundingClientRect()
      if (!anchor || !popup) return
      const margin = 12
      const width = Math.min(popup.width || 288, window.innerWidth - margin * 2)
      const height = popup.height
      const below = window.innerHeight - anchor.bottom - margin
      const above = anchor.top - margin
      const top = below >= height || below >= above ? anchor.bottom + 8 : Math.max(margin, anchor.top - height - 8)
      const left = Math.max(margin, Math.min(anchor.left, window.innerWidth - width - margin))
      setPosition({ position: 'fixed', top, left, width, zIndex: 1001 })
    }
    updatePosition()
    const closeOutside = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && !trigger.current?.contains(target) && !panel.current?.contains(target)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    activeMonth.current?.focus()
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  function chooseMonth(monthIndex: number) {
    onChange(`${year}-${String(monthIndex + 1).padStart(2, '0')}`)
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }

  return <div className="field field--month">
    <label id={`${id}-label`} htmlFor={id}>{label}</label>
    <button ref={trigger} id={id} className="month-picker-trigger" type="button" disabled={disabled} aria-haspopup="dialog" aria-expanded={open} aria-controls={dialogId} onClick={() => {
      setYear(Number(value.slice(0, 4)) || new Date().getFullYear())
      setOpen((current) => !current)
    }}>
      <span>{value ? formatMonth(value, locale) : copy.chooseMonth}</span>
      <span className="month-picker-trigger__icon" aria-hidden="true"><Calendar size={15} /></span>
    </button>
    {open && createPortal(<div ref={panel} className="month-picker" id={dialogId} role="dialog" aria-labelledby={`${id}-label`} style={position}>
      <div className="month-picker__header">
        <button type="button" aria-label={copy.previousYear} onClick={() => setYear((current) => current - 1)}><ChevronLeft size={16} /></button>
        <strong aria-live="polite">{year}</strong>
        <button type="button" aria-label={copy.nextYear} onClick={() => setYear((current) => current + 1)}><ChevronRight size={16} /></button>
      </div>
      <div className="month-picker__grid">
        {months.map((month, index) => {
          const selected = value === `${year}-${String(index + 1).padStart(2, '0')}`
          const focusCurrent = !value && year === new Date().getFullYear() && index === new Date().getMonth()
          return <button key={month} ref={selected || focusCurrent ? activeMonth : undefined} type="button" className={selected ? 'is-selected' : ''} aria-label={copy.selectMonth(month, year)} aria-pressed={selected} onClick={() => chooseMonth(index)}>{month}</button>
        })}
      </div>
    </div>, document.body)}
  </div>
}

function AccentColorPicker({ value, locale, onChange }: { value: string; locale: UiLocale; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  const onChangeRef = useRef(onChange)
  const copy = uiText[locale].colorPicker
  onChangeRef.current = onChange

  useEffect(() => {
    setDraft(value)
    setError('')
  }, [value])

  useEffect(() => {
    const input = document.getElementById('accent-color')
    if (!(input instanceof HTMLInputElement) || colorisBoundInput === input) return
    if (!colorisInitialized) {
      Coloris.init()
      colorisInitialized = true
    }
    colorisBoundInput = input
    Coloris({
      el: input,
      parent: document.body,
      theme: 'polaroid',
      themeMode: 'auto',
      formatToggle: true,
      alpha: false,
      wrap: false,
      margin: 8,
      onChange: (color, inputEl) => {
        if (inputEl && inputEl !== input) return
        setDraft(color)
        if (isResumeColor(color)) {
          setError('')
          onChangeRef.current(color)
        }
      },
    })
  }, [])

  return <div className="appearance-color__control">
    <input id="accent-color" className="resume-color-input" type="text" value={draft} aria-label={uiText[locale].templates.mainColor} aria-invalid={error ? true : undefined} aria-describedby={error ? 'accent-color-error' : 'accent-color-hint'} onChange={(event) => {
      const next = event.currentTarget.value
      setDraft(next)
      if (isResumeColor(next)) {
        setError('')
        onChange(next)
      }
    }} onBlur={() => setError(isResumeColor(draft) ? '' : copy.invalidColor)} />
    <span className="appearance-color__preview" aria-hidden="true" style={{ backgroundColor: isResumeColor(draft) ? draft : '#26364B' }} />
    {error && <small className="field-error" id="accent-color-error" role="alert">{error}</small>}
  </div>
}

function BulletEditor({ bullets, onChange, label, locale, cvLanguage = 'en', showSweetSpot = false }: {
  bullets: string[]; onChange: (next: string[]) => void; label?: string; locale: UiLocale; cvLanguage?: 'en' | 'es'; showSweetSpot?: boolean
}) {
  const current = bullets.length ? bullets : ['']
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [showVerbs, setShowVerbs] = useState(false)
  const f = uiText[locale].fields
  const verbs = uiText[cvLanguage].verbs
  const filledCount = current.filter((b) => b.trim()).length
  const effectiveLabel = label ?? f.impactBullets

  const updateBullet = (index: number, value: string) => onChange(current.map((bullet, bulletIndex) => bulletIndex === index ? sanitizeText(value) : bullet))
  const moveBullet = (from: number, to: number) => {
    if (to < 0 || to >= current.length || from === to) return
    const next = [...current]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved!)
    onChange(next)
  }
  const insertVerb = (verb: string) => {
    const emptyIndex = current.findIndex((item) => !item.trim())
    if (emptyIndex >= 0) updateBullet(emptyIndex, `${verb} `)
    else onChange([...current, `${verb} `])
  }

  return <div className="bullet-editor">
    <div className="subsection-heading">
      <span>{effectiveLabel}</span>
      {showSweetSpot
        ? <span className={`sweet-badge ${filledCount >= 3 && filledCount <= 5 ? 'is-ok' : ''}`}>{f.bulletsSweetSpot(filledCount)}</span>
        : <span className="quiet-note">{f.bulletGuide}</span>}
    </div>
    {current.map((bullet, index) => <div
      className={`bullet-row ${dragIndex === index ? 'is-dragging' : ''}`}
      key={index}
      draggable={current.length > 1}
      onDragStart={() => setDragIndex(index)}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        if (dragIndex !== null && dragIndex !== index) moveBullet(dragIndex, index)
        setDragIndex(null)
      }}
      onDragEnd={() => setDragIndex(null)}
    >
      <span className="bullet-dot" aria-hidden="true">•</span>
      <textarea aria-label={`${effectiveLabel} ${index + 1}`} rows={2} value={bullet} placeholder={f.bulletPh} onChange={(event) => updateBullet(index, event.currentTarget.value)} />
      <div className="bullet-row__actions">
        {current.length > 1 && <>
          <IconButton label={`${uiText[locale].editor.moveUp} ${index + 1}`} className="icon-button--quiet" onClick={() => moveBullet(index, index - 1)} disabled={index === 0}><ArrowUp size={12} /></IconButton>
          <IconButton label={`${uiText[locale].editor.moveDown} ${index + 1}`} className="icon-button--quiet" onClick={() => moveBullet(index, index + 1)} disabled={index === current.length - 1}><ArrowDown size={12} /></IconButton>
        </>}
        <IconButton label={`${uiText[locale].modal.delete} ${index + 1}`} className="icon-button--quiet" onClick={() => onChange(current.filter((_, bulletIndex) => bulletIndex !== index))} disabled={current.length === 1}><X size={14} /></IconButton>
      </div>
    </div>)}
    <div className="bullet-editor__actions">
      <button className="text-button" type="button" onClick={() => onChange([...current, ''])}><Plus size={15} /> {f.addBullet}</button>
      <button className="text-button" type="button" aria-expanded={showVerbs} onClick={() => setShowVerbs((value) => !value)}><Sparkles size={14} /> {verbs.toggle}</button>
    </div>
    {showVerbs && <div className="verb-picker">
      <span className="quiet-note">{verbs.hint}</span>
      <div className="verb-chips">
        {verbs.list.map((verb) => <button key={verb} type="button" className="verb-chip" onClick={() => insertVerb(verb)}>{verb}</button>)}
      </div>
    </div>}
  </div>
}

function EntryEditor({ entries, onAdd, onDuplicate, onPatch, onRemove, onMove, onReorder, titleLabel, organizationLabel, addButtonLabel, showGpa = false, showSweetSpot = false, locale, cvLanguage = 'en' }: {
  entries: readonly ResumeEntry[]; onAdd: () => void; onDuplicate: (id: string) => void; onPatch: (id: string, patch: Partial<ResumeEntry>) => void; onRemove: (id: string) => void;
  onMove: (id: string, delta: number) => void; onReorder: (fromIndex: number, toIndex: number) => void;
  titleLabel: string; organizationLabel: string; addButtonLabel: string; showGpa?: boolean; showSweetSpot?: boolean; locale: UiLocale; cvLanguage?: 'en' | 'es'
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const f = uiText[locale].fields
  const ed = uiText[locale].editor
  return <div className="entry-list">
    {entries.map((entry, index) => <article
      className={`entry-card ${dragIndex === index ? 'is-dragging' : ''}`}
      key={entry.id}
      draggable={entries.length > 1}
      onDragStart={(event) => {
        if ((event.target as Element)?.closest('input, textarea, select, button')) {
          event.preventDefault()
          return
        }
        setDragIndex(index)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        if (dragIndex !== null && dragIndex !== index) onReorder(dragIndex, index)
        setDragIndex(null)
      }}
      onDragEnd={() => setDragIndex(null)}
    >
      <div className="entry-card__head">
        <span className="entry-card__title">
          {entries.length > 1 && <span className="drag-handle" aria-hidden="true"><GripVertical size={14} /></span>}
          <span>{entry.title.trim() || `${titleLabel} ${index + 1}`}</span>
        </span>
        <div className="entry-card__actions">
          <IconButton label={ed.duplicateEntry} onClick={() => onDuplicate(entry.id)} className="icon-button--quiet"><Copy size={13} /></IconButton>
          {entries.length > 1 && <>
            <IconButton label={ed.moveUp} onClick={() => onMove(entry.id, -1)} disabled={index === 0} className="icon-button--quiet"><ArrowUp size={13} /></IconButton>
            <IconButton label={ed.moveDown} onClick={() => onMove(entry.id, 1)} disabled={index === entries.length - 1} className="icon-button--quiet"><ArrowDown size={13} /></IconButton>
          </>}
          <IconButton label={ed.removeEntry} onClick={() => onRemove(entry.id)} className="icon-button--quiet"><Trash2 size={14} /></IconButton>
        </div>
      </div>
      <div className="field-grid">
        <TextField label={titleLabel} value={entry.title} onChange={(value) => onPatch(entry.id, { title: value })} placeholder={titleLabel} />
        <TextField label={organizationLabel} value={entry.organization} onChange={(value) => onPatch(entry.id, { organization: value })} placeholder={organizationLabel} />
        <TextField label={f.entryLocation} value={entry.location} onChange={(value) => onPatch(entry.id, { location: value })} placeholder={f.entryLocationPh} />
        {showGpa && <TextField label={f.gpa} value={('gpa' in entry ? entry.gpa : '') as string} onChange={(value) => onPatch(entry.id, { gpa: value } as Partial<ResumeEntry>)} placeholder="3.8 / 4.0" />}
      </div>
      <div className="date-fields">
        <MonthField label={f.startMonth} value={entry.startDate} locale={locale} onChange={(value) => onPatch(entry.id, { startDate: value })} />
        <MonthField label={f.endMonth} value={entry.endDate} locale={locale} disabled={entry.present} onChange={(value) => onPatch(entry.id, { endDate: value })} />
        <label className="checkbox-field"><input type="checkbox" checked={entry.present} onChange={(event) => onPatch(entry.id, { present: event.currentTarget.checked, endDate: event.currentTarget.checked ? '' : entry.endDate })} /> <span>{f.present}</span></label>
      </div>
      <BulletEditor bullets={entry.bullets} onChange={(bullets) => onPatch(entry.id, { bullets })} locale={locale} cvLanguage={cvLanguage} showSweetSpot={showSweetSpot} />
    </article>)}
    <button type="button" className="add-entry-button" onClick={onAdd}><Plus size={16} /> {addButtonLabel}</button>
  </div>
}

function TemplateGallery({ selected, name, accentColor, locale, onSelect }: { selected: TemplateId; name: string; accentColor: string; locale: UiLocale; onSelect: (id: TemplateId) => void }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const copy = uiText[locale].templates
  const visibleTemplates = templates.filter((template) => {
    const matchesCategory = category === 'All' || template.category === category
    const search = query.trim().toLocaleLowerCase()
    return matchesCategory && (!search || `${template.name} ${template.description} ${template.category}`.toLocaleLowerCase().includes(search))
  })

  return <div className="template-gallery">
    <label className="template-search"><span className="visually-hidden">{copy.searchPh(templates.length)}</span><input type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder={copy.searchPh(templates.length)} /></label>
    <div className="template-filters" role="group" aria-label={copy.title}>
      {['All', ...templateCategories].map((item) => <button key={item} type="button" className={category === item ? 'is-active' : ''} aria-pressed={category === item} onClick={() => setCategory(item)}>{item === 'All' ? copy.allFilter : item}</button>)}
    </div>
    <div className="template-grid" role="radiogroup" aria-label={copy.title}>
      {visibleTemplates.map((template) => {
        const sectionLabelsInOrder = getTemplateOrder(template.id).slice(0, 2).map((key) => key === 'work' ? 'EXPERIENCE' : key.toUpperCase())
        const accent = getResumeAccent(template.id, selected === template.id ? accentColor : '')
        const fontFamily = template.fontFamily === 'Times-Roman' ? 'Georgia, serif' : 'Arial, sans-serif'
        return <button type="button" role="radio" aria-checked={selected === template.id} key={template.id} className={`template-card ${selected === template.id ? 'is-selected' : ''}`} onClick={() => onSelect(template.id)}>
          <div className={`template-paper template-paper--${template.previewStyle} template-paper--header-${template.headerRule} template-paper--headline-${template.headlineStyle} template-paper--contact-${template.contactLayout} template-paper--heading-${template.headingStyle}`} aria-hidden="true" style={{ '--template-accent': accent } as CSSProperties}>
            <div className="template-paper__identity">
              <span className="template-paper__name" style={{ color: accent, textAlign: template.nameAlign, fontFamily }}>{name || uiText[locale].fields.fullNamePh}</span>
              <span className="template-paper__headline">{uiText[locale].fields.headlinePh}</span>
              <span className="template-paper__contact">email · phone · location</span>
            </div>
            {sectionLabelsInOrder.map((label) => <span className="template-paper__heading" style={{ color: accent }} key={label}>{label}</span>)}
            <span className="template-paper__line" />
            <span className="template-paper__line template-paper__line--medium" />
            <span className="template-paper__line" />
            <span className="template-paper__line template-paper__line--short" />
          </div>
          <span className="template-card__name">{template.name}</span>
          <span className="template-card__meta">{template.category}</span>
          <span className="template-card__description">{template.description}</span>
          {selected === template.id && <span className="template-card__selected"><Check size={13} /> {copy.selected}</span>}
        </button>
      })}
      {visibleTemplates.length === 0 && <p className="template-empty">{copy.empty}</p>}
    </div>
  </div>
}

function SkillEditor({ skills, categories, locale, onPatch, onRemove, onAddSkill, onAddCategory, onRenameCategory, onMoveCategory, onDeleteCategory }: {
  skills: ResumeData['skills']; categories: SkillCategory[]; locale: UiLocale; onPatch: (id: string, patch: Partial<ResumeData['skills'][number]>) => void; onRemove: (id: string) => void;
  onAddSkill: (name: string, group: string) => void; onAddCategory: (id: string, name: string) => void; onRenameCategory: (id: string, name: string) => void;
  onMoveCategory: (id: string, delta: number) => void; onDeleteCategory: (id: string) => void
}) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const [manualSkill, setManualSkill] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [duplicateError, setDuplicateError] = useState('')
  const f = uiText[locale].fields
  const selected = categories.find((category) => category.id === categoryId) ?? categories[0]
  const visibleSkills = skills.filter((skill) => selected && skill.group.trim().toLocaleLowerCase() === selected.name.trim().toLocaleLowerCase())
  const alreadyAdded = (name: string) => skills.some((skill) => skill.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase())
  const suggestions = selected ? getSkillSuggestions(selected.name, query).slice(0, 18) : []
  const addManual = () => {
    const name = manualSkill.trim()
    if (!name || !selected || alreadyAdded(name)) return
    onAddSkill(name, selected.name)
    setManualSkill('')
  }
  const addCategory = () => {
    const name = newCategory.trim()
    if (!name) return
    if (categories.some((category) => category.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setCategoryError(f.categoryExists)
      return
    }
    const id = createId()
    onAddCategory(id, name)
    setCategoryId(id)
    setNewCategory('')
    setCategoryError('')
  }

  return <div className="skill-editor">
    <p className="section-hint">{f.skillsHint}</p>
    <div className="skill-category-bar">
      <label className="field"><span>{f.skillCategory}</span><select value={selected?.id ?? ''} onChange={(event) => setCategoryId(event.currentTarget.value)}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      {selected && <div className="skill-category-actions" aria-label={f.skillCategory}>
        <IconButton label={uiText[locale].editor.moveUp} onClick={() => onMoveCategory(selected.id, -1)} disabled={categories.indexOf(selected) === 0}><ArrowUp size={14} /></IconButton>
        <IconButton label={uiText[locale].editor.moveDown} onClick={() => onMoveCategory(selected.id, 1)} disabled={categories.indexOf(selected) === categories.length - 1}><ArrowDown size={14} /></IconButton>
        <IconButton label={uiText[locale].modal.delete} onClick={() => onDeleteCategory(selected.id)} disabled={categories.length <= 1}><Trash2 size={14} /></IconButton>
      </div>}
    </div>
    {selected && <TextField label={f.renameCategory} value={selected.name} onChange={(name) => onRenameCategory(selected.id, name)} placeholder={f.categoryNamePh} />}
    <div className="skill-manage-add">
      <TextField label={f.newCategory} value={newCategory} onChange={setNewCategory} placeholder={f.newCategoryPh} />
      <button className="button button--small" type="button" onClick={addCategory} disabled={!newCategory.trim()}><Plus size={14} /> {f.addCategory}</button>
    </div>
    {categoryError && <p className="field-error" role="alert">{categoryError}</p>}
    <div className="skill-search-wrap"><Search size={15} aria-hidden="true" /><input aria-label={f.searchSkills} type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder={`${f.searchSkills}…`} /></div>
    <div className="skill-suggestions" aria-label={f.searchSkills}>
      {suggestions.map((suggestion) => <button type="button" key={suggestion} disabled={alreadyAdded(suggestion)} onClick={() => selected && onAddSkill(suggestion, selected.name)}>{alreadyAdded(suggestion) ? <Check size={13} /> : <Plus size={13} />}{suggestion}</button>)}
      {!suggestions.length && <span className="quiet-note">{f.noSkillSuggestions}</span>}
    </div>
    <div className="skill-manual-add">
      <TextField label={f.addManualSkill(selected?.name ?? '')} value={manualSkill} onChange={setManualSkill} placeholder={f.enterSkillPh} />
      <button className="button button--small" type="button" onClick={addManual} disabled={!manualSkill.trim() || alreadyAdded(manualSkill)}><Plus size={14} /> {f.addSkill}</button>
    </div>
    {duplicateError && <p className="field-error" role="status">{duplicateError}</p>}
    {visibleSkills.length ? <div className="selected-skills"><h3>{f.selectedSkills(selected?.name ?? '', visibleSkills.length)}</h3>{visibleSkills.map((skill) => <div className="skill-row" key={skill.id}>
      <TextField label={f.skillName} value={skill.name} onChange={(value) => {
        const duplicate = value.trim() && skills.some((other) => other.id !== skill.id && other.name.trim().toLocaleLowerCase() === value.trim().toLocaleLowerCase())
        if (duplicate) { setDuplicateError(f.duplicateSkill); return }
        setDuplicateError('')
        onPatch(skill.id, { name: value })
      }} placeholder="Project Management" />
      <TextField label={f.acronym} value={skill.acronym} onChange={(value) => onPatch(skill.id, { acronym: value })} placeholder="PMP" />
      <IconButton label={uiText[locale].modal.delete} onClick={() => onRemove(skill.id)} className="icon-button--quiet"><X size={14} /></IconButton>
    </div>)}</div> : <p className="health-empty">{f.noSkillsInCat}</p>}
  </div>
}

function CertificateEditor({ items, locale, onAdd, onDuplicate, onPatch, onRemove }: {
  items: ResumeData['certificates']; locale: UiLocale; onAdd: () => void; onDuplicate: (id: string) => void; onPatch: (id: string, patch: Partial<ResumeData['certificates'][number]>) => void; onRemove: (id: string) => void
}) {
  const f = uiText[locale].fields
  return <div className="entry-list">
    {items.map((item, index) => <article className="entry-card" key={item.id}>
      <div className="entry-card__head">
        <span>{item.name || `${f.certName} ${index + 1}`}</span>
        <div className="entry-card__actions">
          <IconButton label={uiText[locale].editor.duplicateEntry} onClick={() => onDuplicate(item.id)} className="icon-button--quiet"><Copy size={13} /></IconButton>
          <IconButton label={uiText[locale].editor.removeEntry} onClick={() => onRemove(item.id)} className="icon-button--quiet"><X size={14} /></IconButton>
        </div>
      </div>
      <div className="field-grid">
        <TextField label={f.certName} value={item.name} onChange={(value) => onPatch(item.id, { name: value })} placeholder="Project Management Professional" />
        <TextField label={f.acronym} value={item.acronym} onChange={(value) => onPatch(item.id, { acronym: value })} placeholder="PMP" />
        <TextField label={f.certIssuer} value={item.issuer} onChange={(value) => onPatch(item.id, { issuer: value })} placeholder={f.certIssuer} />
        <MonthField label={f.certDate} value={item.date} locale={locale} onChange={(value) => onPatch(item.id, { date: value })} />
        <TextField label={f.certId} value={item.credential} onChange={(value) => onPatch(item.id, { credential: value })} placeholder="ID" />
        <TextField label={f.certUrl} value={item.url} onChange={(value) => onPatch(item.id, { url: value })} placeholder="example.com/credential" />
      </div>
    </article>)}
    <button type="button" className="add-entry-button" onClick={onAdd}><Plus size={16} /> {f.addCert}</button>
  </div>
}

function LanguageEditor({ items, locale, onAdd, onPatch, onRemove, language }: {
  items: ResumeData['languages']; locale: UiLocale; onAdd: () => void; onPatch: (id: string, patch: Partial<ResumeData['languages'][number]>) => void; onRemove: (id: string) => void; language: ResumeData['meta']['cvLanguage']
}) {
  const f = uiText[locale].fields
  const levels = languageProficiencyLevels
  const localLevel: Record<string, string> = locale === 'es' || language === 'es'
    ? { Native: 'Nativo', Fluent: 'Fluido', Professional: 'Profesional', Intermediate: 'Intermedio', Conversational: 'Conversacional', Basic: 'Básico' }
    : {}
  return <div className="entry-list">
    {items.map((item, index) => <div className="language-row" key={item.id}>
      <TextField label={index === 0 ? f.language : `${f.language} ${index + 1}`} value={item.name} onChange={(value) => onPatch(item.id, { name: value })} placeholder={locale === 'es' ? 'Inglés' : 'Spanish'} />
      <div className="field"><label htmlFor={`language-level-${item.id}`}>{f.proficiency}</label><select id={`language-level-${item.id}`} value={item.level} onChange={(event) => onPatch(item.id, { level: event.currentTarget.value as ResumeData['languages'][number]['level'] })}>{levels.map((level) => <option value={level} key={level}>{localLevel[level] ?? level}</option>)}</select></div>
      <label className="checkbox-field language-include"><input type="checkbox" checked={item.include} onChange={(event) => onPatch(item.id, { include: event.currentTarget.checked })} /><span>{f.includeInCv}</span></label>
      <IconButton label={uiText[locale].modal.delete} onClick={() => onRemove(item.id)} className="icon-button--quiet"><X size={14} /></IconButton>
    </div>)}
    <button type="button" className="add-entry-button" onClick={onAdd}><Plus size={16} /> {f.addLanguage}</button>
  </div>
}

function AwardEditor({ items, locale, onAdd, onDuplicate, onPatch, onRemove }: {
  items: ResumeData['awards']; locale: UiLocale; onAdd: () => void; onDuplicate: (id: string) => void; onPatch: (id: string, patch: Partial<ResumeData['awards'][number]>) => void; onRemove: (id: string) => void
}) {
  const f = uiText[locale].fields
  return <div className="entry-list">
    {items.map((item, index) => <article className="entry-card" key={item.id}>
      <div className="entry-card__head">
        <span>{item.name || `${f.awardName} ${index + 1}`}</span>
        <div className="entry-card__actions">
          <IconButton label={uiText[locale].editor.duplicateEntry} onClick={() => onDuplicate(item.id)} className="icon-button--quiet"><Copy size={13} /></IconButton>
          <IconButton label={uiText[locale].editor.removeEntry} onClick={() => onRemove(item.id)} className="icon-button--quiet"><X size={14} /></IconButton>
        </div>
      </div>
      <div className="field-grid">
        <TextField label={f.awardName} value={item.name} onChange={(value) => onPatch(item.id, { name: value })} placeholder={f.awardName} />
        <TextField label={f.awardIssuer} value={item.issuer} onChange={(value) => onPatch(item.id, { issuer: value })} placeholder={f.organization} />
        <MonthField label={f.awardDate} value={item.date} locale={locale} onChange={(value) => onPatch(item.id, { date: value })} />
      </div>
      <TextArea label={f.awardDetails} value={item.details} onChange={(value) => onPatch(item.id, { details: value })} rows={2} placeholder={f.awardDetailsPh} />
    </article>)}
    <button type="button" className="add-entry-button" onClick={onAdd}><Plus size={16} /> {f.addAward}</button>
  </div>
}

function RuleHelp({ id }: { id: string }) {
  const description = atsRuleHelp[id] ?? (id.startsWith('CAT-SKILL-')
    ? 'Shows how many selected skills are in this category. Suggestions stay separate from your CV until you explicitly add a skill.'
    : id.startsWith('CAT-CUSTOM-')
      ? 'Checks whether this custom section uses a familiar heading and suggests a standard heading when one fits.'
      : 'Explains the purpose of this ATS rule and the CV information it reviews.')
  return <span className="rule-help-wrap">
    <button type="button" className="rule-help" aria-label={`What ${id} checks`} aria-describedby={`rule-help-${id}`}><strong>{id}</strong><CircleHelp size={13} aria-hidden="true" /></button>
    <span className="rule-tooltip" role="tooltip" id={`rule-help-${id}`}>{description}</span>
  </span>
}

function AtsCheckList({ checks, locale, onCleanSymbols, onUseAtsFirst }: { checks: AtsCheck[]; locale: UiLocale; onCleanSymbols: () => void; onUseAtsFirst: () => void }) {
  const copy = uiText[locale].health
  return <ul className="health-list">
    {checks.map((check) => <li className={`health-item health-item--${check.status}`} key={check.id}>
      <div className="health-item__top">
        <span className="health-status-icon">{check.status === 'passed' ? <CircleCheck size={15} /> : check.status === 'warning' ? <CircleAlert size={15} /> : <Sparkles size={15} />}</span>
        <RuleHelp id={check.id} />
        <span className="health-status-label">{check.status === 'passed' ? copy.passed : check.status === 'warning' ? copy.review : copy.suggestion}</span>
      </div>
      <p>{check.message}</p>
      {check.id === 'TYP-2' && check.status !== 'passed' && <button className="health-fix" type="button" onClick={onCleanSymbols}>{copy.cleanSymbols}</button>}
      {check.id === 'DEN-1' && check.status === 'warning' && <button className="health-fix" type="button" onClick={onUseAtsFirst}>{copy.useAtsFirst}</button>}
    </li>)}
  </ul>
}

function AtsHealth({ checks, skills, locale, onCleanSymbols, onUseAtsFirst, onClose }: {
  checks: AtsCheck[]; skills: SkillRecommendation[]; locale: UiLocale; onCleanSymbols: () => void; onUseAtsFirst: () => void; onClose: () => void
}) {
  const [filterMode, setFilterMode] = useState<'all' | 'review'>('all')
  const copy = uiText[locale].health
  const coreChecks = checks.filter((check) => check.group !== 'category')
  const visibleCoreChecks = filterMode === 'review' ? coreChecks.filter((check) => check.status !== 'passed') : coreChecks
  const categoryChecks = checks.filter((check) => check.group === 'category')
  const passed = coreChecks.filter((check) => check.status === 'passed').length
  const suggestions = coreChecks.filter((check) => check.status === 'suggestion').length
  const warnings = coreChecks.filter((check) => check.status === 'warning').length
  const supportedSkills = skills.filter((skill) => skill.status === 'passed').length
  return <aside className="health-panel" id="ats-health" aria-labelledby="health-title">
    <div className="panel-heading">
      <div className="panel-heading__left">
        <div className="panel-heading__icon"><ShieldCheck size={17} /></div>
        <div><h2 id="health-title">{copy.title}</h2><p>{copy.subtitle}</p></div>
      </div>
      <button type="button" className="button button--subtle button--tiny" onClick={onClose}><X size={13} /> {copy.hide}</button>
    </div>
    <div className="health-summary">
      <div><strong>{copy.rulesPassed(passed)}</strong><span> · {copy.suggestionsLabel(suggestions)}{warnings ? ` · ${copy.warningsLabel(warnings)}` : ''}</span></div>
      <div className="health-filter" role="group" aria-label={copy.title}>
        <button type="button" className={filterMode === 'all' ? 'is-active' : ''} aria-pressed={filterMode === 'all'} onClick={() => setFilterMode('all')}>{copy.filterAll}</button>
        <button type="button" className={filterMode === 'review' ? 'is-active' : ''} aria-pressed={filterMode === 'review'} onClick={() => setFilterMode('review')}>{copy.filterReview}</button>
      </div>
    </div>
    {visibleCoreChecks.length > 0
      ? <AtsCheckList checks={visibleCoreChecks} locale={locale} onCleanSymbols={onCleanSymbols} onUseAtsFirst={onUseAtsFirst} />
      : <p className="health-empty">{copy.allPassed}</p>}
    <div className="health-details-group">
      <details className="health-details">
        <summary>{copy.catRecs} <span>{copy.toReview(categoryChecks.filter((check) => check.status !== 'passed').length)}</span></summary>
        <AtsCheckList checks={categoryChecks} locale={locale} onCleanSymbols={onCleanSymbols} onUseAtsFirst={onUseAtsFirst} />
      </details>
      <details className="health-details">
        <summary>{copy.skillEvidence} <span>{copy.supportedCount(supportedSkills, skills.length)}</span></summary>
        {skills.length ? <ul className="skill-recommendations">{skills.map((skill) => <li className={`skill-recommendation skill-recommendation--${skill.status}`} key={skill.id}>
          <div><span className="health-status-icon">{skill.status === 'passed' ? <CircleCheck size={14} /> : <Sparkles size={14} />}</span><strong>{skill.name}</strong><small>{skill.group}</small></div>
          <p>{skill.message}</p>
        </li>)}</ul> : <p className="health-empty">{copy.noSkillsHint}</p>}
      </details>
    </div>
    <p className="health-footnote">{copy.footnote}</p>
  </aside>
}

function ImportCvModal({
  locale,
  busy,
  error,
  onClose,
  onFile,
  onPasteText,
}: {
  locale: UiLocale
  busy: boolean
  error: string
  onClose: () => void
  onFile: (file: File) => void
  onPasteText: (text: string) => void
}) {
  const [tab, setTab] = useState<'file' | 'paste'>('file')
  const [dragging, setDragging] = useState(false)
  const [pasted, setPasted] = useState('')
  const pickerRef = useRef<HTMLInputElement>(null)
  const copy = uiText[locale].importModal

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="app-modal import-modal" role="dialog" aria-modal="true" aria-labelledby="import-modal-title">
      <div className="app-modal__head">
        <div>
          <p className="eyebrow-small">IMPORT</p>
          <h2 id="import-modal-title">{copy.title}</h2>
        </div>
        <IconButton label={uiText[locale].modal.close} onClick={onClose}><X size={16} /></IconButton>
      </div>
      <p className="app-modal__message">{copy.subtitle}</p>
      <div className="import-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'file'} className={tab === 'file' ? 'is-active' : ''} onClick={() => setTab('file')}>{copy.tabFile}</button>
        <button type="button" role="tab" aria-selected={tab === 'paste'} className={tab === 'paste' ? 'is-active' : ''} onClick={() => setTab('paste')}>{copy.tabPaste}</button>
      </div>
      {tab === 'file' ? <div
        className={`import-dropzone ${dragging ? 'is-dragging' : ''}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          const file = event.dataTransfer.files?.[0]
          if (file) onFile(file)
        }}
      >
        <FileUp size={26} aria-hidden="true" />
        <strong>{copy.dropTitle}</strong>
        <span>{copy.dropHint}</span>
        <button type="button" className="button button--primary" disabled={busy} onClick={() => pickerRef.current?.click()}>{copy.browse}</button>
        <input ref={pickerRef} className="visually-hidden" type="file" accept=".pdf,.docx,.json,.txt,application/pdf,application/json,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) onFile(file)
        }} />
      </div> : <div className="import-paste-area">
        <textarea className="import-textarea" rows={7} value={pasted} onChange={(event) => setPasted(event.currentTarget.value)} placeholder={copy.pastePlaceholder} aria-label={copy.tabPaste} />
        <button type="button" className="button button--primary" disabled={busy || !pasted.trim()} onClick={() => onPasteText(pasted)}>{copy.parseButton}</button>
      </div>}
      <p className="import-note">{copy.exactNote}</p>
      {busy && <p className="dialog-status" role="status">{copy.busy}</p>}
      {error && <p className="photo-error" role="alert">{error}</p>}
    </section>
  </div>
}

function ExportDialog({
  busy,
  hasPhoto,
  locale,
  defaultFilename,
  onClose,
  onPdfAts,
  onPdfPhoto,
  onDocxAts,
  onDocxPhoto,
  onMarkdown,
  onHtml,
  onJson,
  checks,
}: {
  busy: boolean; hasPhoto: boolean; locale: UiLocale; defaultFilename: string; onClose: () => void;
  onPdfAts: (baseName: string) => void; onPdfPhoto: (baseName: string) => void;
  onDocxAts: (baseName: string) => void; onDocxPhoto: (baseName: string) => void;
  onMarkdown: (baseName: string) => void; onHtml: (baseName: string) => void; onJson: (baseName: string) => void;
  checks: AtsCheck[]
}) {
  const [customName, setCustomName] = useState(defaultFilename)
  const copy = uiText[locale].exportDialog
  const resolvedBase = sanitizeCustomFileBase(customName, defaultFilename)

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="export-dialog" role="dialog" aria-modal="true" aria-labelledby="export-title">
      <div className="export-dialog__head"><div><p className="eyebrow-small">{copy.eyebrow}</p><h2 id="export-title">{copy.title}</h2></div><IconButton label={uiText[locale].modal.close} onClick={onClose}><X size={17} /></IconButton></div>
      <p className="dialog-lede">{copy.lede}</p>
      <div className="field export-filename-field">
        <label htmlFor="export-filename">{copy.filenameLabel}</label>
        <input id="export-filename" type="text" value={customName} onChange={(event) => setCustomName(event.currentTarget.value)} placeholder={defaultFilename} />
      </div>
      <div className="preflight-card"><div className="preflight-card__title"><ShieldCheck size={16} /> {copy.preflight}</div><div className="preflight-counts"><span><Check size={14} /> {checks.filter((check) => check.status === 'passed').length} {copy.passed}</span><span><Sparkles size={14} /> {checks.filter((check) => check.status !== 'passed').length} {copy.suggestions}</span></div></div>
      <div className="export-options">
        <button type="button" className="export-option" onClick={() => onPdfAts(resolvedBase)} disabled={busy}><span className="export-option__icon"><FileText size={19} /></span><span><strong>{copy.atsPdf}</strong><small>{copy.atsPdfDesc}</small></span><ArrowDownToLine size={16} /></button>
        {hasPhoto && <button type="button" className="export-option" onClick={() => onPdfPhoto(resolvedBase)} disabled={busy}><span className="export-option__icon"><ImagePlus size={19} /></span><span><strong>{copy.photoPdf}</strong><small>{copy.photoPdfDesc}</small></span><ArrowDownToLine size={16} /></button>}
        <button type="button" className="export-option" onClick={() => onDocxAts(resolvedBase)} disabled={busy}><span className="export-option__icon"><FileDown size={19} /></span><span><strong>{copy.atsDocx}</strong><small>{copy.atsDocxDesc}</small></span><ArrowDownToLine size={16} /></button>
        {hasPhoto && <button type="button" className="export-option" onClick={() => onDocxPhoto(resolvedBase)} disabled={busy}><span className="export-option__icon"><ImagePlus size={19} /></span><span><strong>{copy.photoDocx}</strong><small>{copy.photoDocxDesc}</small></span><ArrowDownToLine size={16} /></button>}
        <button type="button" className="export-option" onClick={() => onMarkdown(resolvedBase)}><span className="export-option__icon"><FileCode2 size={19} /></span><span><strong>{copy.markdown}</strong><small>{copy.markdownDesc}</small></span><ArrowDownToLine size={16} /></button>
        <button type="button" className="export-option" onClick={() => onHtml(resolvedBase)}><span className="export-option__icon"><Code2 size={19} /></span><span><strong>{copy.html}</strong><small>{copy.htmlDesc}</small></span><ArrowDownToLine size={16} /></button>
        <button type="button" className="export-option" onClick={() => onJson(resolvedBase)}><span className="export-option__icon"><FileJson size={19} /></span><span><strong>{copy.backupJson}</strong><small>{copy.backupJsonDesc}</small></span><ArrowDownToLine size={16} /></button>
      </div>
      <p className="application-tip"><strong>{copy.tipTitle}</strong> {copy.tipBody}</p>
      {busy && <p className="dialog-status" role="status">{copy.preparing}</p>}
    </section>
  </div>
}

function MediaPanel({
  locale,
  photoDataUrl,
  photoError,
  onPickPhoto,
  onRemovePhoto,
  secondaryImageDataUrl,
  secondaryImagePosition,
  secondaryError,
  qrInput,
  onQrInputChange,
  onGenerateQr,
  onPickSecondary,
  onRemoveSecondary,
  onPositionChange,
  linkedinUrl,
  websiteUrl,
}: {
  locale: UiLocale
  photoDataUrl: string
  photoError: string
  onPickPhoto: () => void
  onRemovePhoto: () => void
  secondaryImageDataUrl: string
  secondaryImagePosition: CornerImagePosition
  secondaryError: string
  qrInput: string
  onQrInputChange: (value: string) => void
  onGenerateQr: (overrideText?: string) => void
  onPickSecondary: () => void
  onRemoveSecondary: () => void
  onPositionChange: (position: CornerImagePosition) => void
  linkedinUrl: string
  websiteUrl: string
}) {
  const copy = uiText[locale].media
  return <div className="media-panel">
    <div className="appearance-photo">
      <div className="photo-preview" aria-label={copy.photoTitle}>
        {photoDataUrl ? <img src={photoDataUrl} alt={copy.photoTitle} /> : <span><ImagePlus size={19} /> Top-left</span>}
      </div>
      <div className="photo-actions">
        <strong className="media-block-title">{copy.photoTitle}</strong>
        <button type="button" className="button button--small" onClick={onPickPhoto}><ImagePlus size={15} /> {photoDataUrl ? copy.changePhoto : copy.addPhoto}</button>
        {photoDataUrl && <button type="button" className="text-button" onClick={onRemovePhoto}>{copy.remove}</button>}
        <p className="section-hint">{copy.photoHint}</p>
        <p className="photo-guidance">{copy.photoGuidance}</p>
        {photoError && <p className="photo-error" role="alert">{photoError}</p>}
      </div>
    </div>

    <div className="appearance-photo corner-media">
      <div className="photo-preview photo-preview--square" aria-label={copy.cornerTitle}>
        {secondaryImageDataUrl ? <img src={secondaryImageDataUrl} alt={copy.cornerTitle} /> : <span><QrCode size={19} /> QR</span>}
      </div>
      <div className="photo-actions">
        <strong className="media-block-title">{copy.cornerTitle}</strong>
        <button type="button" className="button button--small" onClick={onPickSecondary}><ImagePlus size={15} /> {secondaryImageDataUrl ? copy.changeImage : copy.uploadImage}</button>
        {secondaryImageDataUrl && <button type="button" className="text-button" onClick={onRemoveSecondary}>{copy.remove}</button>}
        <div className="qr-generator">
          <div className="qr-input-row">
            <input type="text" value={qrInput} onChange={(event) => onQrInputChange(event.currentTarget.value)} placeholder={copy.qrPlaceholder} aria-label={copy.cornerTitle} />
            <button type="button" className="button button--small" onClick={() => onGenerateQr()}><QrCode size={14} /> {copy.generateQr}</button>
          </div>
          {(linkedinUrl.trim() || websiteUrl.trim()) && <div className="qr-quick-fills">
            {linkedinUrl.trim() && <button type="button" className="text-button" onClick={() => { onQrInputChange(linkedinUrl.trim()); onGenerateQr(linkedinUrl.trim()) }}>{copy.useLinkedIn}</button>}
            {websiteUrl.trim() && <button type="button" className="text-button" onClick={() => { onQrInputChange(websiteUrl.trim()); onGenerateQr(websiteUrl.trim()) }}>{copy.useWebsite}</button>}
          </div>}
        </div>
        <div className="corner-position-toggle" role="group" aria-label={copy.cornerTitle}>
          <span>{copy.cornerLabel}</span>
          <button type="button" className={secondaryImagePosition === 'right' ? 'is-active' : ''} aria-pressed={secondaryImagePosition === 'right'} onClick={() => onPositionChange('right')}>{copy.topRight}</button>
          <button type="button" className={secondaryImagePosition === 'left' ? 'is-active' : ''} aria-pressed={secondaryImagePosition === 'left'} onClick={() => onPositionChange('left')}>{copy.topLeft}</button>
        </div>
        <p className="section-hint">{copy.cornerHint}</p>
        {secondaryError && <p className="photo-error" role="alert">{secondaryError}</p>}
      </div>
    </div>
  </div>
}

export function App() {
  const resume = useResumeStore((state) => state.resume)
  const update = useResumeStore((state) => state.update)
  const replace = useResumeStore((state) => state.replace)
  const hydrate = useResumeStore((state) => state.hydrate)
  const undo = useResumeStore((state) => state.undo)
  const redo = useResumeStore((state) => state.redo)
  const pastCount = useResumeStore((state) => state.past.length)
  const futureCount = useResumeStore((state) => state.future.length)
  const hydrated = useResumeStore((state) => state.hydrated)
  const [saveStatus, setSaveStatus] = useState<SaveStatusKey>('loading')
  const [pdfBusy, setPdfBusy] = useState(true)
  const [pdfError, setPdfError] = useState('')
  const [pageCount, setPageCount] = useState(0)
  const [parserText, setParserText] = useState('')
  const [atsView, setAtsView] = useState(false)
  const [showExport, setShowExport] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportMessage, setExportMessage] = useState('')
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit')
  const [activeEditorSection, setActiveEditorSection] = useState('contact')
  const [importError, setImportError] = useState('')
  const [photoDataUrl, setPhotoDataUrl] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [secondaryImageDataUrl, setSecondaryImageDataUrl] = useState('')
  const [secondaryImagePosition, setSecondaryImagePosition] = useState<CornerImagePosition>('right')
  const [secondaryError, setSecondaryError] = useState('')
  const [qrInput, setQrInput] = useState('')
  const [previewWithPhoto, setPreviewWithPhoto] = useState(false)
  const [saveTimestamp, setSaveTimestamp] = useState<number | null>(null)
  const [uiLocale, setUiLocale] = useState<UiLocale>(() => {
    try {
      const saved = window.localStorage.getItem(UI_LOCALE_KEY)
      return saved === 'es' || saved === 'en' ? saved : getUiLocale()
    } catch {
      return getUiLocale()
    }
  })
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
      return saved === 'light' || saved === 'dark' ? saved : 'dark'
    } catch {
      return 'dark'
    }
  })
  const [templateOpen, setTemplateOpen] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [showCommandPalette, setShowCommandPalette] = useState(false)
  const [showSnapshotsModal, setShowSnapshotsModal] = useState(false)
  const [importBusy, setImportBusy] = useState(false)
  const [importModalError, setImportModalError] = useState('')
  const [profiles, setProfiles] = useState<ResumeProfile[]>([])
  const [activeProfileId, setActiveProfileId] = useState('')
  const [snapshots, setSnapshots] = useState<ResumeSnapshot[]>([])
  const [modal, setModal] = useState<ModalState | null>(null)
  const [previewZoom, setPreviewZoom] = useState(1)
  const [copiedText, setCopiedText] = useState(false)
  const [dragSectionKey, setDragSectionKey] = useState<string | null>(null)
  const [dragOverSectionKey, setDragOverSectionKey] = useState<string | null>(null)
  const pdfContainer = useRef<HTMLDivElement>(null)
  const pdfBlob = useRef<Blob | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const secondaryInput = useRef<HTMLInputElement>(null)
  const templateSwitcherRef = useRef<HTMLDivElement>(null)
  const t = uiText[uiLocale]
  const f = t.fields
  const hasAnyMedia = Boolean(photoDataUrl || secondaryImageDataUrl)
  const checks = useMemo(() => lintResume(resume, pdfBusy ? 0 : pageCount, hasAnyMedia), [resume, pdfBusy, pageCount, hasAnyMedia])
  const skillRecommendations = useMemo(() => getSkillRecommendations(resume), [resume])
  const stats = useMemo(() => computeResumeStats(resume), [resume])

  useEffect(() => {
    document.documentElement.lang = uiLocale
    try {
      window.localStorage.setItem(UI_LOCALE_KEY, uiLocale)
    } catch {
      // Ignore storage errors
    }
  }, [uiLocale])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) metaTheme.setAttribute('content', theme === 'light' ? '#FFFFFF' : '#000000')
    if (colorisInitialized) {
      Coloris.setInstance('.resume-color-input', { themeMode: theme })
    }
  }, [theme])

  useEffect(() => {
    if (!templateOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (templateSwitcherRef.current?.contains(target)) return
      if (target instanceof Element && target.closest('.clr-picker')) return
      setTemplateOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTemplateOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [templateOpen])

  useEffect(() => {
    let cancelled = false
    Promise.all([
      get<unknown>(STORAGE_KEY),
      get<unknown>(PHOTO_STORAGE_KEY),
      get<unknown>(SECONDARY_IMAGE_STORAGE_KEY),
      get<unknown>(SECONDARY_POSITION_KEY),
      get<unknown>(PROFILES_STORAGE_KEY),
      get<unknown>(ACTIVE_PROFILE_KEY),
      get<unknown>(SNAPSHOTS_STORAGE_KEY),
    ]).then(async ([stored, storedPhoto, storedSecondary, storedPos, storedProfiles, storedActiveId, storedSnaps]) => {
      if (cancelled) return
      let initialPhoto = ''
      let initialSecondary = ''
      const initialPos: CornerImagePosition = storedPos === 'left' ? 'left' : 'right'
      if (storedPhoto instanceof Blob && storedPhoto.type === 'image/jpeg' && storedPhoto.size <= 150 * 1024) {
        initialPhoto = await blobToDataUrl(storedPhoto)
        setPhotoDataUrl(initialPhoto)
      }
      if (storedSecondary instanceof Blob && storedSecondary.type === 'image/jpeg' && storedSecondary.size <= 150 * 1024) {
        initialSecondary = await blobToDataUrl(storedSecondary)
        setSecondaryImageDataUrl(initialSecondary)
      }
      setSecondaryImagePosition(initialPos)
      if (Array.isArray(storedSnaps)) setSnapshots(storedSnaps as ResumeSnapshot[])

      let initialResume: ResumeData
      if (stored === undefined) {
        initialResume = createSampleResume(window.document.documentElement.lang || 'en')
        hydrate(initialResume)
      } else {
        const result = ResumeSchema.safeParse(migrateResumeInput(stored, window.document.documentElement.lang || 'en'))
        if (result.success) {
          initialResume = result.data
          hydrate(result.data)
        } else {
          initialResume = createEmptyResume(window.document.documentElement.lang || 'en')
          hydrate(initialResume)
          setImportError('Saved CV data did not match the current format. Import a backup or start a new CV.')
        }
      }
      if (Array.isArray(storedProfiles) && storedProfiles.length > 0) {
        const list = storedProfiles as ResumeProfile[]
        setProfiles(list)
        const targetId = typeof storedActiveId === 'string' && list.some((p) => p.id === storedActiveId) ? storedActiveId : list[0]!.id
        setActiveProfileId(targetId)
      } else {
        const defaultId = createId()
        const initialProfile: ResumeProfile = {
          id: defaultId,
          name: initialResume.basics.name.trim() || uiText[getUiLocale()].profiles.defaultName,
          updatedAt: Date.now(),
          resume: initialResume,
          photoDataUrl: initialPhoto,
          secondaryImageDataUrl: initialSecondary,
          secondaryImagePosition: initialPos,
        }
        setProfiles([initialProfile])
        setActiveProfileId(defaultId)
      }
    }).catch(() => {
      if (cancelled) return
      const fallback = createSampleResume(window.document.documentElement.lang || 'en')
      hydrate(fallback)
      const defaultId = createId()
      setProfiles([{ id: defaultId, name: fallback.basics.name || 'Main CV', updatedAt: Date.now(), resume: fallback, photoDataUrl: '', secondaryImageDataUrl: '', secondaryImagePosition: 'right' }])
      setActiveProfileId(defaultId)
      setImportError('Local storage is unavailable in this browser session. Export a JSON backup to keep your changes.')
    })
    return () => { cancelled = true }
  }, [hydrate])

  useEffect(() => {
    if (!hydrated) return
    setSaveStatus('saving')
    const timer = window.setTimeout(() => {
      set(STORAGE_KEY, resume).then(() => {
        setSaveTimestamp(Date.now())
        setSaveStatus('saved')
      }).catch(() => setSaveStatus('error'))
    }, 550)
    return () => window.clearTimeout(timer)
  }, [resume, hydrated])

  useEffect(() => {
    if (!hydrated) return
    try {
      if (!photoDataUrl) {
        void del(PHOTO_STORAGE_KEY).catch(() => setPhotoError('The photo could not be removed from local storage.'))
        return
      }
      void set(PHOTO_STORAGE_KEY, dataUrlToBlob(photoDataUrl)).catch(() => setPhotoError('The photo could not be saved on this device.'))
    } catch {
      setPhotoError('The photo could not be saved on this device.')
    }
  }, [photoDataUrl, hydrated])

  useEffect(() => {
    if (!hydrated) return
    try {
      if (!secondaryImageDataUrl) {
        void del(SECONDARY_IMAGE_STORAGE_KEY).catch(() => setSecondaryError('The corner image could not be removed from local storage.'))
        return
      }
      void set(SECONDARY_IMAGE_STORAGE_KEY, dataUrlToBlob(secondaryImageDataUrl)).catch(() => setSecondaryError('The corner image could not be saved on this device.'))
    } catch {
      setSecondaryError('The corner image could not be saved on this device.')
    }
  }, [secondaryImageDataUrl, hydrated])

  useEffect(() => {
    if (!hydrated) return
    void set(SECONDARY_POSITION_KEY, secondaryImagePosition).catch(() => {})
  }, [secondaryImagePosition, hydrated])

  function captureSnapshot(label: string) {
    const snap: ResumeSnapshot = {
      id: createId(),
      label,
      createdAt: Date.now(),
      resume: structuredClone(resume),
      photoDataUrl,
      secondaryImageDataUrl,
      secondaryImagePosition,
    }
    setSnapshots((current) => {
      const next = [snap, ...current].slice(0, 8)
      void set(SNAPSHOTS_STORAGE_KEY, next).catch(() => {})
      return next
    })
  }

  function restoreSnapshot(snap: ResumeSnapshot) {
    replace(structuredClone(snap.resume))
    setPhotoDataUrl(snap.photoDataUrl)
    setSecondaryImageDataUrl(snap.secondaryImageDataUrl)
    setSecondaryImagePosition(snap.secondaryImagePosition)
    setPreviewWithPhoto(Boolean(snap.photoDataUrl || snap.secondaryImageDataUrl))
    setExportMessage(t.snapshots.restoredToast)
  }

  function deleteSnapshot(id: string) {
    setSnapshots((current) => {
      const next = current.filter((item) => item.id !== id)
      void set(SNAPSHOTS_STORAGE_KEY, next).catch(() => {})
      return next
    })
  }

  function printCurrentPdf() {
    if (!pdfBlob.current) return
    const url = URL.createObjectURL(pdfBlob.current)
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    iframe.src = url
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus()
        iframe.contentWindow?.print()
      } catch {
        window.open(url, '_blank', 'noopener,noreferrer')
      }
      window.setTimeout(() => {
        iframe.remove()
        URL.revokeObjectURL(url)
      }, 2000)
    }
    document.body.append(iframe)
  }

  async function copyPlainText() {
    const text = parserText.trim() || createResumeMarkdown(resume)
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedText(true)
      window.setTimeout(() => setCopiedText(false), 2000)
    } catch {
      setExportMessage('Clipboard access is unavailable in this browser.')
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const inField = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable))
      const mod = event.ctrlKey || event.metaKey

      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setShowCommandPalette((v) => !v)
        return
      }
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault()
        setExportMessage('')
        setShowExport(true)
        return
      }
      if (mod && event.key.toLowerCase() === 'p') {
        if (pdfBlob.current) {
          event.preventDefault()
          printCurrentPdf()
        }
        return
      }
      if (!inField && mod && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
        return
      }
      if (!inField && mod && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        redo()
        return
      }
      if (!inField && !mod && event.key === '?') {
        event.preventDefault()
        setModal({ kind: 'shortcuts' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [undo, redo])

  useEffect(() => {
    if (!hydrated || !activeProfileId) return
    const timer = window.setTimeout(() => {
      setProfiles((current) => {
        const next = current.map((profile) => profile.id === activeProfileId
          ? { ...profile, updatedAt: Date.now(), resume, photoDataUrl, secondaryImageDataUrl, secondaryImagePosition }
          : profile)
        void set(PROFILES_STORAGE_KEY, next).catch(() => {})
        void set(ACTIVE_PROFILE_KEY, activeProfileId).catch(() => {})
        return next
      })
    }, 650)
    return () => window.clearTimeout(timer)
  }, [resume, photoDataUrl, secondaryImageDataUrl, secondaryImagePosition, activeProfileId, hydrated])

  useEffect(() => {
    if (!hydrated || !pdfContainer.current) return
    let cancelled = false
    setPdfBusy(true)
    setPdfError('')
    setPageCount(0)
    setParserText('')
    pdfBlob.current = null
    pdfContainer.current.replaceChildren()
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const [{ createResumePdf }, { renderPdfPreview }] = await Promise.all([
            import('./pdf/generate'),
            import('./pdf/preview'),
          ])
          const blob = await createResumePdf(
            resume,
            previewWithPhoto ? photoDataUrl : '',
            previewWithPhoto ? secondaryImageDataUrl : '',
            secondaryImagePosition,
          )
          if (cancelled || !pdfContainer.current) return
          pdfBlob.current = blob
          const result = await renderPdfPreview(new Uint8Array(await blob.arrayBuffer()), pdfContainer.current)
          if (cancelled) return
          setPageCount(result.pageCount)
          setParserText(result.text)
          setPdfBusy(false)
        } catch (error) {
          if (cancelled) return
          setPdfError(error instanceof Error ? error.message : 'The PDF preview could not be created.')
          setPdfBusy(false)
        }
      })()
    }, 420)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [resume, hydrated, photoDataUrl, secondaryImageDataUrl, secondaryImagePosition, previewWithPhoto])

  const patchResume = (updater: (current: ResumeData) => ResumeData) => update((current) => updater(current))
  const setMeta = <K extends keyof ResumeData['meta']>(key: K, value: ResumeData['meta'][K]) => patchResume((current) => ({ ...current, meta: { ...current.meta, [key]: value } }))

  function selectTemplate(id: TemplateId) {
    const selectedOrder = getTemplateOrder(id)
    const recommendedTitles = Object.fromEntries(
      Object.entries(getTemplate(id).recommendedTitles ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
    )
    patchResume((current) => {
      const customKeys = current.meta.sectionOrder.filter((key) => key.startsWith('custom:'))
      const otherKeys = current.meta.sectionOrder.filter((key) => !selectedOrder.includes(key) && !customKeys.includes(key))
      return {
        ...current,
        meta: {
          ...current.meta,
          templateId: id,
          sectionOrder: [...selectedOrder, ...otherKeys, ...customKeys],
          sectionTitles: recommendedTitles,
        },
      }
    })
  }

  async function importPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setPhotoError('')
    try {
      const processed = await processProfilePhoto(file)
      setPhotoDataUrl(await blobToDataUrl(processed))
      setPreviewWithPhoto(true)
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'The photo could not be prepared.')
    }
  }

  async function importSecondaryImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setSecondaryError('')
    try {
      const processed = await processCornerImage(file)
      setSecondaryImageDataUrl(await blobToDataUrl(processed))
      setPreviewWithPhoto(true)
    } catch (error) {
      setSecondaryError(error instanceof Error ? error.message : 'The corner image could not be prepared.')
    }
  }

  function generateCornerQr(overrideText?: string) {
    const raw = (overrideText ?? qrInput).trim()
    setSecondaryError('')
    try {
      const dataUrl = generateQrDataUrl(raw, 360)
      setSecondaryImageDataUrl(dataUrl)
      setPreviewWithPhoto(true)
    } catch (error) {
      setSecondaryError(error instanceof Error ? error.message : 'The QR code could not be generated.')
    }
  }

  function reorderSection(sectionKey: string, delta: number) {
    patchResume((current) => {
      const order = current.meta.sectionOrder.filter((key) => current.meta.activeSections.includes(key))
      const index = order.indexOf(sectionKey)
      const target = index + delta
      if (index < 0 || target < 0 || target >= order.length) return current
      ;[order[index], order[target]] = [order[target]!, order[index]!]
      return { ...current, meta: { ...current.meta, sectionOrder: [...order, ...current.meta.sectionOrder.filter((key) => !order.includes(key))] } }
    })
  }

  function reorderSectionTo(fromKey: string, toKey: string) {
    if (fromKey === toKey) return
    patchResume((current) => {
      const order = current.meta.sectionOrder.filter((key) => current.meta.activeSections.includes(key))
      const fromIndex = order.indexOf(fromKey)
      const toIndex = order.indexOf(toKey)
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return current
      const [moved] = order.splice(fromIndex, 1)
      order.splice(toIndex, 0, moved!)
      return { ...current, meta: { ...current.meta, sectionOrder: [...order, ...current.meta.sectionOrder.filter((key) => !order.includes(key))] } }
    })
  }

  function reorderCustomSection(id: string, delta: number) {
    patchResume((current) => {
      const customSections = [...current.customSections]
      const index = customSections.findIndex((section) => section.id === id)
      const target = index + delta
      if (index < 0 || target < 0 || target >= customSections.length) return current
      const moving = customSections[index]!
      const swappingWith = customSections[target]!
      ;[customSections[index], customSections[target]] = [swappingWith, moving]

      const sectionOrder = [...current.meta.sectionOrder]
      const keyA = `custom:${moving.id}`
      const keyB = `custom:${swappingWith.id}`
      const orderIndexA = sectionOrder.indexOf(keyA)
      const orderIndexB = sectionOrder.indexOf(keyB)
      if (orderIndexA >= 0 && orderIndexB >= 0) {
        ;[sectionOrder[orderIndexA], sectionOrder[orderIndexB]] = [sectionOrder[orderIndexB]!, sectionOrder[orderIndexA]!]
      }
      return { ...current, customSections, meta: { ...current.meta, sectionOrder } }
    })
  }

  function addCategory(key: string) {
    if (!key) return
    const actualKey = key === 'custom' ? `custom:${createId()}` : key
    patchResume((current) => {
      const customSections = key === 'custom' ? [...current.customSections, { id: actualKey.slice(7), title: '', bullets: [''] }] : current.customSections
      return {
        ...current,
        customSections,
        meta: {
          ...current.meta,
          activeSections: current.meta.activeSections.includes(actualKey) ? current.meta.activeSections : [...current.meta.activeSections, actualKey],
          sectionOrder: current.meta.sectionOrder.includes(actualKey) ? current.meta.sectionOrder : [...current.meta.sectionOrder, actualKey],
        },
      }
    })
    setActiveEditorSection(actualKey)
  }

  function removeCategory(key: string) {
    const hasContent = key === 'summary' ? Boolean(resume.summary.trim())
      : key === 'skills' ? resume.skills.some((skill) => skill.name.trim())
        : key === 'work' ? resume.work.length > 0
          : key === 'education' ? resume.education.length > 0
            : key === 'projects' ? resume.projects.length > 0
              : key === 'certificates' ? resume.certificates.length > 0
                : key === 'languages' ? resume.languages.some((language) => language.name.trim())
                  : key === 'volunteer' ? resume.volunteer.length > 0
                    : key === 'awards' ? resume.awards.length > 0
                      : false
    const doHide = () => {
      patchResume((current) => ({ ...current, meta: { ...current.meta, activeSections: current.meta.activeSections.filter((item) => item !== key) } }))
      if (activeEditorSection === key) setActiveEditorSection('contact')
    }
    if (hasContent) {
      setModal({
        kind: 'confirm',
        title: t.modal.hideTitle(translateLabel(resume, key, uiLocale)),
        message: t.modal.hideMessage,
        confirmLabel: t.editor.hideSection,
        onConfirm: doHide,
      })
      return
    }
    doHide()
  }

  function handlePolishText() {
    const { resume: cleaned, changes } = polishResume(resume)
    if (changes > 0) {
      captureSnapshot(t.snapshots.beforePolish)
      replace(cleaned)
    }
    setExportMessage(t.editor.polishedToast(changes))
  }

  async function handleImportFile(file: File) {
    setImportBusy(true)
    setImportModalError('')
    setImportError('')
    const name = file.name.toLocaleLowerCase()
    try {
      if (name.endsWith('.json') || file.type === 'application/json') {
        const parsed: unknown = JSON.parse(await file.text())
        const parsedObject = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null
        const importedPhoto = parsedObject?.photoDataUrl ?? ''
        const importedSecondary = parsedObject?.secondaryImageDataUrl ?? ''
        const importedPosition: CornerImagePosition = parsedObject?.secondaryImagePosition === 'left' ? 'left' : 'right'
        const resumeJson = parsedObject
          ? Object.fromEntries(Object.entries(parsedObject).filter(([key]) => key !== 'photoDataUrl' && key !== 'secondaryImageDataUrl' && key !== 'secondaryImagePosition'))
          : parsed
        if (importedPhoto && !isSafePhotoDataUrl(importedPhoto)) {
          setImportModalError('The photo in this backup is not a supported processed JPEG.')
          return
        }
        if (importedSecondary && !isSafePhotoDataUrl(importedSecondary)) {
          setImportModalError('The corner image in this backup is not a supported processed JPEG.')
          return
        }
        const result = ResumeSchema.safeParse(migrateResumeInput(sanitizeImported(resumeJson), uiLocale))
        if (!result.success) {
          setImportModalError('This JSON file does not match a supported CV format.')
          return
        }
        captureSnapshot(t.snapshots.beforeImport)
        replace(result.data)
        setPhotoDataUrl(typeof importedPhoto === 'string' ? importedPhoto : '')
        setSecondaryImageDataUrl(typeof importedSecondary === 'string' ? importedSecondary : '')
        setSecondaryImagePosition(importedPosition)
        setPreviewWithPhoto(Boolean(importedPhoto || importedSecondary))
        setSaveStatus('imported')
        setExportMessage(uiLocale === 'es' ? 'Respaldo JSON restaurado por completo.' : 'JSON backup restored completely.')
        setShowImportModal(false)
        return
      }

      if (name.endsWith('.pdf') || file.type === 'application/pdf') {
        const [{ extractResumeFromPdf, extractTextFromPdf }, { parsePlainTextResume }] = await Promise.all([
          import('./pdf/embeddedData'),
          import('./data/cvParser'),
        ])
        const bytes = new Uint8Array(await file.arrayBuffer())
        const embedded = await extractResumeFromPdf(bytes)
        if (embedded) {
          const result = ResumeSchema.safeParse(migrateResumeInput(sanitizeImported(embedded.resume), uiLocale))
          if (result.success) {
            const importedPhoto = embedded.photoDataUrl ?? ''
            const importedSecondary = embedded.secondaryImageDataUrl ?? ''
            const importedPosition: CornerImagePosition = embedded.secondaryImagePosition === 'left' ? 'left' : 'right'
            captureSnapshot(t.snapshots.beforeImport)
            replace(result.data)
            setPhotoDataUrl(importedPhoto && isSafePhotoDataUrl(importedPhoto) ? importedPhoto : '')
            setSecondaryImageDataUrl(importedSecondary && isSafePhotoDataUrl(importedSecondary) ? importedSecondary : '')
            setSecondaryImagePosition(importedPosition)
            setPreviewWithPhoto(Boolean(importedPhoto || importedSecondary))
            setSaveStatus('imported')
            setExportMessage(uiLocale === 'es' ? 'PDF de Clearline restaurado con todos los campos y foto/QR.' : 'Clearline PDF restored with all fields and media.')
            setShowImportModal(false)
            return
          }
        }
        const extractedText = await extractTextFromPdf(bytes)
        if (!extractedText.trim()) {
          setImportModalError(uiLocale === 'es' ? 'No se encontró texto seleccionable en este PDF.' : 'No selectable text was found in this PDF. Try pasting the text instead.')
          return
        }
        const { resume: parsedResume, detected } = parsePlainTextResume(extractedText, uiLocale)
        captureSnapshot(t.snapshots.beforeImport)
        replace(parsedResume)
        setPhotoDataUrl('')
        setSecondaryImageDataUrl('')
        setPreviewWithPhoto(false)
        setSaveStatus('imported')
        setExportMessage(detected.length ? `${uiLocale === 'es' ? 'Importado desde PDF' : 'Imported from PDF'}: ${detected.join(', ')}` : 'Imported text from PDF.')
        setShowImportModal(false)
        return
      }

      if (name.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const [{ extractTextFromDocx }, { parsePlainTextResume }] = await Promise.all([
          import('./docx/extractText'),
          import('./data/cvParser'),
        ])
        const bytes = new Uint8Array(await file.arrayBuffer())
        const extractedText = await extractTextFromDocx(bytes)
        if (!extractedText.trim()) {
          setImportModalError(uiLocale === 'es' ? 'No se encontró texto en este archivo DOCX.' : 'No text was found inside this DOCX file.')
          return
        }
        const { resume: parsedResume, detected } = parsePlainTextResume(extractedText, uiLocale)
        captureSnapshot(t.snapshots.beforeImport)
        replace(parsedResume)
        setPhotoDataUrl('')
        setSecondaryImageDataUrl('')
        setPreviewWithPhoto(false)
        setSaveStatus('imported')
        setExportMessage(detected.length ? `${uiLocale === 'es' ? 'Importado desde DOCX' : 'Imported from DOCX'}: ${detected.join(', ')}` : 'Imported text from DOCX.')
        setShowImportModal(false)
        return
      }

      if (name.endsWith('.txt') || file.type.startsWith('text/')) {
        const text = await file.text()
        handleImportPastedText(text)
        return
      }

      setImportModalError(uiLocale === 'es' ? 'Formato no compatible. Usa .pdf, .docx, .json o .txt.' : 'Unsupported file type. Use .pdf, .docx, .json, or .txt.')
    } catch (err) {
      setImportModalError(err instanceof Error ? err.message : 'This file could not be imported.')
    } finally {
      setImportBusy(false)
    }
  }

  function handleImportPastedText(text: string) {
    setImportBusy(true)
    setImportModalError('')
    void import('./data/cvParser').then(({ parsePlainTextResume }) => {
      const { resume: parsedResume, detected } = parsePlainTextResume(text, uiLocale)
      captureSnapshot(t.snapshots.beforeImport)
      replace(parsedResume)
      setPhotoDataUrl('')
      setSecondaryImageDataUrl('')
      setPreviewWithPhoto(false)
      setSaveStatus('imported')
      setExportMessage(detected.length ? `${uiLocale === 'es' ? 'Importado' : 'Imported'}: ${detected.join(', ')}` : 'Imported text into CV.')
      setShowImportModal(false)
    }).catch(() => {
      setImportModalError('Could not parse the pasted text.')
    }).finally(() => {
      setImportBusy(false)
    })
  }

  function switchProfile(id: string) {
    const target = profiles.find((profile) => profile.id === id)
    if (!target || id === activeProfileId) return
    const synced = profiles.map((profile) => profile.id === activeProfileId
      ? { ...profile, updatedAt: Date.now(), resume, photoDataUrl, secondaryImageDataUrl, secondaryImagePosition }
      : profile)
    setProfiles(synced)
    void set(PROFILES_STORAGE_KEY, synced).catch(() => {})
    void set(ACTIVE_PROFILE_KEY, target.id).catch(() => {})
    setActiveProfileId(target.id)
    replace(structuredClone(target.resume))
    setPhotoDataUrl(target.photoDataUrl)
    setSecondaryImageDataUrl(target.secondaryImageDataUrl)
    setSecondaryImagePosition(target.secondaryImagePosition)
    setPreviewWithPhoto(Boolean(target.photoDataUrl || target.secondaryImageDataUrl))
  }

  function duplicateProfile() {
    const suggested = `${profiles.find((p) => p.id === activeProfileId)?.name || t.profiles.defaultName} (${uiLocale === 'es' ? 'copia' : 'copy'})`
    setModal({
      kind: 'prompt',
      title: t.profiles.promptNewTitle,
      message: t.profiles.promptNewMsg,
      label: t.profiles.promptNewLabel,
      initialValue: suggested,
      placeholder: suggested,
      confirmLabel: t.modal.create,
      onSubmit: (entered) => {
        const newId = createId()
        const created: ResumeProfile = {
          id: newId,
          name: entered,
          updatedAt: Date.now(),
          resume: structuredClone(resume),
          photoDataUrl,
          secondaryImageDataUrl,
          secondaryImagePosition,
        }
        const next = [...profiles.map((profile) => profile.id === activeProfileId
          ? { ...profile, updatedAt: Date.now(), resume, photoDataUrl, secondaryImageDataUrl, secondaryImagePosition }
          : profile), created]
        setProfiles(next)
        setActiveProfileId(newId)
        void set(PROFILES_STORAGE_KEY, next).catch(() => {})
        void set(ACTIVE_PROFILE_KEY, newId).catch(() => {})
      },
    })
  }

  function renameActiveProfile() {
    const current = profiles.find((p) => p.id === activeProfileId)
    if (!current) return
    setModal({
      kind: 'prompt',
      title: t.profiles.promptRenameTitle,
      message: t.profiles.promptRenameMsg,
      label: t.profiles.promptRenameLabel,
      initialValue: current.name,
      confirmLabel: t.modal.save,
      onSubmit: (entered) => {
        const next = profiles.map((profile) => profile.id === activeProfileId ? { ...profile, name: entered, updatedAt: Date.now() } : profile)
        setProfiles(next)
        void set(PROFILES_STORAGE_KEY, next).catch(() => {})
      },
    })
  }

  function deleteActiveProfile() {
    if (profiles.length <= 1) return
    const current = profiles.find((p) => p.id === activeProfileId)
    if (!current) return
    setModal({
      kind: 'confirm',
      title: t.profiles.deleteTitle,
      message: t.profiles.confirmDelete(current.name),
      confirmLabel: t.modal.delete,
      danger: true,
      onConfirm: () => {
        const remaining = profiles.filter((p) => p.id !== activeProfileId)
        const fallback = remaining[0]!
        setProfiles(remaining)
        setActiveProfileId(fallback.id)
        replace(structuredClone(fallback.resume))
        setPhotoDataUrl(fallback.photoDataUrl)
        setSecondaryImageDataUrl(fallback.secondaryImageDataUrl)
        setSecondaryImagePosition(fallback.secondaryImagePosition)
        void set(PROFILES_STORAGE_KEY, remaining).catch(() => {})
        void set(ACTIVE_PROFILE_KEY, fallback.id).catch(() => {})
      },
    })
  }

  function exportJson(baseName = fileBaseName(resume.basics.name)) {
    const blob = new Blob([JSON.stringify({ ...resume, photoDataUrl, secondaryImageDataUrl, secondaryImagePosition }, null, 2)], { type: 'application/json' })
    downloadBlob(blob, `${baseName}_${resume.meta.cvLanguage}.json`)
    setShowExport(false)
  }

  function exportMarkdown(baseName = fileBaseName(resume.basics.name)) {
    const blob = new Blob([createResumeMarkdown(resume)], { type: 'text/markdown;charset=utf-8' })
    downloadBlob(blob, `${baseName}_${resume.meta.cvLanguage}.md`)
    setShowExport(false)
  }

  function exportHtml(baseName = fileBaseName(resume.basics.name)) {
    const blob = new Blob([createResumeHtml(resume)], { type: 'text/html;charset=utf-8' })
    downloadBlob(blob, `${baseName}_${resume.meta.cvLanguage}.html`)
    setShowExport(false)
  }

  async function exportPdfVersion(includePhoto: boolean, baseName = fileBaseName(resume.basics.name)) {
    setExportBusy(true)
    setExportMessage('')
    try {
      const { createResumePdf } = await import('./pdf/generate')
      const blob = await createResumePdf(
        resume,
        includePhoto ? photoDataUrl : '',
        includePhoto ? secondaryImageDataUrl : '',
        secondaryImagePosition,
      )
      const suffix = includePhoto ? 'photo' : 'ATS'
      downloadBlob(blob, `${baseName}_${suffix}_${resume.meta.cvLanguage}.pdf`)
      setShowExport(false)
    } catch (error) {
      setExportMessage(error instanceof Error ? error.message : 'The PDF could not be prepared.')
    } finally {
      setExportBusy(false)
    }
  }

  async function exportDocxVersion(includePhoto: boolean, baseName = fileBaseName(resume.basics.name)) {
    setExportBusy(true)
    setExportMessage('')
    try {
      const { createResumeDocx } = await import('./docx/export')
      const blob = await createResumeDocx(
        resume,
        includePhoto ? photoDataUrl : '',
        includePhoto ? secondaryImageDataUrl : '',
        secondaryImagePosition,
      )
      const suffix = includePhoto ? 'photo' : 'ATS'
      downloadBlob(blob, `${baseName}_${suffix}_${resume.meta.cvLanguage}.docx`)
      setShowExport(false)
    } catch (error) {
      setExportMessage(error instanceof Error ? error.message : 'The Word document could not be prepared.')
    } finally {
      setExportBusy(false)
    }
  }

  function clearAllData() {
    setModal({
      kind: 'confirm',
      title: t.editor.deleteAll,
      message: t.modal.deleteAllMessage,
      confirmLabel: t.modal.delete,
      danger: true,
      onConfirm: () => {
        void (async () => {
          await Promise.all([del(STORAGE_KEY), del(PHOTO_STORAGE_KEY), del(SECONDARY_IMAGE_STORAGE_KEY), del(SECONDARY_POSITION_KEY), del(PROFILES_STORAGE_KEY), del(ACTIVE_PROFILE_KEY)])
          const blank = createEmptyResume(uiLocale)
          replace(blank)
          setPhotoDataUrl('')
          setSecondaryImageDataUrl('')
          setSecondaryImagePosition('right')
          setQrInput('')
          setPreviewWithPhoto(false)
          setSaveTimestamp(null)
          setImportError('')
          setSaveStatus('saved')
          const defaultId = createId()
          setProfiles([{ id: defaultId, name: t.profiles.defaultName, updatedAt: Date.now(), resume: blank, photoDataUrl: '', secondaryImageDataUrl: '', secondaryImagePosition: 'right' }])
          setActiveProfileId(defaultId)
        })()
      },
    })
  }

  const activeOrder = resume.meta.sectionOrder.filter((key) => resume.meta.activeSections.includes(key))
  const addableSections = supportedCategories.filter((key) => !resume.meta.activeSections.includes(key))

  const updateEntry = (key: 'work' | 'education' | 'projects' | 'volunteer', id: string, patch: Partial<ResumeEntry>) => patchResume((current) => ({ ...current, [key]: current[key].map((entry) => entry.id === id ? { ...entry, ...patch } : entry) }))
  const addEntry = (key: 'work' | 'education' | 'projects' | 'volunteer') => patchResume((current) => ({ ...current, [key]: [...current[key], key === 'education' ? { ...createEntry(), gpa: '' } : createEntry()] }))
  const duplicateEntry = (key: 'work' | 'education' | 'projects' | 'volunteer', id: string) => patchResume((current) => {
    const index = current[key].findIndex((entry) => entry.id === id)
    if (index < 0) return current
    const cloned = { ...structuredClone(current[key][index]!), id: createId() }
    const next = [...current[key]]
    next.splice(index + 1, 0, cloned as never)
    return { ...current, [key]: next }
  })
  const removeEntry = (key: 'work' | 'education' | 'projects' | 'volunteer', id: string) => patchResume((current) => ({ ...current, [key]: current[key].filter((entry) => entry.id !== id) }))
  const reorderEntry = (key: 'work' | 'education' | 'projects' | 'volunteer', fromIndex: number, toIndex: number) => patchResume((current) => {
    const list = [...current[key]]
    if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) return current
    const [moved] = list.splice(fromIndex, 1)
    list.splice(toIndex, 0, moved!)
    return { ...current, [key]: list }
  })
  const moveEntry = (key: 'work' | 'education' | 'projects' | 'volunteer', id: string, delta: number) => {
    const index = resume[key].findIndex((entry) => entry.id === id)
    if (index >= 0) reorderEntry(key, index, index + delta)
  }

  function renderSectionBody(key: string) {
    if (key === 'summary') {
      const len = resume.summary.trim().length
      return <TextArea
        label={f.summaryLabel}
        value={resume.summary}
        onChange={(value) => patchResume((current) => ({ ...current, summary: value }))}
        rows={5}
        badge={{ text: f.summarySweetSpot(len), ok: len >= 150 && len <= 450 }}
        placeholder={f.summaryPh}
      />
    }
    if (key === 'work') return <EntryEditor entries={resume.work} onAdd={() => addEntry('work')} onDuplicate={(id) => duplicateEntry('work', id)} onPatch={(id, patch) => updateEntry('work', id, patch)} onRemove={(id) => removeEntry('work', id)} onMove={(id, delta) => moveEntry('work', id, delta)} onReorder={(from, to) => reorderEntry('work', from, to)} titleLabel={f.jobTitle} organizationLabel={f.company} addButtonLabel={f.addExperience} showSweetSpot locale={uiLocale} cvLanguage={resume.meta.cvLanguage} />
    if (key === 'education') return <EntryEditor entries={resume.education} onAdd={() => addEntry('education')} onDuplicate={(id) => duplicateEntry('education', id)} onPatch={(id, patch) => updateEntry('education', id, patch)} onRemove={(id) => removeEntry('education', id)} onMove={(id, delta) => moveEntry('education', id, delta)} onReorder={(from, to) => reorderEntry('education', from, to)} titleLabel={f.degree} organizationLabel={f.institution} addButtonLabel={f.addEducation} showGpa locale={uiLocale} cvLanguage={resume.meta.cvLanguage} />
    if (key === 'projects') return <EntryEditor entries={resume.projects} onAdd={() => addEntry('projects')} onDuplicate={(id) => duplicateEntry('projects', id)} onPatch={(id, patch) => updateEntry('projects', id, patch)} onRemove={(id) => removeEntry('projects', id)} onMove={(id, delta) => moveEntry('projects', id, delta)} onReorder={(from, to) => reorderEntry('projects', from, to)} titleLabel={f.projectName} organizationLabel={f.roleOrOrg} addButtonLabel={f.addProject} locale={uiLocale} cvLanguage={resume.meta.cvLanguage} />
    if (key === 'volunteer') return <EntryEditor entries={resume.volunteer} onAdd={() => addEntry('volunteer')} onDuplicate={(id) => duplicateEntry('volunteer', id)} onPatch={(id, patch) => updateEntry('volunteer', id, patch)} onRemove={(id) => removeEntry('volunteer', id)} onMove={(id, delta) => moveEntry('volunteer', id, delta)} onReorder={(from, to) => reorderEntry('volunteer', from, to)} titleLabel={f.role} organizationLabel={f.organization} addButtonLabel={f.addVolunteer} locale={uiLocale} cvLanguage={resume.meta.cvLanguage} />
    if (key === 'skills') return <SkillEditor
      skills={resume.skills} categories={resume.skillCategories} locale={uiLocale}
      onAddSkill={(name, group) => patchResume((current) => current.skills.some((skill) => skill.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase()) ? current : ({ ...current, skills: [...current.skills, { id: createId(), name: name.trim(), acronym: '', group }] }))}
      onPatch={(id, patch) => patchResume((current) => ({ ...current, skills: current.skills.map((item) => item.id === id ? { ...item, ...patch } : item) }))}
      onRemove={(id) => patchResume((current) => ({ ...current, skills: current.skills.filter((item) => item.id !== id) }))}
      onAddCategory={(id, name) => patchResume((current) => ({ ...current, skillCategories: [...current.skillCategories, { id, name: name.trim() }] }))}
      onRenameCategory={(id, name) => patchResume((current) => {
        const category = current.skillCategories.find((item) => item.id === id)
        const cleaned = name.trim()
        if (!category || !cleaned || current.skillCategories.some((item) => item.id !== id && item.name.trim().toLocaleLowerCase() === cleaned.toLocaleLowerCase())) return current
        return { ...current, skillCategories: current.skillCategories.map((item) => item.id === id ? { ...item, name: cleaned } : item), skills: current.skills.map((skill) => skill.group === category.name ? { ...skill, group: cleaned } : skill) }
      })}
      onMoveCategory={(id, delta) => patchResume((current) => {
        const categories = [...current.skillCategories]
        const index = categories.findIndex((item) => item.id === id)
        const target = index + delta
        if (index < 0 || target < 0 || target >= categories.length) return current
        ;[categories[index], categories[target]] = [categories[target]!, categories[index]!]
        return { ...current, skillCategories: categories }
      })}
      onDeleteCategory={(id) => {
        if (resume.skillCategories.length <= 1) return
        const category = resume.skillCategories.find((item) => item.id === id)
        if (!category) return
        setModal({
          kind: 'confirm',
          title: t.modal.deleteCategoryTitle(category.name),
          message: t.modal.deleteCategoryMessage,
          confirmLabel: t.modal.delete,
          danger: true,
          onConfirm: () => patchResume((current) => {
            if (current.skillCategories.length <= 1) return current
            const remaining = current.skillCategories.filter((item) => item.id !== id)
            const destination = remaining[0]!
            return { ...current, skillCategories: remaining, skills: current.skills.map((skill) => skill.group === category.name ? { ...skill, group: destination.name } : skill) }
          }),
        })
      }}
    />
    if (key === 'certificates') return <CertificateEditor
      items={resume.certificates} locale={uiLocale}
      onAdd={() => patchResume((current) => ({ ...current, certificates: [...current.certificates, { id: createId(), name: '', acronym: '', issuer: '', date: '', credential: '', url: '' }] }))}
      onDuplicate={(id) => patchResume((current) => {
        const index = current.certificates.findIndex((c) => c.id === id)
        if (index < 0) return current
        const next = [...current.certificates]
        next.splice(index + 1, 0, { ...structuredClone(current.certificates[index]!), id: createId() })
        return { ...current, certificates: next }
      })}
      onPatch={(id, patch) => patchResume((current) => ({ ...current, certificates: current.certificates.map((item) => item.id === id ? { ...item, ...patch } : item) }))}
      onRemove={(id) => patchResume((current) => ({ ...current, certificates: current.certificates.filter((item) => item.id !== id) }))}
    />
    if (key === 'languages') return <LanguageEditor
      items={resume.languages} locale={uiLocale} language={resume.meta.cvLanguage}
      onAdd={() => patchResume((current) => ({ ...current, languages: [...current.languages, { id: createId(), name: '', level: 'Basic', include: true }] }))}
      onPatch={(id, patch) => patchResume((current) => ({ ...current, languages: current.languages.map((item) => item.id === id ? { ...item, ...patch } : item) }))}
      onRemove={(id) => patchResume((current) => ({ ...current, languages: current.languages.filter((item) => item.id !== id) }))}
    />
    if (key === 'awards') return <AwardEditor
      items={resume.awards} locale={uiLocale}
      onAdd={() => patchResume((current) => ({ ...current, awards: [...current.awards, { id: createId(), name: '', issuer: '', date: '', details: '' }] }))}
      onDuplicate={(id) => patchResume((current) => {
        const index = current.awards.findIndex((a) => a.id === id)
        if (index < 0) return current
        const next = [...current.awards]
        next.splice(index + 1, 0, { ...structuredClone(current.awards[index]!), id: createId() })
        return { ...current, awards: next }
      })}
      onPatch={(id, patch) => patchResume((current) => ({ ...current, awards: current.awards.map((item) => item.id === id ? { ...item, ...patch } : item) }))}
      onRemove={(id) => patchResume((current) => ({ ...current, awards: current.awards.filter((item) => item.id !== id) }))}
    />
    if (key.startsWith('custom:')) {
      const id = key.slice(7)
      const section = resume.customSections.find((item) => item.id === id)
      if (!section) return null
      return <div className="custom-sections-manager">
        <p className="section-hint">{f.customHint}</p>
        <article className="custom-section-card">
          <div className="custom-section-card__head">
            <strong>{section.title.trim() || t.editor.customSection}</strong>
            <div className="custom-section-card__actions">
              <IconButton label={t.modal.delete} onClick={() => {
                const hasContent = Boolean(section.title.trim() || section.bullets.some((bullet) => bullet.trim()))
                const doDelete = () => {
                  patchResume((current) => ({ ...current, customSections: current.customSections.filter((item) => item.id !== section.id), meta: { ...current.meta, activeSections: current.meta.activeSections.filter((item) => item !== `custom:${section.id}`), sectionOrder: current.meta.sectionOrder.filter((item) => item !== `custom:${section.id}`) } }))
                  if (activeEditorSection === key) setActiveEditorSection('contact')
                }
                if (hasContent) {
                  setModal({
                    kind: 'confirm',
                    title: t.modal.deleteCustomTitle(section.title.trim() || t.editor.customSection),
                    message: t.modal.deleteCustomMessage,
                    confirmLabel: t.modal.delete,
                    danger: true,
                    onConfirm: doDelete,
                  })
                  return
                }
                doDelete()
              }}><Trash2 size={14} /></IconButton>
            </div>
          </div>
          <TextField label={f.sectionTitle} value={section.title} onChange={(value) => patchResume((current) => ({ ...current, customSections: current.customSections.map((item) => item.id === section.id ? { ...item, title: value } : item) }))} placeholder={f.sectionTitlePh} />
          <BulletEditor bullets={section.bullets} label={f.details} locale={uiLocale} cvLanguage={resume.meta.cvLanguage} onChange={(bullets) => patchResume((current) => ({ ...current, customSections: current.customSections.map((item) => item.id === section.id ? { ...item, bullets } : item) }))} />
        </article>
      </div>
    }
    if (key === 'custom') return <div className="custom-sections-manager">
      <p className="section-hint">{f.customHint}</p>
      {resume.customSections.map((section, index) => <article className="custom-section-card" key={section.id}>
        <div className="custom-section-card__head"><strong>{section.title.trim() || `${t.editor.customSection} ${index + 1}`}</strong><div className="custom-section-card__actions">
          <IconButton label={t.editor.moveUp} onClick={() => reorderCustomSection(section.id, -1)} disabled={index === 0}><ArrowUp size={14} /></IconButton>
          <IconButton label={t.editor.moveDown} onClick={() => reorderCustomSection(section.id, 1)} disabled={index === resume.customSections.length - 1}><ArrowDown size={14} /></IconButton>
          <IconButton label={t.modal.delete} onClick={() => {
            const hasContent = Boolean(section.title.trim() || section.bullets.some((bullet) => bullet.trim()))
            const doDelete = () => patchResume((current) => ({ ...current, customSections: current.customSections.filter((item) => item.id !== section.id), meta: { ...current.meta, activeSections: current.meta.activeSections.filter((item) => item !== `custom:${section.id}`), sectionOrder: current.meta.sectionOrder.filter((item) => item !== `custom:${section.id}`) } }))
            if (hasContent) {
              setModal({
                kind: 'confirm',
                title: t.modal.deleteCustomTitle(section.title.trim() || t.editor.customSection),
                message: t.modal.deleteCustomMessage,
                confirmLabel: t.modal.delete,
                danger: true,
                onConfirm: doDelete,
              })
              return
            }
            doDelete()
          }}><Trash2 size={14} /></IconButton>
        </div></div>
        <TextField label={f.sectionTitle} value={section.title} onChange={(value) => patchResume((current) => ({ ...current, customSections: current.customSections.map((item) => item.id === section.id ? { ...item, title: value } : item) }))} placeholder={f.sectionTitlePh} />
        <BulletEditor bullets={section.bullets} label={f.details} locale={uiLocale} cvLanguage={resume.meta.cvLanguage} onChange={(bullets) => patchResume((current) => ({ ...current, customSections: current.customSections.map((item) => item.id === section.id ? { ...item, bullets } : item) }))} />
      </article>)}
      <button type="button" className="add-entry-button" onClick={() => addCategory('custom')}><Plus size={15} /> {f.addCustomSection}</button>
    </div>
    return null
  }

  const resumeName = resume.basics.name.trim() || t.untitled
  const sectionIcon = (key: string) => {
    if (key === 'contact') return <User size={16} aria-hidden="true" />
    if (key === 'summary') return <FileText size={16} aria-hidden="true" />
    if (key === 'skills') return <Sparkles size={16} aria-hidden="true" />
    if (key === 'work') return <Briefcase size={16} aria-hidden="true" />
    if (key === 'education') return <GraduationCap size={16} aria-hidden="true" />
    if (key === 'projects') return <FolderOpen size={16} aria-hidden="true" />
    if (key === 'languages') return <Languages size={16} aria-hidden="true" />
    if (key === 'certificates') return <Award size={16} aria-hidden="true" />
    if (key === 'volunteer') return <Heart size={16} aria-hidden="true" />
    if (key === 'awards') return <Trophy size={16} aria-hidden="true" />
    return <Layers size={16} aria-hidden="true" />
  }

  const orderedNavigation = activeOrder.map((key) => ({
    key,
    label: translateLabel(resume, key, uiLocale),
    icon: sectionIcon(key),
  }))

  const editorTitle = activeEditorSection === 'contact' ? t.nav.contact
    : activeEditorSection === 'custom' ? t.nav.custom
      : translateLabel(resume, activeEditorSection, uiLocale)
  const sectionCount = (key: string) => {
    if (key === 'contact') return resume.basics.name.trim() && resume.basics.email.trim() && !emailValidationError(resume.basics.email) ? 2 : 0
    if (key === 'summary') return Number(Boolean(resume.summary.trim()))
    if (key === 'skills') return resume.skills.filter((skill) => skill.name.trim()).length
    if (key === 'work') return resume.work.filter((entry) => entry.title.trim() || entry.organization.trim() || entry.bullets.some((bullet) => bullet.trim())).length
    if (key === 'education') return resume.education.filter((entry) => entry.title.trim() || entry.organization.trim() || entry.bullets.some((bullet) => bullet.trim()) || entry.gpa.trim()).length
    if (key === 'projects') return resume.projects.filter((entry) => entry.title.trim() || entry.organization.trim() || entry.bullets.some((bullet) => bullet.trim())).length
    if (key === 'languages') return resume.languages.filter((item) => item.include && item.name.trim()).length
    if (key === 'certificates') return resume.certificates.filter((item) => item.name.trim()).length
    if (key === 'volunteer') return resume.volunteer.filter((entry) => entry.title.trim() || entry.organization.trim() || entry.bullets.some((bullet) => bullet.trim())).length
    if (key === 'awards') return resume.awards.filter((item) => item.name.trim()).length
    if (key.startsWith('custom:')) {
      const custom = resume.customSections.find((section) => section.id === key.slice(7))
      return custom ? custom.bullets.filter((bullet) => bullet.trim()).length : 0
    }
    return resume.customSections.filter((section) => section.title.trim() || section.bullets.some((bullet) => bullet.trim())).length
  }

  const openEditorSection = (key: string) => {
    if (key !== 'contact' && key !== 'custom' && !key.startsWith('custom:') && !resume.meta.activeSections.includes(key)) {
      patchResume((current) => ({ ...current, meta: { ...current.meta, activeSections: [...current.meta.activeSections, key], sectionOrder: current.meta.sectionOrder.includes(key) ? current.meta.sectionOrder : [...current.meta.sectionOrder, key] } }))
    }
    setActiveEditorSection(key)
    setMobileView('edit')
  }

  const commandItems = [
    { id: 'nav-contact', label: `${t.commandPalette.jumpPrefix}: ${t.nav.contact}`, run: () => openEditorSection('contact') },
    ...orderedNavigation.map((item) => ({ id: `nav-${item.key}`, label: `${t.commandPalette.jumpPrefix}: ${item.label}`, run: () => openEditorSection(item.key) })),
    { id: 'act-export', label: t.commandPalette.actions.export, run: () => { setExportMessage(''); setShowExport(true) } },
    { id: 'act-import', label: t.commandPalette.actions.import, run: () => { setImportModalError(''); setShowImportModal(true) } },
    { id: 'act-print', label: t.commandPalette.actions.print, run: printCurrentPdf },
    { id: 'act-copy', label: t.commandPalette.actions.copy, run: () => { void copyPlainText() } },
    { id: 'act-polish', label: t.commandPalette.actions.polish, run: handlePolishText },
    { id: 'act-snaps', label: t.commandPalette.actions.snapshots, run: () => setShowSnapshotsModal(true) },
    { id: 'act-ats', label: t.commandPalette.actions.ats, run: () => setAtsView((v) => !v) },
    { id: 'act-compact', label: t.commandPalette.actions.compact, run: () => setMeta('compactSpacing', !resume.meta.compactSpacing) },
    { id: 'act-theme', label: t.commandPalette.actions.theme, run: () => setTheme((c) => c === 'dark' ? 'light' : 'dark') },
    { id: 'act-locale', label: t.commandPalette.actions.locale, run: () => setUiLocale((c) => c === 'en' ? 'es' : 'en') },
  ]

  const saveLabel = t.saveStates[saveStatus]

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top" aria-label="Clearline home">
        <span className="brand-mark">
          <img
            className="brand-logo"
            src={`${import.meta.env.BASE_URL}${theme === 'light' ? 'logo-black.png' : 'logo-white.png'}`}
            alt=""
            width={24}
            height={22}
          />
        </span>
        <span>Clearline</span>
      </a>
      <div className="document-title"><strong>{resumeName}</strong><span className="save-state" aria-live="polite"><span className={`save-dot ${saveStatus === 'error' ? 'save-dot--error' : ''}`} />{saveTimestamp ? `${saveLabel} · ${new Date(saveTimestamp).toLocaleTimeString(uiLocale === 'es' ? 'es-ES' : 'en-US', { hour: 'numeric', minute: '2-digit' })}` : saveLabel}</span></div>
      <div className="topbar-controls">
        <label className="select-control"><span>{t.topbar.cvLanguage}</span><select value={resume.meta.cvLanguage} onChange={(event) => setMeta('cvLanguage', event.currentTarget.value as ResumeData['meta']['cvLanguage'])}><option value="en">English</option><option value="es">Español</option></select></label>
        <label className="select-control select-control--short"><span>{t.topbar.page}</span><select value={resume.meta.pageSize} onChange={(event) => setMeta('pageSize', event.currentTarget.value as ResumeData['meta']['pageSize'])}><option value="A4">A4</option><option value="LETTER">Letter</option></select></label>
        <button className="button button--subtle button--undo" type="button" onClick={() => setShowCommandPalette(true)} aria-label={t.topbar.commandPalette} title={t.topbar.commandPalette}><Search size={15} /></button>
        <button className="button button--subtle button--undo" type="button" onClick={() => setShowSnapshotsModal(true)} aria-label={t.topbar.snapshots} title={t.topbar.snapshots}><History size={15} /></button>
        <button className="button button--subtle button--locale" type="button" onClick={() => setUiLocale((current) => current === 'en' ? 'es' : 'en')} aria-label={t.topbar.switchLocale} title={t.topbar.switchLocale}>{uiLocale.toUpperCase()}</button>
        <button className="button button--subtle button--undo" type="button" onClick={() => setModal({ kind: 'shortcuts' })} aria-label={t.shortcuts.openLabel} title={t.shortcuts.openLabel}><Keyboard size={15} /></button>
        <button className="button button--subtle button--undo" type="button" onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? t.topbar.lightMode : t.topbar.darkMode} title={theme === 'dark' ? t.topbar.lightMode : t.topbar.darkMode}>{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}</button>
        <button className="button button--subtle button--undo" type="button" onClick={undo} disabled={!pastCount} aria-label={t.topbar.undo} title={t.topbar.undo}><RotateCcw size={15} /></button>
        <button className="button button--subtle button--undo" type="button" onClick={redo} disabled={!futureCount} aria-label={t.topbar.redo} title={t.topbar.redo}><RotateCw size={15} /></button>
        <button className="button button--primary" type="button" onClick={() => { setExportMessage(''); setShowExport(true) }}><ArrowDownToLine size={16} /> {t.topbar.export}</button>
      </div>
    </header>

    <nav className="mobile-tabs" aria-label="Editor and preview tabs" role="tablist">
      <button type="button" role="tab" aria-selected={mobileView === 'edit'} className={mobileView === 'edit' ? 'is-active' : ''} onClick={() => setMobileView('edit')}>{t.editor.mobileEdit}</button>
      <button type="button" role="tab" aria-selected={mobileView === 'preview'} className={mobileView === 'preview' ? 'is-active' : ''} onClick={() => setMobileView('preview')}>{t.editor.mobilePreview} {pageCount > 0 && <span>{pageCount}</span>}</button>
    </nav>

    <main className="workspace" data-mobile-view={mobileView} id="top">
      <aside className="editor-pane" aria-label="CV editor">
        <div className="editor-heading"><div><p className="eyebrow-small">{t.editor.eyebrow}</p><h1>{t.editor.heading}</h1></div><span className="private-pill"><ShieldCheck size={13} /> {t.editor.privateBadge}</span></div>

        <div className="editor-toolbar">
          {profiles.length > 0 && <label className="select-control profiles-bar__select">
            <span>{t.profiles.label}</span>
            <select value={activeProfileId} onChange={(event) => switchProfile(event.currentTarget.value)} aria-label={t.profiles.label}>
              {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
            </select>
          </label>}
          <div className="profiles-bar__actions">
            <button className="button button--subtle button--tiny" type="button" onClick={duplicateProfile} title={t.profiles.newProfile}><Copy size={13} /> {t.profiles.newProfile}</button>
            <button className="button button--subtle button--tiny" type="button" onClick={renameActiveProfile}>{t.profiles.rename}</button>
            {profiles.length > 1 && <IconButton label={t.profiles.delete} onClick={deleteActiveProfile} className="icon-button--quiet"><Trash2 size={14} /></IconButton>}
          </div>
          <div className="quick-actions">
            <button className="text-button" type="button" onClick={handlePolishText}><Wand2 size={14} /> {t.editor.polish}</button>
            <button className="text-button" type="button" onClick={() => { captureSnapshot(t.snapshots.beforeSample); replace(createSampleResume(uiLocale)); setActiveEditorSection('contact'); setPhotoDataUrl(''); setSecondaryImageDataUrl(''); setPreviewWithPhoto(false) }}><Sparkles size={14} /> {t.editor.sample}</button>
            <button className="text-button" type="button" onClick={() => { captureSnapshot(t.snapshots.beforeBlank); replace(createEmptyResume(uiLocale)); setActiveEditorSection('contact'); setPhotoDataUrl(''); setSecondaryImageDataUrl(''); setPreviewWithPhoto(false) }}>{t.editor.startBlank}</button>
          </div>
        </div>

        {(() => {
          const warningCount = checks.filter((c) => c.status === 'warning').length
          const readinessSteps = [
            { id: 'contact', label: t.readiness.contact, done: Boolean(resume.basics.name.trim() && resume.basics.email.trim() && !emailValidationError(resume.basics.email)), action: () => openEditorSection('contact') },
            { id: 'summary', label: t.readiness.summary, done: resume.summary.trim().length >= 30, action: () => openEditorSection('summary') },
            { id: 'experience', label: t.readiness.experience, done: resume.work.length > 0 || resume.education.length > 0, action: () => openEditorSection('work') },
            { id: 'skills', label: t.readiness.skills, done: resume.skills.filter((s) => s.name.trim()).length >= 5, action: () => openEditorSection('skills') },
            { id: 'ats', label: t.readiness.ats, done: warningCount === 0, action: () => { setAtsView(true); setMobileView('preview') } },
          ]
          const completed = readinessSteps.filter((step) => step.done).length
          const pct = Math.round((completed / readinessSteps.length) * 100)
          return <div className="readiness-bar" aria-label={t.readiness.label}>
            <div className="readiness-bar__top">
              <span className="readiness-bar__label">{t.readiness.label}</span>
              <span className="readiness-bar__score">{pct}%</span>
            </div>
            <div className="readiness-bar__track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="readiness-bar__fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="readiness-bar__steps">
              {readinessSteps.map((step) => <button key={step.id} type="button" className={`readiness-chip ${step.done ? 'is-done' : ''}`} onClick={step.action}>
                {step.done && <Check size={11} aria-hidden="true" />}
                <span>{step.label}</span>
              </button>)}
            </div>
          </div>
        })()}

        {importError && <div className="inline-alert" role="alert"><CircleAlert size={16} /><span>{importError}</span><button type="button" aria-label={t.modal.close} onClick={() => setImportError('')}><X size={15} /></button></div>}

        <div className="editor-layout">
          <nav className="editor-navigation" aria-label="CV sections">
            <div className="editor-navigation__inner">
              <p className="editor-navigation__label">{t.editor.buildNav}</p>
              <div className="section-nav-list">
                <button type="button" className={'section-nav-item ' + (activeEditorSection === 'contact' ? 'is-active' : '')} aria-current={activeEditorSection === 'contact' ? 'step' : undefined} onClick={() => openEditorSection('contact')}>
                  <span className="section-nav-item__icon">{sectionIcon('contact')}</span>
                  <span className="section-nav-item__label">{t.nav.contact}</span>
                  {sectionCount('contact') > 0 && <span className="section-nav-item__status"><CircleCheck size={13} aria-hidden="true" /><span className="visually-hidden">Has content</span></span>}
                </button>
                {orderedNavigation.map((item) => <button
                  key={item.key}
                  type="button"
                  draggable={orderedNavigation.length > 1}
                  onDragStart={() => setDragSectionKey(item.key)}
                  onDragOver={(event) => {
                    event.preventDefault()
                    if (dragSectionKey && dragSectionKey !== item.key) setDragOverSectionKey(item.key)
                  }}
                  onDragLeave={() => {
                    if (dragOverSectionKey === item.key) setDragOverSectionKey(null)
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    if (dragSectionKey && dragSectionKey !== item.key) reorderSectionTo(dragSectionKey, item.key)
                    setDragSectionKey(null)
                    setDragOverSectionKey(null)
                  }}
                  onDragEnd={() => { setDragSectionKey(null); setDragOverSectionKey(null) }}
                  className={
                    'section-nav-item section-nav-item--draggable '
                    + (activeEditorSection === item.key ? 'is-active ' : '')
                    + (dragSectionKey === item.key ? 'is-dragging ' : '')
                    + (dragOverSectionKey === item.key ? 'is-drop-target' : '')
                  }
                  aria-current={activeEditorSection === item.key ? 'step' : undefined}
                  onClick={() => openEditorSection(item.key)}
                >
                  <span className="section-nav-item__icon">{item.icon}</span>
                  <span className="section-nav-item__label">{item.label}</span>
                  {sectionCount(item.key) > 0 && <span className="section-nav-item__status"><CircleCheck size={13} aria-hidden="true" /><span className="visually-hidden">Has content</span></span>}
                </button>)}
              </div>
              <div className="add-section-row">
                <p className="editor-navigation__label editor-navigation__label--add">{t.editor.addSection}</p>
                <div className="add-section-list">
                  {addableSections.map((key) => <button key={key} type="button" className="add-section-pill" onClick={() => addCategory(key)}>
                    <Plus size={13} aria-hidden="true" />
                    <span>{sectionLabels[key][uiLocale]}</span>
                  </button>)}
                  <button type="button" className="add-section-pill" onClick={() => addCategory('custom')}>
                    <Plus size={13} aria-hidden="true" />
                    <span>{t.editor.customSection}</span>
                  </button>
                </div>
              </div>
            </div>
          </nav>

          <section className="editor-active-panel" aria-labelledby="active-editor-title">
            <div className="editor-active-panel__head">
              <div className="editor-active-panel__title-wrap">
                <p className="eyebrow-small">{t.editor.editing}</p>
                {activeEditorSection === 'contact' || activeEditorSection === 'custom'
                  ? <h2 id="active-editor-title">{editorTitle}</h2>
                  : <div className="section-title-edit">
                    <input
                      id="active-editor-title"
                      className="section-title-input"
                      type="text"
                      value={activeEditorSection.startsWith('custom:')
                        ? (resume.customSections.find((s) => s.id === activeEditorSection.slice(7))?.title ?? '')
                        : (resume.meta.sectionTitles?.[activeEditorSection] ?? (sectionLabels[activeEditorSection as SectionKey]?.[uiLocale] ?? activeEditorSection))}
                      placeholder={activeEditorSection.startsWith('custom:')
                        ? t.editor.customSection
                        : (sectionLabels[activeEditorSection as SectionKey]?.[uiLocale] ?? activeEditorSection)}
                      aria-label={f.sectionTitle}
                      onChange={(event) => {
                        const value = sanitizeText(event.currentTarget.value)
                        if (activeEditorSection.startsWith('custom:')) {
                          const customId = activeEditorSection.slice(7)
                          patchResume((current) => ({ ...current, customSections: current.customSections.map((item) => item.id === customId ? { ...item, title: value } : item) }))
                        } else {
                          patchResume((current) => ({ ...current, meta: { ...current.meta, sectionTitles: { ...(current.meta.sectionTitles ?? {}), [activeEditorSection]: value } } }))
                        }
                      }}
                    />
                    <Pencil size={13} className="section-title-edit__icon" aria-hidden="true" />
                    {!activeEditorSection.startsWith('custom:') && Boolean(resume.meta.sectionTitles?.[activeEditorSection]?.trim()) && (
                      <IconButton
                        label={uiLocale === 'es' ? 'Restablecer título' : 'Reset title'}
                        className="icon-button--quiet"
                        onClick={() => patchResume((current) => {
                          const next = { ...(current.meta.sectionTitles ?? {}) }
                          delete next[activeEditorSection]
                          return { ...current, meta: { ...current.meta, sectionTitles: next } }
                        })}
                      >
                        <RotateCcw size={12} />
                      </IconButton>
                    )}
                  </div>}
              </div>
              <div className="editor-active-panel__meta">
                {activeOrder.includes(activeEditorSection) && <div className="section-reorder-actions" role="group" aria-label={editorTitle}>
                  <IconButton label={t.editor.moveUp} onClick={() => reorderSection(activeEditorSection, -1)} disabled={activeOrder.indexOf(activeEditorSection) === 0}><ArrowUp size={14} /></IconButton>
                  <IconButton label={t.editor.moveDown} onClick={() => reorderSection(activeEditorSection, 1)} disabled={activeOrder.indexOf(activeEditorSection) === activeOrder.length - 1}><ArrowDown size={14} /></IconButton>
                </div>}
                {activeEditorSection !== 'contact' && activeEditorSection !== 'custom' && <span className="section-count">{sectionCount(activeEditorSection)}</span>}
              </div>
            </div>
            <div className="section-card__body">
              {activeEditorSection === 'contact' ? <>
                <p className="section-hint">{f.contactHint}</p>
                <div className="field-grid">
                  <TextField className="field--identity" label={f.fullName} autoComplete="name" required value={resume.basics.name} onChange={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, name: value } }))} placeholder={f.fullNamePh} />
                  <TextField className="field--identity" label={f.headline} value={resume.basics.headline} onChange={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, headline: value } }))} placeholder={f.headlinePh} />
                  <TextField label={f.email} type="email" inputMode="email" autoComplete="email" required validate={emailValidationError} value={resume.basics.email} onChange={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, email: value } }))} placeholder={f.emailPh} />
                  <TextField label={f.phone} type="tel" inputMode="tel" autoComplete="tel" validate={phoneValidationError} onValidBlur={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, phone: normalizePhone(value) } }))} value={resume.basics.phone} onChange={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, phone: value } }))} placeholder={f.phonePh} hint={f.phoneHint} />
                  <TextField label={f.location} autoComplete="address-level2" value={resume.basics.location} onChange={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, location: value } }))} placeholder={f.locationPh} />
                  <TextField label={f.linkedin} type="url" inputMode="url" autoComplete="url" validate={urlValidationError} onValidBlur={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, linkedin: normalizeHttpUrl(value) } }))} value={resume.basics.linkedin} onChange={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, linkedin: value } }))} placeholder={f.linkedinPh} />
                  <TextField label={f.website} type="url" inputMode="url" validate={urlValidationError} onValidBlur={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, website: normalizeHttpUrl(value) } }))} value={resume.basics.website} onChange={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, website: value } }))} placeholder={f.websitePh} />
                </div>
                <div className="contact-links">
                  <div className="subsection-heading"><span>{f.extraLinks}</span><span className="quiet-note">{f.optional}</span></div>
                  {resume.basics.links.map((link, index) => <div className="contact-link-row" key={link.id}>
                    <TextField label={`${f.linkLabel} ${index + 1}`} value={link.label} onChange={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, links: current.basics.links.map((item) => item.id === link.id ? { ...item, label: value } : item) } }))} placeholder="GitHub" />
                    <TextField label={`${f.urlLabel} ${index + 1}`} type="url" inputMode="url" validate={urlValidationError} onValidBlur={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, links: current.basics.links.map((item) => item.id === link.id ? { ...item, url: normalizeHttpUrl(value) } : item) } }))} value={link.url} onChange={(value) => patchResume((current) => ({ ...current, basics: { ...current.basics, links: current.basics.links.map((item) => item.id === link.id ? { ...item, url: value } : item) } }))} placeholder="github.com/yourname" />
                    <IconButton label={t.modal.delete} onClick={() => patchResume((current) => ({ ...current, basics: { ...current.basics, links: current.basics.links.filter((item) => item.id !== link.id) } }))}><X size={14} /></IconButton>
                  </div>)}
                  <button type="button" className="text-button" onClick={() => patchResume((current) => ({ ...current, basics: { ...current.basics, links: [...current.basics.links, { id: createId(), label: '', url: '' }] } }))}><Plus size={14} /> {f.addContactLink}</button>
                </div>
                <div className="contact-media-section">
                  <div className="subsection-heading"><span>{f.photoMediaHeading}</span><span className="quiet-note">{f.photoMediaNote}</span></div>
                  <MediaPanel
                    locale={uiLocale}
                    photoDataUrl={photoDataUrl}
                    photoError={photoError}
                    onPickPhoto={() => photoInput.current?.click()}
                    onRemovePhoto={() => { setPhotoDataUrl(''); setPhotoError(''); if (!secondaryImageDataUrl) setPreviewWithPhoto(false) }}
                    secondaryImageDataUrl={secondaryImageDataUrl}
                    secondaryImagePosition={secondaryImagePosition}
                    secondaryError={secondaryError}
                    qrInput={qrInput}
                    onQrInputChange={setQrInput}
                    onGenerateQr={generateCornerQr}
                    onPickSecondary={() => secondaryInput.current?.click()}
                    onRemoveSecondary={() => { setSecondaryImageDataUrl(''); setSecondaryError(''); if (!photoDataUrl) setPreviewWithPhoto(false) }}
                    onPositionChange={setSecondaryImagePosition}
                    linkedinUrl={resume.basics.linkedin}
                    websiteUrl={resume.basics.website}
                  />
                </div>
              </> : renderSectionBody(activeEditorSection)}
              {activeEditorSection !== 'contact' && activeEditorSection !== 'custom' && <button className="text-button section-hide-button" type="button" onClick={() => removeCategory(activeEditorSection)}>{t.editor.hideSection}</button>}
            </div>
          </section>
        </div>

        <div className="editor-footer">
          <div className="data-actions">
            <button className="text-button" type="button" onClick={(event) => { event.currentTarget.blur(); setImportModalError(''); setShowImportModal(true) }}><FileUp size={15} /> {t.editor.importCv}</button>
            <button className="text-button" type="button" onClick={() => exportJson()}><FileJson size={15} /> {t.editor.exportJson}</button>
          </div>
          <button className="delete-data-button" type="button" onClick={clearAllData}><Trash2 size={14} /> {t.editor.deleteAll}</button>
        </div>
        <p className="privacy-note">{t.editor.privacyNote}</p>
      </aside>

      <div className="right-pane">
        <section className="preview-panel" aria-labelledby="preview-title">
          <div className="preview-toolbar">
            <div><p className="eyebrow-small">{t.preview.eyebrow}</p><h2 id="preview-title">{atsView ? t.preview.atsTitle : t.preview.title}</h2></div>
            <div className="preview-toolbar__actions">
              <span className="page-count">{pageCount ? `${pageCount} ${pageCount === 1 ? t.preview.page : t.preview.pages}` : t.preview.preparing}</span>
              <div className="zoom-controls" role="group" aria-label="Preview zoom">
                <button type="button" className="zoom-btn" onClick={() => setPreviewZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))} disabled={previewZoom <= 0.75} aria-label={t.preview.zoomOut} title={t.preview.zoomOut}><Minus size={13} /></button>
                <span className="zoom-value">{Math.round(previewZoom * 100)}%</span>
                <button type="button" className="zoom-btn" onClick={() => setPreviewZoom((z) => Math.min(1.5, Number((z + 0.25).toFixed(2))))} disabled={previewZoom >= 1.5} aria-label={t.preview.zoomIn} title={t.preview.zoomIn}><Plus size={13} /></button>
              </div>
              <button className="button button--subtle ats-toggle" type="button" onClick={() => { void copyPlainText() }}>{copiedText ? <Check size={14} /> : <ClipboardCopy size={14} />} {copiedText ? t.preview.copied : t.preview.copyText}</button>
              <button className="button button--subtle ats-toggle" type="button" onClick={printCurrentPdf} disabled={pdfBusy}><Printer size={14} /> {t.preview.print}</button>
              {(pageCount > 1 || resume.meta.compactSpacing) && <button className={`button button--subtle ats-toggle ${resume.meta.compactSpacing ? 'is-active' : ''}`} type="button" aria-pressed={resume.meta.compactSpacing} onClick={() => setMeta('compactSpacing', !resume.meta.compactSpacing)}>{resume.meta.compactSpacing ? <Maximize2 size={14} /> : <Minimize2 size={14} />} {resume.meta.compactSpacing ? t.preview.normalSpacing : t.preview.compactFit}</button>}
              {hasAnyMedia && <button className={`button button--subtle photo-preview-toggle ${previewWithPhoto ? 'is-active' : ''}`} type="button" aria-pressed={previewWithPhoto} onClick={() => setPreviewWithPhoto((value) => !value)}><ImagePlus size={15} /> {previewWithPhoto ? t.preview.photoVersion : t.preview.atsVersion}</button>}
              <button className={`button button--subtle ats-toggle ${atsView ? 'is-active' : ''}`} type="button" aria-pressed={atsView} onClick={() => setAtsView((value) => !value)}><FileText size={15} /> {atsView ? t.preview.hideAts : t.preview.showAts}</button>
            </div>
          </div>
          <div className="paper-stage" style={{ '--preview-zoom': previewZoom } as CSSProperties}>
            <div className={`pdf-render-target ${atsView ? 'is-hidden' : ''}`} ref={pdfContainer} aria-label="Rendered PDF pages" />
            {atsView && <pre className="ats-text-view">{parserText || 'The parser text will appear when the PDF preview is ready.'}</pre>}
            {pdfBusy && <div className="preview-loading" role="status"><span className="loading-spinner" /> {t.preview.updating}</div>}
            {pdfError && <div className="preview-error" role="alert"><CircleAlert size={18} /><strong>Preview could not be created</strong><span>{pdfError}</span><button className="button button--small" type="button" onClick={() => setMeta('templateId', resume.meta.templateId)}>Try again</button></div>}
          </div>
          <div className="preview-foot">
            <span><span className="status-dot" /> {t.preview.footLeft}</span>
            <span className="preview-stats">{t.preview.footStats(stats.words, stats.bullets, stats.readSeconds)}</span>
          </div>
        </section>

        {atsView && <AtsHealth checks={checks} skills={skillRecommendations} locale={uiLocale} onCleanSymbols={() => replace(cleanSymbols(resume))} onUseAtsFirst={() => selectTemplate('technical-ats')} onClose={() => setAtsView(false)} />}
      </div>
    </main>

    <div className="floating-template-switcher" ref={templateSwitcherRef}>
      <button
        type="button"
        className={`floating-template-switcher__trigger ${templateOpen ? 'is-open' : ''}`}
        aria-expanded={templateOpen}
        aria-controls="template-switcher-panel"
        onClick={() => setTemplateOpen((current) => !current)}
      >
        <Palette size={16} aria-hidden="true" />
        <span>{t.templates.trigger}</span>
        <small>{templates.find((template) => template.id === resume.meta.templateId)?.name ?? ''}</small>
      </button>
      {templateOpen && <div className="floating-template-switcher__panel" id="template-switcher-panel" role="dialog" aria-label={t.templates.trigger}>
        <div className="section-block-heading"><div><p className="eyebrow-small">{t.templates.eyebrow}</p><h2>{t.templates.title}</h2></div><span className="template-count">{t.templates.count(templates.length)}</span></div>
        <TemplateGallery selected={resume.meta.templateId} name={resume.basics.name} accentColor={resume.meta.accentColor} locale={uiLocale} onSelect={selectTemplate} />
        <section className="appearance-controls" aria-labelledby="appearance-title">
          <div className="section-block-heading"><div><p className="eyebrow-small">{t.templates.personalize}</p><h3 id="appearance-title">{t.templates.typographyTitle}</h3></div></div>
          <div className="typography-controls">
            <div className="corner-position-toggle" role="group" aria-label={t.templates.fontSizeLabel}>
              <span>{t.templates.fontSizeLabel}:</span>
              {(['small', 'standard', 'large'] as const).map((scale) => <button key={scale} type="button" className={resume.meta.fontScale === scale ? 'is-active' : ''} aria-pressed={resume.meta.fontScale === scale} onClick={() => setMeta('fontScale', scale)}>
                {scale === 'small' ? t.templates.fontSmall : scale === 'standard' ? t.templates.fontStandard : t.templates.fontLarge}
              </button>)}
            </div>
            <div className="corner-position-toggle" role="group" aria-label={t.templates.dateFormatLabel}>
              <span>{t.templates.dateFormatLabel}:</span>
              {(['long', 'short', 'numeric'] as const).map((fmt) => <button key={fmt} type="button" className={resume.meta.dateFormat === fmt ? 'is-active' : ''} aria-pressed={resume.meta.dateFormat === fmt} onClick={() => setMeta('dateFormat', fmt)}>
                {fmt === 'long' ? t.templates.dateLong : fmt === 'short' ? t.templates.dateShort : t.templates.dateNumeric}
              </button>)}
            </div>
          </div>

          <div className="section-block-heading"><div><h3 id="color-media-title">{t.templates.colorMediaTitle}</h3></div></div>
          <div className="appearance-color">
            <div className="appearance-color__swatch"><Palette size={17} /><label htmlFor="accent-color">{t.templates.mainColor}</label><AccentColorPicker value={resume.meta.accentColor || templates.find((template) => template.id === resume.meta.templateId)?.accent || '#26364B'} locale={uiLocale} onChange={(value) => setMeta('accentColor', value)} /></div>
            <button type="button" className="text-button" onClick={() => setMeta('accentColor', '')}>{t.templates.useTemplateColor}</button>
            <p className="section-hint" id="accent-color-hint">{t.colorPicker.hint}</p>
          </div>
          <MediaPanel
            locale={uiLocale}
            photoDataUrl={photoDataUrl}
            photoError={photoError}
            onPickPhoto={() => photoInput.current?.click()}
            onRemovePhoto={() => { setPhotoDataUrl(''); setPhotoError(''); if (!secondaryImageDataUrl) setPreviewWithPhoto(false) }}
            secondaryImageDataUrl={secondaryImageDataUrl}
            secondaryImagePosition={secondaryImagePosition}
            secondaryError={secondaryError}
            qrInput={qrInput}
            onQrInputChange={setQrInput}
            onGenerateQr={generateCornerQr}
            onPickSecondary={() => secondaryInput.current?.click()}
            onRemoveSecondary={() => { setSecondaryImageDataUrl(''); setSecondaryError(''); if (!photoDataUrl) setPreviewWithPhoto(false) }}
            onPositionChange={setSecondaryImagePosition}
            linkedinUrl={resume.basics.linkedin}
            websiteUrl={resume.basics.website}
          />
        </section>
      </div>}
    </div>

    <input ref={photoInput} className="visually-hidden" type="file" accept="image/jpeg,image/png" onChange={(event) => { void importPhoto(event) }} aria-label="Choose an optional profile photo" />
    <input ref={secondaryInput} className="visually-hidden" type="file" accept="image/jpeg,image/png" onChange={(event) => { void importSecondaryImage(event) }} aria-label="Choose a corner QR code or second image" />

    {exportMessage && <div className="toast-message" role="status">{exportMessage}<button type="button" onClick={() => setExportMessage('')} aria-label={t.modal.close}><X size={14} /></button></div>}
    {showImportModal && <ImportCvModal locale={uiLocale} busy={importBusy} error={importModalError} onClose={() => setShowImportModal(false)} onFile={(file) => { void handleImportFile(file) }} onPasteText={handleImportPastedText} />}
    {showCommandPalette && <CommandPaletteModal locale={uiLocale} commands={commandItems} onClose={() => setShowCommandPalette(false)} />}
    {showSnapshotsModal && <SnapshotsModal locale={uiLocale} snapshots={snapshots} onSaveNow={() => { captureSnapshot(t.snapshots.manualLabel); setExportMessage(t.snapshots.savedToast) }} onRestore={restoreSnapshot} onDelete={deleteSnapshot} onClose={() => setShowSnapshotsModal(false)} />}
    {modal && <AppModal state={modal} locale={uiLocale} onClose={() => setModal(null)} />}
    {showExport && <ExportDialog busy={exportBusy} hasPhoto={hasAnyMedia} locale={uiLocale} defaultFilename={fileBaseName(resume.basics.name)} onClose={() => setShowExport(false)} onPdfAts={(base) => { void exportPdfVersion(false, base) }} onPdfPhoto={(base) => { void exportPdfVersion(true, base) }} onDocxAts={(base) => { void exportDocxVersion(false, base) }} onDocxPhoto={(base) => { void exportDocxVersion(true, base) }} onMarkdown={exportMarkdown} onHtml={exportHtml} onJson={exportJson} checks={checks} />}
  </div>
}
