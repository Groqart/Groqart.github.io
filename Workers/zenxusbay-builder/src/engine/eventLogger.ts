export type LogLevel = 'info' | 'warn' | 'error' | 'webhook';

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  source: string;
  message: string;
  payload?: unknown;
}

type LogListener = () => void;

const MAX_LOG_ENTRIES = 300;

function formatTimestamp(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

export class EventLogger {
  private entries: LogEntry[] = [];
  private listeners = new Set<LogListener>();
  private entryListeners = new Set<(entry: LogEntry) => void>();
  private seq = 0;

  subscribe = (listener: LogListener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  onEntry = (listener: (entry: LogEntry) => void): (() => void) => {
    this.entryListeners.add(listener);
    return () => {
      this.entryListeners.delete(listener);
    };
  };

  private emit() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  getEntries = (): LogEntry[] => {
    return this.entries;
  };

  log(level: LogLevel, source: string, message: string, payload?: unknown): LogEntry {
    this.seq += 1;
    const entry: LogEntry = {
      id: `log-${Date.now().toString(36)}-${this.seq}`,
      timestamp: formatTimestamp(),
      level,
      source,
      message,
      payload,
    };
    this.entries = [...this.entries.slice(-(MAX_LOG_ENTRIES - 1)), entry];
    this.emit();
    for (const listener of this.entryListeners) {
      try {
        listener(entry);
      } catch {
        // isolate subscriber errors
      }
    }
    return entry;
  }

  info(source: string, message: string, payload?: unknown): LogEntry {
    return this.log('info', source, message, payload);
  }

  warn(source: string, message: string, payload?: unknown): LogEntry {
    return this.log('warn', source, message, payload);
  }

  error(source: string, message: string, payload?: unknown): LogEntry {
    return this.log('error', source, message, payload);
  }

  webhook(source: string, message: string, payload?: unknown): LogEntry {
    return this.log('webhook', source, message, payload);
  }

  clear(): void {
    this.entries = [];
    this.emit();
  }
}

export function filterLogEntries(
  entries: LogEntry[],
  levelFilter: LogLevel | 'all',
  query: string,
): LogEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (levelFilter !== 'all' && entry.level !== levelFilter) {
      return false;
    }
    if (!q) return true;
    const payloadText =
      entry.payload !== undefined ? JSON.stringify(entry.payload).toLowerCase() : '';
    return (
      entry.message.toLowerCase().includes(q) ||
      entry.source.toLowerCase().includes(q) ||
      payloadText.includes(q)
    );
  });
}

export const eventLogger = new EventLogger();
