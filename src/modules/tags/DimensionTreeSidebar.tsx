// src/modules/tags/DimensionTreeSidebar.tsx
// Sidebar Tab: 维度树 (26-ui-redesign F3: B→A 升级)

import { ChevronDown, ChevronRight } from 'lucide-react';
import { useTagStore } from '@shared/stores/tagStore';

export default function DimensionTreeSidebar() {
  const dimensions = useTagStore((s) => s.dimensions);
  const tags = useTagStore((s) => s.tags);
  const selectedTagId = useTagStore((s) => s.selectedTagId);
  const expandedDimensions = useTagStore((s) => s.expandedDimensions);
  const setSelectedTagId = useTagStore((s) => s.setSelectedTagId);
  const toggleDimension = useTagStore((s) => s.toggleDimension);

  return (
    <div className="flex-1 overflow-y-auto py-1" data-scroll-region="sidebar">
      {dimensions.map((dim) => {
        const dimTags = tags.filter((t) => t.dimensionId === dim.id);
        const expanded = expandedDimensions.has(dim.id);
        return (
          <div key={dim.id}>
            <button
              onClick={() => toggleDimension(dim.id)}
              className="w-full flex items-center gap-1.5 h-7 px-2 text-xs text-sidebar-foreground hover:bg-hover transition-colors"
            >
              {expanded ? (
                <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
              ) : (
                <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
              )}
              <span className="truncate flex-1 text-left font-medium">{dim.name}</span>
              <span className="text-[10px] text-muted-foreground shrink-0">{dimTags.length} 标签</span>
            </button>
            {expanded && (
              <div className="pl-5">
                {dimTags.map((tag) => (
                  <button
                    key={tag.id}
                    onClick={() => setSelectedTagId(tag.id)}
                    className={`w-full flex items-center gap-1.5 h-6 px-2 text-xs transition-colors ${
                      selectedTagId === tag.id
                        ? 'bg-accent text-foreground'
                        : 'text-sidebar-foreground hover:bg-hover'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: tag.color }} />
                    <span className="truncate flex-1 text-left">{tag.name}</span>
                    <span className="text-[10px] text-muted-foreground shrink-0">{tag.assetCount}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
