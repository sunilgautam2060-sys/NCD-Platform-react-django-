import { useState } from 'react';
import type { ReactNode } from 'react';

export interface DashboardPanel {
  id: string;
  label: string;
}

function readHiddenPanels(storageKey: string, panels: DashboardPanel[]): string[] {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return [];
    const values: unknown = JSON.parse(saved);
    if (!Array.isArray(values)) return [];
    const validIds = new Set(panels.map((panel) => panel.id));
    return values.filter((value): value is string => typeof value === 'string' && validIds.has(value));
  } catch {
    return [];
  }
}

export function useDashboardPanels(storageKey: string, panels: DashboardPanel[]) {
  const [hiddenPanelIds, setHiddenPanelIds] = useState(() => readHiddenPanels(storageKey, panels));

  const setPanelVisible = (panelId: string, visible: boolean) => {
    setHiddenPanelIds((current) => {
      const next = visible
        ? current.filter((id) => id !== panelId)
        : current.includes(panelId) ? current : [...current, panelId];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Keep the current view usable when browser storage is unavailable.
      }
      return next;
    });
  };

  const resetPanels = () => {
    setHiddenPanelIds([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Reset still applies to the current view when storage is unavailable.
    }
  };

  return { hiddenPanelIds, setPanelVisible, resetPanels };
}

export function DashboardSectionManager({
  panels,
  hiddenPanelIds,
  onSetVisible,
  onReset,
}: {
  panels: DashboardPanel[];
  hiddenPanelIds: string[];
  onSetVisible: (panelId: string, visible: boolean) => void;
  onReset: () => void;
}) {
  const hiddenCount = hiddenPanelIds.length;
  return (
    <details className="dashboard-section-manager">
      <summary>Manage dashboard sections{hiddenCount > 0 ? ` · ${hiddenCount} hidden` : ''}</summary>
      <div className="dashboard-section-manager-panel" role="group" aria-label="Dashboard sections">
        {panels.map((panel) => (
          <label key={panel.id}>
            <input
              type="checkbox"
              checked={!hiddenPanelIds.includes(panel.id)}
              onChange={(event) => onSetVisible(panel.id, event.target.checked)}
            />
            Show {panel.label}
          </label>
        ))}
        {hiddenCount > 0 && <button type="button" className="text-button" onClick={onReset}>Restore all sections</button>}
      </div>
    </details>
  );
}

export function HideDashboardSectionButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="text-button dashboard-hide-section" onClick={onClick}>Hide {label} from dashboard</button>;
}

export function DashboardOverflow({ count, itemLabel, children }: { count: number; itemLabel: string; children: ReactNode }) {
  if (count <= 0) return null;
  const label = count === 1 ? itemLabel : `${itemLabel}s`;
  return (
    <details className="dashboard-overflow">
      <summary>
        <span className="dashboard-overflow-expand-label">Show {count} more {label}</span>
        <span className="dashboard-overflow-collapse-label">Show fewer</span>
      </summary>
      <div className="dashboard-overflow-items">{children}</div>
    </details>
  );
}
