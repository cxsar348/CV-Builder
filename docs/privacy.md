# Privacy

Clearline (CV Builder) is a 100% client-side application. No account, cookies, telemetry, remote fonts, or server-side storage exist anywhere in the app.

## Where your data lives

- **CV content, profiles, snapshots, and optional photo/QR media**: stored locally in your browser's IndexedDB (`cv-builder-resume-v1`, `cv-builder-profile-photo-v1`, `cv-builder-secondary-image-v1`, `cv-builder-profiles-v1`, `cv-builder-snapshots-v1`).
- **UI preferences (dark/light theme and EN/ES interface language)**: stored in `localStorage` (`cv-builder-theme`, `cv-builder-ui-locale`).
- **QR code generation & CV import parsing**: computed entirely offline in memory using local TypeScript/Canvas code.
- **PDF, DOCX, Markdown, HTML, and JSON exports**: generated locally in your browser and downloaded directly to your device.

## Deleting your data

Click **Delete all my data** in the editor footer (and confirm in the in-page modal) to erase all stored CV data, profiles, and images from IndexedDB immediately.
