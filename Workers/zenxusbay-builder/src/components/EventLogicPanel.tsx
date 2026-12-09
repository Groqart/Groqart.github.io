import React from 'react';
import { GitBranch, Plus, Trash2, Zap } from 'lucide-react';
import {
  AutomationActionType,
  AutomationOperator,
  AutomationTrigger,
  Locale,
  StoreAutomationRule,
} from '../engine/types';
import { tr } from '../i18n/translations';

interface EventLogicPanelProps {
  rules: StoreAutomationRule[];
  triggeredRuleIds: string[];
  locale: Locale;
  onAddRule: (preset?: Omit<StoreAutomationRule, 'id'>) => void;
  onUpdateRule: (ruleId: string, patch: Partial<StoreAutomationRule>) => void;
  onDeleteRule: (ruleId: string) => void;
}

export const EventLogicPanel: React.FC<EventLogicPanelProps> = ({
  rules,
  triggeredRuleIds,
  locale,
  onAddRule,
  onUpdateRule,
  onDeleteRule,
}) => {
  return (
    <div data-testid="event-logic-panel" className="h-full flex flex-col bg-[#0E1014] text-zinc-200">
      <div className="px-3 py-1.5 border-b border-white/[0.07] bg-[#14171D] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <GitBranch className="w-3.5 h-3.5 text-violet-400" />
          <span className="text-xs font-semibold text-white">
            {tr(locale, 'dockTabEventLogic')}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-mono text-zinc-300">
            {rules.length} {locale === 'ru' ? 'правил' : 'rules'}
          </span>
        </div>

        <button
          type="button"
          data-testid="add-automation-rule-btn"
          onClick={() => onAddRule()}
          className="px-2.5 py-1 rounded bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-semibold flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{locale === 'ru' ? 'Новое правило' : 'New Rule'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {rules.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-zinc-500 text-xs gap-2 p-6 text-center">
            <GitBranch className="w-5 h-5 text-zinc-600" />
            <p>
              {locale === 'ru'
                ? 'Нет активных триггеров. Добавьте правило автоматизации для корзины или промо-полосы.'
                : 'No automation rules yet. Add a reactive trigger for cart thresholds, promos, or card styles.'}
            </p>
          </div>
        ) : (
          rules.map((rule) => {
            const isTriggered = triggeredRuleIds.includes(rule.id);
            return (
              <div
                key={rule.id}
                data-testid={`automation-rule-${rule.id}`}
                className={`p-3 rounded-lg border transition-colors ${
                  isTriggered
                    ? 'bg-emerald-950/25 border-emerald-500/40'
                    : 'bg-[#14171D] border-white/[0.08]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => onUpdateRule(rule.id, { enabled: e.target.checked })}
                      aria-label={`Enable rule ${rule.name}`}
                      className="accent-violet-500 w-3.5 h-3.5"
                    />
                    <input
                      type="text"
                      value={rule.name}
                      onChange={(e) => onUpdateRule(rule.id, { name: e.target.value })}
                      className="bg-[#0B0D11] border border-white/[0.08] rounded px-2 py-1 text-xs font-medium text-white flex-1 min-w-0 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isTriggered && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-[10px] font-mono">
                        <Zap className="w-2.5 h-2.5" />
                        ACTIVE
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      aria-label={`Delete rule ${rule.name}`}
                      className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-rose-500/15"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11px]">
                  <select
                    value={rule.trigger}
                    onChange={(e) =>
                      onUpdateRule(rule.id, { trigger: e.target.value as AutomationTrigger })
                    }
                    className="bg-[#0B0D11] border border-white/[0.08] rounded px-2 py-1 text-zinc-200 focus:outline-none"
                  >
                    <option value="onCartTotalChanged">onCartTotalChanged</option>
                    <option value="onProductStockLow">onProductStockLow</option>
                    <option value="onPromoApplied">onPromoApplied</option>
                    <option value="onPageLoad">onPageLoad</option>
                  </select>

                  <select
                    value={rule.operator}
                    onChange={(e) =>
                      onUpdateRule(rule.id, { operator: e.target.value as AutomationOperator })
                    }
                    className="bg-[#0B0D11] border border-white/[0.08] rounded px-2 py-1 text-zinc-200 font-mono focus:outline-none"
                  >
                    <option value="gt">&gt; (gt)</option>
                    <option value="lt">&lt; (lt)</option>
                    <option value="eq">= (eq)</option>
                    <option value="contains">contains</option>
                  </select>

                  <input
                    type="text"
                    value={rule.thresholdValue}
                    onChange={(e) => onUpdateRule(rule.id, { thresholdValue: e.target.value })}
                    placeholder="Threshold"
                    className="bg-[#0B0D11] border border-white/[0.08] rounded px-2 py-1 text-zinc-200 font-mono focus:outline-none"
                  />

                  <select
                    value={rule.action}
                    onChange={(e) =>
                      onUpdateRule(rule.id, { action: e.target.value as AutomationActionType })
                    }
                    className="bg-[#0B0D11] border border-white/[0.08] rounded px-2 py-1 text-zinc-200 focus:outline-none"
                  >
                    <option value="showPromoTicker">showPromoTicker</option>
                    <option value="switchCardPreset">switchCardPreset</option>
                    <option value="applyFreeShipping">applyInstantBonus</option>
                    <option value="highlightSection">highlightSection</option>
                  </select>

                  <input
                    type="text"
                    value={rule.actionPayload}
                    onChange={(e) => onUpdateRule(rule.id, { actionPayload: e.target.value })}
                    placeholder="Action payload"
                    className="bg-[#0B0D11] border border-white/[0.08] rounded px-2 py-1 text-zinc-200 focus:outline-none"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
