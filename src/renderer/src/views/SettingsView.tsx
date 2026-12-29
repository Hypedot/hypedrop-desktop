import React from 'react';
import { Search, ChevronRight } from 'lucide-react';

export default function SettingsView({ ctx }: { ctx: any }) {
  const { activeView, 
    settingsSearch, handleSettingsSearch, filteredSettingsGroups, settingsTab,
    setSettingsTab, normalizedSettingsSearch, settingsItems, visibleSettingsTabs,
    renderSettingsCard
  } = ctx;

  if (activeView !== 'settings') return null;

  return (
    <div className="w-full max-w-6xl mx-auto flex min-h-[calc(100vh-120px)] bg-[#0D0E12] border border-[#1A1C23] rounded-2xl overflow-hidden">
      <aside className="w-[240px] flex-shrink-0 bg-[#060709] border-r border-[#1A1C23] p-4 flex flex-col gap-4">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5E626F]" />
          <input
            value={settingsSearch}
            onChange={e => handleSettingsSearch(e.target.value)}
            placeholder="Search Settings..."
            className="w-full bg-[#0D0E12] border border-[#2D3039] rounded-lg py-2 pl-9 pr-3 text-xs text-white placeholder:text-[#5E626F]"
          />
        </div>
        <div className="flex-1 overflow-y-auto space-y-4">
          {filteredSettingsGroups.map((group: any) => (
            <div key={group.category}>
              <p className="px-2 mb-1 text-[10px] font-bold tracking-widest text-[#5E626F]">{group.category}</p>
              <div className="space-y-1">
                {group.items.map((item: any) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSettingsTab(item.id);
                      handleSettingsSearch('');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs transition-colors ${settingsTab === item.id && !normalizedSettingsSearch ? 'bg-cyan-600/15 text-cyan-300 border border-cyan-500/20' : 'text-[#A1A4B0] hover:bg-[#1A1C23] hover:text-white'}`}
                  >
                    <span>{item.label}</span>
                    <ChevronRight size={13} />
                  </button>
                ))}
              </div>
            </div>
          ))}
          {filteredSettingsGroups.length === 0 && (
            <p className="px-2 text-xs text-[#5E626F]">No settings found.</p>
          )}
        </div>
      </aside>
      <div className="flex-1 p-6 overflow-y-auto">
        <div className="mb-5">
          <h2 className="text-xl font-bold">Settings</h2>
          <p className="text-xs text-[#5E626F] mt-1">
            {normalizedSettingsSearch ? `Search results for "${settingsSearch.trim()}"` : settingsItems.find((item: any) => item.id === settingsTab)?.label}
          </p>
        </div>
        {visibleSettingsTabs.length > 0 ? (
          <div className="space-y-4">
            {visibleSettingsTabs.map((tab: string) => (
              <div key={tab}>{renderSettingsCard(tab)}</div>
            ))}
          </div>
        ) : (
          <div className="p-5 bg-[#1A1C23] border border-[#2D3039] rounded-xl text-sm text-[#5E626F]">
            No matching settings.
          </div>
        )}
      </div>
    </div>
  );
}
