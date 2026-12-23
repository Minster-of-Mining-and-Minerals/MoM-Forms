/** Forms. Mirrors backend/utils/formDefinition.js. */

export type FieldType = "text" | "long_text" | "number" | "date" | "email" | "phone" | "select" | "checkboxes" | "consent" | "file";
/** Kinds of file a question can take: PDF documents and JPG/PNG pictures */
export type FileKind = "image" | "document";
/** The largest file a question may allow, in MB (the server's MAX_UPLOAD_MB, 10 by default) */
export const MAX_FILE_MB = 10;
export const MAX_FILES = 10;
export const maxFilesOf = (f: { max_files?: number }) => Math.min(MAX_FILES, Math.max(1, Number(f.max_files) || 1));

export interface ChoiceOption {
  value: string;
  label: string;
  label_am?: string | null;
}

export interface ShowIf {
  field: string;
  in: string[];
}

export interface FormField {
  key: string;
  type: FieldType;
  label: string;
  label_am?: string | null;
  help?: string | null;
  help_am?: string | null;
  required?: boolean;
  show_if?: ShowIf;
  // type options
  max_length?: number;
  unit?: string | null;
  min?: number;
  max?: number;
  integer?: boolean;
  options?: ChoiceOption[];
  /** select: big buttons (few choices) or a dropdown list (many) */
  display?: "buttons" | "dropdown";
  /** consent: the statement the applicant agrees to */
  text?: string | null;
  text_am?: string | null;
  /** file: which kinds, how many, how big (MB per file) */
  accept?: FileKind[];
  max_files?: number;
  max_size_mb?: number;
}

export interface FormSection {
  key: string;
  number?: string | null;
  title: string;
  title_am?: string | null;
  description?: string | null;
  description_am?: string | null;
  show_if?: ShowIf;
  fields: FormField[];
}

export interface FormDefinition {
  sections: FormSection[];
}

export interface DefinitionSummary {
  sections: number;
  questions: number;
  file_questions: number;
}

export type VersionStatus = "draft" | "published" | "retired";

/** not_published · inactive · closed (by hand) · not_open_yet · ended (closing date passed) · open */
export type FormState = "not_published" | "inactive" | "closed" | "not_open_yet" | "ended" | "open";

export interface FormVersionMeta {
  version_id: string;
  form_id: string;
  version_number: number;
  status: VersionStatus;
  change_note: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  summary: DefinitionSummary;
}

export interface FormVersionFull extends FormVersionMeta {
  definition: FormDefinition;
  /** Responses made with this version */
  submission_count?: number;
}

export interface FormSettings {
  name: string;
  name_am: string | null;
  code: string | null;
  description: string | null;
  description_am: string | null;
  is_active: boolean;
  accepting: boolean;
  /** The public page counts down to the opening or closing time */
  show_countdown: boolean;
  opens_at: string | null;
  closes_at: string | null;
  unique_field_key: string | null;
  success_message: string | null;
  success_message_am: string | null;
}

export interface FormListItem extends FormSettings {
  form_id: string;
  /** The 5-character ID in the public address (/f/<slug>) */
  slug: string;
  state: FormState;
  submission_count: number;
  created_at: string;
  published: { version_id: string; version_number: number; published_at: string; summary: DefinitionSummary } | null;
  draft: { version_id: string; version_number: number; updated_at: string; summary: DefinitionSummary } | null;
}

/** Responses on one day ("YYYY-MM-DD", Ethiopia time) */
export interface DailyCount {
  day: string;
  count: number;
}

export interface FormDetail extends Omit<FormListItem, "published" | "draft"> {
  published: FormVersionFull | null;
  draft: FormVersionFull | null;
  versions: FormVersionMeta[];
}

/** What the public form page gets. */
export interface PublicForm {
  /** The 5-character ID in the public address (/f/<slug>) */
  slug: string;
  name: string;
  name_am: string | null;
  description: string | null;
  description_am: string | null;
  opens_at: string | null;
  closes_at: string | null;
  show_countdown: boolean;
  state: FormState;
  server_time: string;
  version_id: string;
  /** Only while open */
  definition: FormDefinition | null;
}

export interface UploadedFile {
  file_id: string;
  field_key: string;
  original_name: string;
  mime_type: string;
  kind: FileKind;
  size_bytes: number;
}

export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: "Short text",
  long_text: "Long text",
  number: "Number",
  date: "Date",
  email: "Email",
  phone: "Phone number",
  select: "One choice",
  checkboxes: "Several choices",
  consent: "Agreement (tick box)",
  file: "File upload",
};

export const VERSION_STATUS_LABEL: Record<VersionStatus, string> = {
  draft: "Draft",
  published: "Current",
  retired: "Old version",
};

export const FORM_STATE_LABEL: Record<FormState, { label: string; tone: string }> = {
  open: { label: "Open", tone: "bg-green-100 text-green-800" },
  not_open_yet: { label: "Opens later", tone: "bg-sky-100 text-sky-800" },
  ended: { label: "Closed (date passed)", tone: "bg-slate-200 text-slate-700" },
  closed: { label: "Closed", tone: "bg-slate-200 text-slate-700" },
  not_published: { label: "Not published", tone: "bg-amber-100 text-amber-800" },
  inactive: { label: "Inactive", tone: "bg-red-100 text-red-800" },
};
