export type Severity = 'error' | 'warn' | 'info';

export type AuditIssueType = 'hardcoded_color' | 'hardcoded_spacing' | 'non_leaf_component';

export type AuditIssue = {
  id: string;
  type: AuditIssueType;
  severity: Severity;
  title: string;
  message?: string;
  nodeId: string;
  nodeName?: string;
  property?: string;
  suggestionId?: string;
};

export type ComponentUsage = {
  key: string;
  name: string;
  isLeaf: boolean;
  docUrl?: string;
};

export type CoverageSummary = {
  overallPct: number;
  componentsPct: number;
  colorTokensPct: number;
  spacingTokensPct: number;
  label: string;
};

export type AuditScope = {
  label: string;
  hint?: string;
};

export type LeafIndexMeta = {
  status: 'missing_token' | 'ok' | 'error';
  updatedAt?: number;
  components?: number;
  error?: string;
};

export type AuditResult = {
  scope: AuditScope;
  counts: {
    nodes: number;
    instances: number;
  };
  coverage: CoverageSummary;
  issues: AuditIssue[];
  componentsUsed: ComponentUsage[];
  leafIndexMeta?: LeafIndexMeta;
};

export type LeafIndexCache = {
  updatedAt: number;
  files: Array<{ key: string; name?: string; lastModified?: string }>;
  components: Array<{ key: string; name: string }>;
  componentSets: Array<{ key: string; name: string }>;
};

