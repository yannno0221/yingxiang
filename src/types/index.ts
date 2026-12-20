import type { ShortcutOverrides } from '../services/shortcuts';

export type AspectRatio = 'auto' | '1:1' | '16:9' | '9:16' | '4:3' | '3:4' | '3:2' | '2:3' | '21:9';
export type Quality = 'low' | 'standard' | 'medium' | 'high' | 'xhigh' | 'max' | 'auto';
export type ImageFormat = 'png' | 'webp' | 'jpeg' | 'svg' | 'gif' | (string & {});
export type ImageFormatSelection = ImageFormat | 'auto';
export type ImageResolution = 'auto' | '1K' | '2K' | '4K';
export interface ImageModelCapabilities {
  formats?: ImageFormat[];
  resolutions?: ImageResolution[];
  qualities?: Quality[];
  parameters?: string[];
  resolutionParameter?: string;
  resolutionValues?: Partial<Record<ImageResolution, string>>;
  source: 'provider' | 'known-model';
}
export type NodeStatus = 'idle' | 'generating' | 'success' | 'error';

export type ReferenceConditionType = 'style' | 'composition' | 'character' | 'content';

export interface ReferenceImageItem {
  id: string;
  sourceNodeId: string;
  imageUrl: string;
  role: ReferenceConditionType;
  weight: number; // 0.1 - 1.0; retained for legacy snapshots
  order?: number;
  title?: string;
}

export interface ImageGenerationParams {
  prompt: string;
  negativePrompt?: string;
  aspectRatio: AspectRatio;
  quality: Quality;
  outputFormat: ImageFormatSelection;
  resolution?: ImageResolution;
  providerOptions?: Record<string, unknown>;
  modelCapabilitiesOverride?: ImageModelCapabilities;
  model: string;
  modelProviderId?: string;
  sourceImageUrl?: string; // For img2img evolution
  maskDataUrl?: string; // White annotated region for targeted image edits
  annotationPreviewUrl?: string; // Annotated composite preview used as fallback when endpoint rejects mask field
  referenceImages?: ReferenceImageItem[]; // Multi-reference condition array
  denoisingStrength?: number; // 0.1 to 1.0
  seed?: number;
  engineMode?: 'cloud' | 'local';
  comfyuiSteps?: number;
  comfyuiCfg?: number;
  comfyuiSampler?: string;
  comfyuiScheduler?: string;
  comfyuiCheckpoint?: string;
  isOutpaint?: boolean;
  outpaintDirection?: 'all' | 'left' | 'right' | 'up' | 'down';
  outpaintPixels?: number;
  outpaintMultiplier?: number;
  /** Saved projects may still contain the earlier scale field. */
  outpaintScale?: '1.25x' | '1.5x' | '2x' | '16:9' | '9:16';
  batchSize?: 1 | 2 | 3 | 4;
}

export type FrameThemeColor = 'indigo' | 'purple' | 'emerald' | 'amber' | 'rose' | 'slate' | 'cyan';

export type StickyNoteColor = 'amber' | 'emerald' | 'rose' | 'sky' | 'purple';

export type FrameLayoutMode = 'free' | 'row' | 'grid' | 'column';

export type MotionCameraType =
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_left'
  | 'pan_right'
  | 'crane_up'
  | 'orbit'
  | 'ambient';

export interface MotionParams {
  cameraType: MotionCameraType;
  strength: number; // 1 - 10
  duration: number; // 3 or 5
  prompt?: string;
}

export interface ColorPaletteItem {
  hex: string;
  rgb: { r: number; g: number; b: number };
  hsl: { h: number; s: number; l: number };
  percentage: number;
  name: string;
  isDark: boolean;
}

export type ColorHarmonyType = 'dominant' | 'complementary' | 'analogous' | 'triadic' | 'monochromatic';

export interface CanvasStickyNoteData extends Record<string, unknown> {
  title: string;
  content: string;
  color: StickyNoteColor;
  width: number;
  height: number;
  createdAt: number;
  frameId?: string;
  palette?: ColorPaletteItem[];
  [key: string]: unknown;
}

export type SketchToolType = 'brush' | 'line' | 'rect' | 'circle' | 'triangle' | 'eraser';
export type SketchFillMode = 'stroke' | 'fill';

export interface CanvasSketchStroke {
  type?: SketchToolType;
  fillMode?: SketchFillMode;
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
}

export interface CanvasSketchNodeData extends Record<string, unknown> {
  title: string;
  sketchDataUrl?: string;
  strokeWidth: number;
  strokeColor: string;
  backgroundColor: 'dark' | 'light';
  strokes: CanvasSketchStroke[];
  width: number;
  height: number;
  createdAt: number;
  frameId?: string;
  [key: string]: unknown;
}

export interface CanvasFrameData extends Record<string, unknown> {
  title: string;
  color: FrameThemeColor;
  width: number;
  height: number;
  isCollapsed?: boolean;
  childNodeIds: string[];
  createdAt: number;
  description?: string;
  layoutMode?: FrameLayoutMode;
  [key: string]: unknown;
}

export interface BatchImageItem {
  id: string;
  imageUrl: string;
  prompt?: string;
  createdAt: number;
  aspectRatio?: AspectRatio;
  localPath?: string;
  isSimulation?: boolean;
}

export interface ImageVariation {
  id: string;
  imageUrl: string;
  prompt: string;
  createdAt: number;
  aspectRatio?: AspectRatio;
  isSimulation?: boolean;
}

export interface CanvasCompareNodeData extends Record<string, unknown> {
  title: string;
  nodeAId: string;
  nodeBId: string;
  imageAUrl: string;
  imageBUrl: string;
  labelA?: string;
  labelB?: string;
  mode: 'curtain' | 'opacity';
  sliderPosition: number;
  opacity: number;
  swapped?: boolean;
  width: number;
  height: number;
  createdAt: number;
  frameId?: string;
  [key: string]: unknown;
}

export interface CanvasNodeData extends Record<string, unknown> {
  title: string;
  params: ImageGenerationParams;
  status: NodeStatus;
  progress?: number;
  statusText?: string;
  resultImageUrl?: string;
  isSimulation?: boolean;
  resultPrompt?: string; // Prompt snapshot associated with the currently displayed generated result
  originalImageUrl?: string; // Backup before cutout
  hasCutout?: boolean;
  error?: string;
  createdAt: number;
  completedAt?: number;
  width: number;
  height: number;
  parentId?: string; // Upstream lineage node ID
  aspectRatioLabel?: string;
  frameId?: string; // Belonging frame ID
  variations?: ImageVariation[];
  activeVariationIndex?: number;
  batchImages?: BatchImageItem[];
  activeBatchIndex?: number;
  isBatchExpanded?: boolean;
  isFavorite?: boolean;
  isWinner?: boolean;
  mediaType?: 'image' | 'video';
  resultVideoUrl?: string;
  motionParams?: MotionParams;
  localPath?: string; // Physical absolute path on local disk
  [key: string]: unknown;
}

export type ComparisonMode = 'curtain' | 'side-by-side' | 'difference' | 'flicker';

export interface ProjectMetadata {
  id: string;
  name: string;
  description?: string;
  thumbnailUrl?: string;
  thumbnailSource?: 'auto' | 'manual';
  nodeCount: number;
  createdAt: number;
  updatedAt: number;
  viewport: {
    x: number;
    y: number;
    zoom: number;
  };
}

export interface ProjectData extends ProjectMetadata {
  nodes: any[];
  edges: any[];
}

export interface MessageUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  costUsd?: number;
  pointsCost?: number;
  providerCredits?: number;
  /** Provider-reported input tokens for the latest request, when available. */
  contextTokens?: number;
  /** Declared context window for the selected model. */
  contextWindow?: number;
  billingType: 'points' | 'tokens-usd' | 'provider-managed';
  model?: string;
  agentType?: string;
}

export interface ChatToolCallRecord {
  id: string;
  serverId: string;
  serverName: string;
  toolName: string;
  arguments: Record<string, unknown>;
  result?: string;
  isError?: boolean;
  durationMs?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinking?: string;
  thinkingDurationMs?: number;
  isThinking?: boolean;
  stopped?: boolean;
  skillName?: string;
  imageUrl?: string;
  imageLabel?: string;
  suggestedPrompts?: string[]; // Extracted prompt cards
  toolCalls?: ChatToolCallRecord[];
  usage?: MessageUsage;
  timestamp: number;
}

export interface ChatSession {
  id: string;
  projectId?: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface MCPToolInfo {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface MCPServerConfig {
  id: string;
  name: string;
  type: 'stdio' | 'sse' | 'http';
  endpoint: string; // command or url
  args?: string[];
  env?: Record<string, string>;
  headers?: Record<string, string>;
  enabled: boolean;
  status: 'connected' | 'disconnected' | 'connecting' | 'error';
  lastPing?: number;
  lastError?: string;
  tools?: MCPToolInfo[];
}

export type AgentExecutionMode = 'direct-api' | 'desktop-agent';
export type DesktopAgentType = 'codebuddy-cli' | 'workbuddy' | 'claude-cli' | 'codex-cli' | 'custom-local';
export type DesktopAgentBridgeType = 'acp-stdio' | 'http-proxy' | 'cli-pipe';

export type AgentProtocol = 'openai-compatible' | 'anthropic-claude';
export type AgentProvider = 'openai' | 'deepseek' | 'claude' | 'custom';
export type ThemeMode = 'dark' | 'light';

export interface AgentSkillResource {
  path: string;
  mediaType: string;
  encoding: 'utf8' | 'base64';
  content: string;
}

export interface AgentSkillFrontmatter {
  license?: string;
  compatibility?: string;
  allowedTools?: string;
  metadata?: Record<string, unknown>;
  custom?: Record<string, unknown>;
}

export interface AgentSkill {
  id: string;
  name: string;
  description: string;
  instructions: string;
  frontmatter?: AgentSkillFrontmatter;
  resources?: AgentSkillResource[];
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export type ModelCategory = 'image' | 'agent' | 'text';

export interface ProviderModel {
  id: string;
  imageCapabilities?: ImageModelCapabilities;
  contextWindow?: number;
  reasoningEfforts?: string[];
}

export interface ModelProvider {
  id: string;
  category: ModelCategory;
  name: string;
  baseUrl: string;
  apiKey: string;
  protocol: AgentProtocol;
  enabled: boolean;
  models: ProviderModel[];
  enabledModelIds: string[];
}

export interface AppSettings {
  modelProviders?: ModelProvider[];
  agentModelProviderId?: string;
  // Theme & Appearance
  themeMode?: ThemeMode;
  wallpaperUrl: string;
  wallpaperPreset: string;
  wallpaperType?: 'image' | 'video';
  videoMuted?: boolean;
  backgroundBlur: number; // 0 - 40px
  overlayOpacity: number; // 0 - 100%
  
  // Generation Defaults
  defaultModel: string;
  defaultRatio: AspectRatio;
  defaultQuality: Quality;
  defaultFormat: ImageFormatSelection;
  defaultResolution: ImageResolution;
  availableImageModelCapabilities?: Record<string, ImageModelCapabilities>;
  autoSaveInterval: number; // ms
  
  // 1. Image Generation Engine Credentials (Reference: gpt-image-2-core) -> /v1/images/generations
  imageApiKey: string;
  imageBaseUrl: string;
  imageModel: string; // 'gpt-image-2' | 'dall-e-3' | 'flux-schnell' | 'flux-dev'
  availableImageModels?: string[];
  engineMode?: 'cloud' | 'local'; // 'cloud' API vs 'local' ComfyUI/WebUI
  localEngineType?: 'comfyui' | 'sd-webui';
  localEndpoint?: string; // e.g. 'http://127.0.0.1:8188' or 'http://127.0.0.1:7860'
  comfyuiCheckpoint?: string;
  comfyuiSteps?: number;
  comfyuiCfg?: number;
  comfyuiSampler?: string;
  comfyuiScheduler?: string;
  
  // 2. Sidecar Agent & Prompt Architect Credentials (Custom Multi-Protocol & Local Host Agent)
  agentExecutionMode?: AgentExecutionMode; // 'direct-api' (默认手动API) | 'desktop-agent' (本地宿主Agent代理)
  desktopAgentType?: DesktopAgentType; // 'workbuddy' | 'claude-cli' | 'codex-cli' | 'custom-local'
  desktopAgentBridgeType?: DesktopAgentBridgeType; // 'http-proxy' | 'cli-pipe'
  desktopAgentEndpoint?: string; // e.g. http://127.0.0.1:11434
  desktopAgentCliCommand?: string; // e.g. claude, codex, workbuddy
  agentProtocol: AgentProtocol; // 'openai-compatible' | 'anthropic-claude'
  agentApiKey: string;
  agentBaseUrl: string;
  agentModel: string; // e.g. 'gpt-4o', 'claude-3-5-sonnet-20241022', 'deepseek-chat', etc.
  agentReasoningEffort?: string;
  availableAgentModels?: string[];
  agentProvider?: AgentProvider;
  agentSkills?: AgentSkill[];
  
  // 3. Vision Prompt Reversal & Text Node Model (Custom Multi-Protocol)
  textModelProtocol?: AgentProtocol;
  textModelApiKey?: string;
  textModelBaseUrl?: string;
  textModel?: string;
  availableTextModels?: string[];
  
  // Legacy compatibility fields
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  deepseekApiKey?: string;
  deepseekBaseUrl?: string;
  claudeApiKey?: string;
  claudeBaseUrl?: string;
  customApiKey?: string;
  customBaseUrl?: string;
  
  // Shortcuts
  shortcuts?: ShortcutOverrides;
  sidecarShortcut: string; // legacy assistant shortcut
  
  // Native integration
  saveDirectory: string;
  updateManifestUrl?: string;

  // Canvas Edge Routing & Smart Guides
  canvasEdgeType?: CanvasEdgeType;
  canvasEdgeAnimated?: boolean;
  smartGuidesEnabled?: boolean;
  snapThreshold?: number;
}

export type CanvasEdgeType = 'smoothstep' | 'bezier' | 'straight';

export interface SmartGuideLine {
  id: string;
  type: 'vertical' | 'horizontal';
  position: number;
  label: string;
  start: number;
  end: number;
}

export type CanvasSelectionMode = 'pan' | 'select';

export interface WorkflowMacroNode {
  id: string;
  type?: string;
  position: { x: number; y: number };
  data: Partial<CanvasNodeData>;
}

export interface WorkflowMacroEdge {
  id: string;
  source: string;
  target: string;
  type?: string;
  label?: string;
}

export interface WorkflowMacro {
  id: string;
  name: string;
  description: string;
  category: 'preset' | 'custom';
  tags?: string[];
  nodes: WorkflowMacroNode[];
  edges: WorkflowMacroEdge[];
  createdAt?: number;
}

export interface TextNodeInputImage {
  id: string;
  sourceNodeId: string;
  imageUrl: string;
  title?: string;
}

export interface CanvasTextNodeData extends Record<string, unknown> {
  inputImages?: TextNodeInputImage[];
  modelProviderId?: string;
  title: string;
  inputImageUrl?: string;
  /** 用户写进浮层的指令/文本 */
  prompt?: string;
  extractedPrompt: string;
  extractedPromptZh?: string;
  analysis?: string;
  /** 是否已经运行过至少一次；运行后框里才显示内容 */
  hasRun?: boolean;
  status: NodeStatus;
  statusText?: string;
  error?: string;
  model?: string;
  width?: number;
  height?: number;
  createdAt: number;
  parentId?: string;
  [key: string]: unknown;
}


