import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Info,
  Search,
  Terminal,
  Trash2,
  Webhook,
  XCircle,
} from 'lucide-react';
import { Locale } from '../engine/types';
import {
  eventLogger,
  filterLogEntries,
  LogEntry,
  LogLevel,
} from '../engine/eventLogger';
import { tr } from '../i18n/translations';

interface OutputLogPanelProps {
  locale: Locale;
}

export const OutputLogPanel: React.FC<OutputLogPanelProps> = ({ locale }) => {
  const entries = useSyncExternalStore(
    eventLogger.subscribe,
    eventLogger.getEntries,
    eventLogger.getEntries,
  );
  const [levelFilter, setLevelFilter] = useState<LogLevel | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const counts = useMemo(() => {
    const map = { all: entries.length, info: 0, warn: 0, error: 0, webhook: 0 };
    for (const e of entries) {
      map[e.level] += 1;
    }
    return map;
  }, [entries]);

  const filtered = useMemo(
    () => filterLogEntries(entries, levelFilter, searchQuery),
    [entries, levelFilter, searchQuery],
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderLevelIcon = (level: LogEntry['level']) => {
    switch (level) {
      case 'error':
        return <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
      case 'warn':
        return <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      case 'webhook':
        return <Webhook className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
      default:
        return <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
    }
  };

  const levelBadgeClass = (level: LogEntry['level']) => {
    switch (level) {
      case 'error':
        return 'text-rose-300 bg-rose-500/15 border-rose-500/30';
      case 'warn':
        return 'text-amber-300 bg-amber-500/15 border-amber-500/30';
      case 'webhook':
        return 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';
      default:
        return 'text-sky-300 bg-sky-500/15 border-sky-500/30';
    }
  };

  return (
    <div data-testid="output-log-panel" className="h-full flex flex-col bg-[#0E1014]">
      <div className="px-3 py-1.5 border-b border-white/[0.07] bg-[#14171D] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1" role="group" aria-label="Log level filter">
          {(
            [
              { id: 'all', label: locale === 'ru' ? 'Все' : 'All' },
              { id: 'info', label: 'Info' },
              { id: 'warn', label: 'Warn' },
              { id: 'error', label: 'Error' },
              { id: 'webhook', label: 'Webhook' },
            ] as const
          ).map((item) => {
            const active = levelFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`log-filter-${item.id}`}
                onClick={() => setLevelFilter(item.id)}
                className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600/25 text-white border border-blue-500/40'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.05] border border-transparent'
                }`}
              >
                <span>{item.label}</span>
                <span className="font-mono tabular-nums text-[10px] text-zinc-400">
                  {counts[item.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr(locale, 'outputLogSearch')}
              aria-label={tr(locale, 'outputLogSearch')}
              className="w-full bg-[#0B0D11] border border-white/[0.08] rounded pl-7 pr-2 py-1 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
            />
          </div>
          <button
            type="button"
            data-testid="clear-output-log-btn"
            onClick={() => eventLogger.clear()}
            className="px-2.5 py-1 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] font-medium text-zinc-300 flex items-center gap-1 whitespace-nowrap"
          >
            <Trash2 className="w-3 h-3" />
            <span>{tr(locale, 'clearLogsBtn')}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto font-mono text-[11px] divide-y divide-white/[0.04]">
        {filtered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-zinc-500 p-6 text-center gap-2">
            <Terminal className="w-5 h-5 text-zinc-600" />
            <p className="font-sans text-xs">{tr(locale, 'noLogsYet')}</p>
          </div>
        ) : (
          [...filtered].reverse().map((entry) => {
            const hasPayload = entry.payload !== undefined;
            const expanded = Boolean(expandedIds[entry.id]);
            return (
              <div
                key={entry.id}
                data-testid={`log-entry-${entry.level}`}
                className="px-3 py-1.5 hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-start gap-2">
                  <span className="text-zinc-500 tabular-nums shrink-0 pt-0.5">
                    {entry.timestamp}
                  </span>
                  <span className="pt-0.5 shrink-0">{renderLevelIcon(entry.level)}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded border text-[10px] uppercase shrink-0 ${levelBadgeClass(entry.level)}`}
                  >
                    {entry.level}
                  </span>
                  <span className="text-zinc-400 shrink-0">[{entry.source}]</span>
                  <span className="text-zinc-200 flex-1 break-words font-sans text-xs">
                    {entry.message}
                  </span>
                  {hasPayload && (
                    <button
                      type="button"
                      onClick={() => toggleExpand(entry.id)}
                      aria-label={expanded ? 'Collapse JSON payload' : 'Expand JSON payload'}
                      className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] text-zinc-300 flex items-center gap-1 shrink-0"
                    >
                      {expanded ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                      <span>JSON</span>
                    </button>
                  )}
                </div>
                {hasPayload && expanded && (
                  <pre
                    data-testid="log-json-payload"
                    className="mt-1.5 ml-[76px] p-2.5 rounded bg-[#090B0E] border border-white/[0.08] text-[11px] text-emerald-300 overflow-x-auto max-h-48"
                  >
                    {JSON.stringify(entry.payload, null, 2)}
                  </pre>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
