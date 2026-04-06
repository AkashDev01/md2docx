export type FidelityWarningSeverity = 'info' | 'warning' | 'high';

export type FidelityWarningCategory =
  | 'mermaid'
  | 'table'
  | 'style'
  | 'indentation'
  | 'unicode'
  | 'asset'
  | 'unknown';

export interface FidelityWarning {
  warningId: string;
  severity: FidelityWarningSeverity;
  category: FidelityWarningCategory;
  message: string;
  sourceLocation: string;
  fallbackApplied?: boolean;
}
