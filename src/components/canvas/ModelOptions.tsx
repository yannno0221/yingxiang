import { useSettingsStore } from '../../store/settingsStore';
import { MODEL_CATEGORY_LABELS, modelChoiceKey, type ModelChoice } from '../../services/modelProviders';
import type { ModelCategory } from '../../types';
import { NodeParamOption } from './NodeParamChip';

export function ModelOptions({ category, choices, current, onPick }: {
  category: ModelCategory;
  choices: ModelChoice[];
  current?: ModelChoice;
  onPick: (choice: ModelChoice) => void;
}) {
  const openSettings = useSettingsStore((state) => state.setSettingsOpen);
  if (!choices.length) {
    return (
      <button type="button" data-close-popover className="w-full rounded-md p-2 text-left text-xs text-[var(--color-ink-2)] hover:bg-[var(--color-toolbar-hover)]"
        onClick={() => openSettings(true, 'api', category)}>
        前往模型管理启用{MODEL_CATEGORY_LABELS[category]}
      </button>
    );
  }
  return (
    <div className="max-h-48 space-y-0.5 overflow-y-auto">
      {choices.map((choice) => (
        <NodeParamOption
          key={modelChoiceKey(choice.providerId, choice.model.id)}
          selected={choice.providerId === current?.providerId && choice.model.id === current?.model.id}
          title={choice.label}
          variant="row"
          onClick={() => onPick(choice)}
        >
          {choice.model.id}
        </NodeParamOption>
      ))}
    </div>
  );
}
