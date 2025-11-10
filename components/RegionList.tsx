'use client';

import React from 'react';
import { Region } from '@/lib/supabase';
import { Check, AlertCircle, Edit3 } from 'lucide-react';

interface RegionListProps {
  regions: Region[];
  selectedRegionId: string | null;
  onRegionSelect: (regionId: string) => void;
  onTextChange: (regionId: string, text: string) => void;
}

export default function RegionList({
  regions,
  selectedRegionId,
  onRegionSelect,
  onTextChange,
}: RegionListProps) {
  if (regions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-500 dark:text-gray-400">
        <AlertCircle className="w-12 h-12 mb-4 opacity-50" />
        <p className="text-center">
          No text regions detected yet.
          <br />
          Click &quot;Detect Text&quot; to scan the image.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2 overflow-y-auto h-full">
      {regions.map((region, index) => {
        const isSelected = region.region_id === selectedRegionId;
        const isEdited = region.status === 'edited';
        const isLowConfidence = region.confidence && region.confidence < 0.7;

        return (
          <div
            key={region.region_id}
            className={`
              card cursor-pointer transition-all duration-200
              ${isSelected ? 'ring-2 ring-primary-500 shadow-lg' : 'hover:shadow-md'}
              ${isEdited ? 'border-l-4 border-green-500' : ''}
            `}
            onClick={() => onRegionSelect(region.region_id)}
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                  Region {index + 1}
                </span>
                {isEdited && (
                  <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                    <Check className="w-3 h-3" />
                    Edited
                  </span>
                )}
                {isLowConfidence && (
                  <span
                    className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400"
                    title="Low confidence detection"
                  >
                    <AlertCircle className="w-3 h-3" />
                  </span>
                )}
              </div>
              <Edit3 className="w-4 h-4 text-gray-400" />
            </div>

            {/* Original Text */}
            {region.extracted_text && (
              <div className="mb-2">
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                  Original
                </label>
                <div className="px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-sm text-gray-700 dark:text-gray-300">
                  {region.extracted_text}
                </div>
              </div>
            )}

            {/* Edit Text */}
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                New Text
              </label>
              <textarea
                value={region.edited_text || ''}
                onChange={(e) => {
                  e.stopPropagation();
                  onTextChange(region.region_id, e.target.value);
                }}
                onClick={(e) => e.stopPropagation()}
                placeholder="Enter new text..."
                className="input w-full text-sm min-h-[60px] resize-none"
                rows={2}
              />
            </div>

            {/* Style Info */}
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-500 dark:text-gray-400">
              {region.style_attributes.font_family && (
                <span className="px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded">
                  {region.style_attributes.font_family}
                </span>
              )}
              {region.style_attributes.size_pt && (
                <span className="px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded">
                  {region.style_attributes.size_pt}pt
                </span>
              )}
              {region.style_attributes.color_hex && (
                <span className="flex items-center gap-1 px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded">
                  <span
                    className="w-3 h-3 rounded-full border border-gray-300"
                    style={{ backgroundColor: region.style_attributes.color_hex }}
                  />
                  {region.style_attributes.color_hex}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
