import { useState, type FormEvent, type ReactNode } from 'react';
import { Activity, ArrowLeft, Boxes, ChevronRight, Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import { AIService } from '../../services/api';
import { MODEL_CATEGORY_LABELS } from '../../services/modelProviders';
import { useSettingsStore } from '../../store/settingsStore';
import type { ModelCategory, ModelProvider } from '../../types';

const categories = ['image', 'agent', 'text'] as const;
const emptyProviders: ModelProvider[] = [];
const surface = 'rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-2)]';
const primary = 'inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-md bg-[var(--color-accent)] px-3 text-xs font-semibold text-[var(--color-accent-ink)] disabled:opacity-40';
const secondary = 'inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-md border border-[var(--color-rule)] px-3 text-xs font-medium hover:bg-[var(--color-paper-3)] disabled:opacity-40';
const field = 'min-h-9 min-w-0 w-full rounded-md border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-3 text-sm text-[var(--color-ink)]';
const muted = 'text-xs text-[var(--color-muted)]';

function newProvider(category: ModelCategory): ModelProvider {
  return {
    id: globalThis.crypto?.randomUUID?.() || 'provider-' + Date.now() + '-' + Math.random().toString(36).slice(2),
    category,
    name: '',
    baseUrl: '',
    apiKey: '',
    protocol: 'openai-compatible',
    enabled: true,
    models: [],
    enabledModelIds: [],
  };
}

function ProviderEditor({ initial, onSave, onRemove, onBack }: {
  initial: ModelProvider;
  onSave: (provider: ModelProvider) => void;
  onRemove?: () => void;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [query, setQuery] = useState('');
  const [customModel, setCustomModel] = useState('');
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<'neutral' | 'ok' | 'bad'>('neutral');
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const enabled = new Set(draft.enabledModelIds);
  const filtered = draft.models.filter(({ id }) => id.toLowerCase().includes(query.toLowerCase().trim()));

  const getApiSettings = () => {
    if (!draft.baseUrl.trim() || !draft.apiKey.trim()) throw new Error('请填写 API 地址和 API Key。');
    const baseUrl = AIService.normalizeBaseUrl(draft.baseUrl).replace(/\/(models|chat\/completions|images\/(generations|edits)|messages)$/, '');
    return { baseUrl, apiKey: draft.apiKey.trim(), protocol: draft.protocol };
  };

  const testConnectivity = async () => {
    setMessage('');
    setMessageTone('neutral');
    setTesting(true);
    try {
      const api = getApiSettings();
      const probeModel = draft.enabledModelIds[0] || draft.models[0]?.id || customModel.trim() || undefined;
      const result =
        draft.category === 'image'
          ? await AIService.testImageApiConnection({ apiKey: api.apiKey, baseUrl: api.baseUrl, model: probeModel })
          : draft.category === 'text'
            ? await AIService.testTextApiConnection({ apiKey: api.apiKey, baseUrl: api.baseUrl, protocol: api.protocol, model: probeModel })
            : await AIService.testAgentApiConnection({ apiKey: api.apiKey, baseUrl: api.baseUrl, protocol: api.protocol, model: probeModel });
      setMessageTone(result.ok ? 'ok' : 'bad');
      setMessage(result.message);
    } catch (error) {
      setMessageTone('bad');
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setTesting(false);
    }
  };

  const refresh = async () => {
    setMessage('');
    setMessageTone('neutral');
    setLoading(true);
    try {
      const api = getApiSettings();
      const result = await AIService.fetchAvailableModels(api);
      setMessageTone(result.ok ? 'ok' : 'bad');
      setMessage(result.message);
      if (!result.ok) return;
      setDraft((current) => {
        const previous = new Map(current.models.map((model) => [model.id, model]));
        const fetched = result.models.map((id) => ({
          id,
          imageCapabilities: current.category === 'image' && result.capabilities && Object.prototype.hasOwnProperty.call(result.capabilities, id) ? result.capabilities[id] : undefined,
          contextWindow: previous.get(id)?.contextWindow ?? result.contextWindows?.[id],
          reasoningEfforts: result.reasoningEfforts?.[id] ?? previous.get(id)?.reasoningEfforts,
        }));
        const fetchedIds = new Set(result.models);
        const selected = new Set(current.enabledModelIds);
        const retained = current.models.filter((model) => selected.has(model.id) && !fetchedIds.has(model.id));
        return { ...current, models: [...fetched, ...retained] };
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  };

  const addCustom = () => {
    const id = customModel.trim();
    if (!id) return;
    setDraft((current) => ({
      ...current,
      models: current.models.some((model) => model.id === id) ? current.models : [...current.models, { id }],
      enabledModelIds: Array.from(new Set([...current.enabledModelIds, id])),
    }));
    setQuery('');
    setCustomModel('');
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const name = draft.name.trim();
      if (!name) throw new Error('请填写供应商名称。');
      if (!draft.enabledModelIds.length && !onRemove) throw new Error('请选择至少一个模型。');
      onSave({ ...draft, ...getApiSettings(), name, enabled: draft.enabled && !!draft.enabledModelIds.length });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <form onSubmit={save} className={surface + ' overflow-hidden'}>
      <div className="flex items-center gap-3 border-b border-[var(--color-rule)] px-4 py-3">
        <button type="button" aria-label="返回供应商列表" onClick={onBack} className={secondary + ' !px-2.5'}><ArrowLeft size={16} /></button>
        <h3 className="text-sm font-semibold text-[var(--color-ink)]">{onRemove ? initial.name : '添加供应商'}</h3>
      </div>

      <fieldset disabled={loading || testing} className="min-w-0 space-y-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-xs font-medium">
            供应商名称
            <input className={field} required maxLength={80} value={draft.name} placeholder="例如 coco" onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </label>
          {draft.category !== 'image' && (
            <label className="grid gap-1.5 text-xs font-medium">
              API 协议
              <select className={field} value={draft.protocol} onChange={(event) => setDraft({
                ...draft, protocol: event.target.value === 'anthropic-claude' ? 'anthropic-claude' : 'openai-compatible', models: [], enabledModelIds: [],
              })}>
                <option value="openai-compatible">OpenAI 兼容</option>
                <option value="anthropic-claude">Anthropic Claude</option>
              </select>
            </label>
          )}
          <label className="grid gap-1.5 text-xs font-medium">
            API 地址
            <input className={field + ' font-mono'} required value={draft.baseUrl} placeholder="https://api.example.com/v1" onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value, models: [], enabledModelIds: [] })} />
          </label>
          <label className="grid gap-1.5 text-xs font-medium">
            API Key
            <input className={field + ' font-mono'} required type="password" autoComplete="off" value={draft.apiKey} onChange={(event) => setDraft({ ...draft, apiKey: event.target.value })} />
          </label>
        </div>

        <div className="space-y-2.5 border-t border-[var(--color-rule)] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold">可选模型 <span className={muted + ' ml-1 font-mono'}>{enabled.size} / {draft.models.length}</span></h4>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="provider-test-connectivity-btn"
                aria-label="测试 API 连通性"
                title="测试 API 连通性"
                className={secondary + ' !px-2.5'}
                onClick={() => void testConnectivity()}
                disabled={!draft.baseUrl.trim() || !draft.apiKey.trim() || testing || loading}
              >
                {testing ? <Loader2 size={14} className="animate-spin" /> : <Activity size={14} />}
              </button>
              <button type="button" className={secondary} onClick={() => void refresh()} disabled={!draft.baseUrl.trim() || !draft.apiKey.trim() || loading || testing}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />{loading ? '正在拉取…' : '拉取模型'}
              </button>
            </div>
          </div>
          {draft.models.length > 0 && (
            <div className="space-y-2">
              <label className="relative block">
                <Search size={14} className="pointer-events-none absolute left-3 top-3 text-[var(--color-muted)]" />
                <input className={field + ' pl-9'} type="search" aria-label="搜索可选模型" placeholder="搜索模型" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              <div className="max-h-56 divide-y divide-[var(--color-rule)] overflow-auto rounded-lg border border-[var(--color-rule)]">
                {filtered.length ? filtered.map((model) => (
                  <div key={model.id} className="flex min-h-10 items-center gap-2 px-3 py-1">
                    <label className="flex min-w-0 flex-1 items-center gap-2 text-xs">
                      <input
                        type="checkbox" className="h-4 w-4 shrink-0 accent-[var(--color-accent)]"
                        checked={enabled.has(model.id)}
                        onChange={(event) => setDraft({
                          ...draft, enabledModelIds: event.target.checked ? [...draft.enabledModelIds, model.id] : draft.enabledModelIds.filter((id) => id !== model.id),
                        })}
                      />
                      <span className="break-all font-mono">{model.id}</span>
                    </label>
                    {draft.category === 'agent' && enabled.has(model.id) && (
                      <input
                        type="number" min={1} step={1} className={field + ' !min-h-7 !w-24 !px-1.5 !text-xs font-mono'}
                        aria-label={'上下文窗口 ' + model.id} title="上下文窗口（Token）" placeholder="窗口 Token"
                        value={model.contextWindow ?? ''}
                        onChange={(event) => {
                          const value = event.target.valueAsNumber;
                          const contextWindow = Number.isSafeInteger(value) && value > 0 ? value : undefined;
                          setDraft({ ...draft, models: draft.models.map((entry) => entry.id === model.id ? { ...entry, contextWindow } : entry) });
                        }}
                      />
                    )}
                  </div>
                )) : <p className={muted + ' p-3'}>没有匹配的模型。</p>}
              </div>
            </div>
          )}
          <div className="flex items-center gap-2">
            <input className={field + ' font-mono'} aria-label="手动添加模型 ID" value={customModel} placeholder="手动添加模型 ID" onChange={(event) => setCustomModel(event.target.value)} onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                addCustom();
              }
            }} />
            <button type="button" className={secondary} disabled={!customModel.trim()} onClick={addCustom}><Plus size={14} />添加</button>
          </div>
          {message && (
            <p
              role="status"
              data-testid="provider-status-message"
              className={`text-xs break-words ${
                messageTone === 'bad'
                  ? 'text-[var(--color-bad)]'
                  : messageTone === 'ok'
                    ? 'text-[var(--color-ink)]'
                    : 'text-[var(--color-muted)]'
              }`}
            >
              {message}
            </p>
          )}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-rule)] px-4 py-3">
        {onRemove && <button type="button" className={secondary + ' mr-auto'} onClick={() => confirmRemove ? onRemove() : setConfirmRemove(true)}>{confirmRemove ? '确认移除供应商' : '移除供应商'}</button>}
        <button type="button" className={secondary} onClick={onBack}>取消</button>
        <button type="submit" className={primary} disabled={loading || testing || (!onRemove && !enabled.size)}>{onRemove ? '保存配置' : '保存并启用'}</button>
      </div>
    </form>
  );
}

export function ModelManagement({ imageRuntime, agentRuntime }: {
  imageRuntime: ReactNode;
  agentRuntime: ReactNode;
}) {
  const providers = useSettingsStore((state) => state.modelProviders ?? emptyProviders);
  const category = useSettingsStore((state) => state.modelSettingsCategory);
  const setCategory = useSettingsStore((state) => state.setModelSettingsCategory);
  const [editor, setEditor] = useState<ModelProvider | null>(null);
  const categoryProviders = providers.filter((provider) => provider.category === category);
  const current = editor?.category === category ? editor : null;

  const saveProvider = (provider: ModelProvider) => {
    const { modelProviders = [], updateSettings } = useSettingsStore.getState();
    const next = modelProviders.some((entry) => entry.id === provider.id)
      ? modelProviders.map((entry) => entry.id === provider.id ? provider : entry)
      : [...modelProviders, provider];
    void updateSettings({ modelProviders: next });
  };

  const removeProvider = (id: string) => {
    const { modelProviders = [], updateSettings } = useSettingsStore.getState();
    void updateSettings({ modelProviders: modelProviders.filter((provider) => provider.id !== id) });
    setEditor(null);
  };

  return (
    <section aria-label="模型管理" className="space-y-4 text-[var(--color-ink)]">
      <h2 className="text-lg font-semibold tracking-tight">模型管理</h2>
      <nav aria-label="模型分类" className="flex flex-wrap gap-1 border-b border-[var(--color-rule)] pb-2">
        {categories.map((item) => (
          <button key={item} type="button" aria-pressed={category === item} onClick={() => { setEditor(null); setCategory(item); }}
            className={`studio-seg-option border-transparent rounded-md px-3 py-2 text-xs font-medium ${category === item ? 'is-selected' : 'bg-transparent'}`}>
            {MODEL_CATEGORY_LABELS[item]}
          </button>
        ))}
      </nav>
      {current ? (
        <ProviderEditor key={current.id} initial={current} onBack={() => setEditor(null)}
          onSave={(provider) => { saveProvider(provider); setEditor(null); }}
          onRemove={providers.some((provider) => provider.id === current.id) ? () => removeProvider(current.id) : undefined} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">模型供应商 <span className={muted + ' ml-1 font-mono'}>{categoryProviders.length}</span></h3>
            <button type="button" className={primary} onClick={() => setEditor(newProvider(category))}><Plus size={15} />添加供应商</button>
          </div>
          {categoryProviders.length ? (
            <ul className={surface + ' divide-y divide-[var(--color-rule)]'}>
              {categoryProviders.map((provider) => (
                <li key={provider.id} className="flex items-center gap-2 px-3 py-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--color-rule)] text-[var(--color-ink-2)]"><Boxes size={17} /></span>
                  <button type="button" className="group flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md p-1 text-left hover:bg-[var(--color-paper-3)]" onClick={() => setEditor(provider)} aria-label={'配置供应商 ' + provider.name}>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{provider.name}</span>
                      <span className={muted + ' block truncate'}>{provider.baseUrl} · 已选 {provider.enabledModelIds.length} 个模型</span>
                    </span>
                    <ChevronRight size={15} className="shrink-0 text-[var(--color-muted)]" />
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-label={'启用供应商 ' + provider.name}
                    aria-checked={provider.enabled}
                    className="inline-flex h-8 shrink-0 items-center justify-center rounded-md px-1.5 hover:bg-[var(--color-paper-3)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
                    onClick={() => provider.enabledModelIds.length ? saveProvider({ ...provider, enabled: !provider.enabled }) : setEditor({ ...provider, enabled: true })}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                        provider.enabled
                          ? 'bg-[var(--color-accent)]'
                          : 'bg-[var(--color-paper-3)] ring-1 ring-inset ring-[var(--color-rule-2)]'
                      }`}
                    >
                      <span
                        className={`block h-4 w-4 rounded-full transition-transform duration-150 ${
                          provider.enabled
                            ? 'translate-x-4 bg-[var(--color-accent-ink)]'
                            : 'translate-x-0 bg-[var(--color-muted)]'
                        }`}
                      />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className={surface + ' p-4 text-xs text-[var(--color-muted)]'}>添加供应商后，拉取并勾选要启用的模型。</p>}
          {category === 'image' ? imageRuntime : category === 'agent' ? agentRuntime : null}
        </>
      )}
    </section>
  );
}
