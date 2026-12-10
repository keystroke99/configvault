import type { ConfigValue } from '../types';
import { formatValue, isObject, REDACTED } from '../utils';
import { Badge } from './ui';

function Leaf({ name, value, depth }: { name: string; value: ConfigValue; depth: number }) {
  const redacted = value === REDACTED;
  return (
    <div className="tree-row" style={{ paddingLeft: 12 + depth * 20 }}>
      <span className="tree-key">{name}</span>
      <span className={`tree-value${redacted ? ' tree-value-redacted' : ''}`}>{formatValue(value)}</span>
      {redacted && <Badge tone="info">redacted</Badge>}
    </div>
  );
}

function Node({ name, value, depth }: { name: string; value: ConfigValue; depth: number }) {
  if (isObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return <Leaf name={name} value={value} depth={depth} />;
    return (
      <div className="tree-group">
        <div className="tree-group-name" style={{ paddingLeft: 12 + depth * 20 }}>
          <span className="tree-caret">▾</span> {name}
          <span className="muted tree-meta">{entries.length} keys</span>
        </div>
        {entries.map(([key, child]) => (
          <Node key={key} name={key} value={child} depth={depth + 1} />
        ))}
      </div>
    );
  }
  return <Leaf name={name} value={value} depth={depth} />;
}

export function ConfigTree({ config }: { config: Record<string, ConfigValue> }) {
  return (
    <div className="tree">
      {Object.entries(config).map(([key, value]) => (
        <Node key={key} name={key} value={value} depth={0} />
      ))}
    </div>
  );
}
