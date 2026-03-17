export type FixType = 'bind_color_variable' | 'bind_spacing_variable';

export type FixSuggestion = {
  id: string;
  type: FixType;
  nodeId: string;
  property: string;
  variableId: string;
  variableName?: string;
  confidence: 'high' | 'medium' | 'low';
  message: string;
};

