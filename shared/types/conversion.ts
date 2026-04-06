import type { FidelityWarning } from './fidelityWarning';

export type ConversionStatus =
  | 'queued'
  | 'preprocessing'
  | 'converting'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ConversionLinks {
  self: string;
  preview: string;
  warnings: string;
  download: string;
}

export interface ConversionAccepted {
  conversionId: string;
  status: ConversionStatus;
  links: ConversionLinks;
}

export interface FailureDetail {
  code?: string;
  message?: string;
}

export interface ConversionStatusResponse {
  conversionId: string;
  status: ConversionStatus;
  requestedAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  outputReady?: boolean;
  warningCount?: number;
  failure?: FailureDetail | null;
}

export type PreviewSectionType =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'table'
  | 'diagram'
  | 'code'
  | 'quote'
  | 'other';

export interface PreviewSection {
  id: string;
  type: PreviewSectionType;
  text: string;
  metrics?: Record<string, unknown>;
}

export interface PreviewResponse {
  conversionId: string;
  generatedAt: string;
  sections: PreviewSection[];
  hasWarnings?: boolean;
}

export type DiagramTheme = 'default' | 'neutral' | 'dark' | 'forest';

export interface CreateConversionFormFields {
  file: File | Blob;
  strictFidelity?: boolean;
  generatePreview?: boolean;
  diagramTheme?: DiagramTheme;
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
  };
}

export interface ConversionWarningsResponse {
  conversionId: string;
  warnings: FidelityWarning[];
}
