import React from 'react';
import { Search } from 'lucide-react';

export default function SettingsView({ ctx }: { ctx: any }) {
  const { activeView, 
    settingsSearch, handleSettingsSearch, filteredSettingsGroups, settingsTab,
    setSettingsTab, normalizedSettingsSearch, settingsItems, visibleSettingsTabs,
    renderSettingsCard
  } = ctx;

  if (activeView !== 'settings') return null;

  return (
    <div className="flex w-full items-start gap-10">
      <aside className="sticky top-0 flex w-[230px] flex-shrink-0 flex-col gap-6">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-dim" />
          <input
            value={settingsSearch}
            onChange={e => handleSettingsSearch(e.target.value)}
            placeholder="Search settings"
            className="h-10 w-full rounded-xl bg-well pl-10 pr-3 text-sm"
          />
        </div>
        <div className="flex-1 overflow-y-auto space-y-4">
          {filteredSettingsGroups.map((group: any) => (
            <div key={group.category}>
              <p className="mb-1 px-3 text-xs text-dim">{group.category}</p>
              <div className="space-y-1">
                {group.items.map((item: any) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSettingsTab(item.id);
                      handleSettingsSearch('');
                    }}
                    className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${settingsTab === item.id && !normalizedSettingsSearch ? 'bg-raised text-chalk' : 'text-soft hover:bg-surface hover:text-chalk'}`}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {filteredSettingsGroups.length === 0 && (
            <p className="px-2 text-xs text-dim">No settings found.</p>
          )}
        </div>
      </aside>
      <div className="min-w-0 max-w-[860px] flex-1">
        <h1 className="sr-only">Settings</h1>
        {normalizedSettingsSearch && <p className="mb-5 text-sm text-soft">Results for "{settingsSearch.trim()}"</p>}
        {visibleSettingsTabs.length > 0 ? (
          <div className="space-y-4">
            {visibleSettingsTabs.map((tab: string) => (
              <div key={tab}>{renderSettingsCard(tab)}</div>
            ))}
          </div>
        ) : (
          <div className="p-5 bg-surface border border-line rounded-xl text-sm text-dim">
            No matching settings.
          </div>
        )}
      </div>
    </div>
  );
}
