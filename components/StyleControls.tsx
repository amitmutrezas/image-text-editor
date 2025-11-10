'use client';

import React, { useState } from 'react';
import { StyleAttributes } from '@/lib/supabase';
import { FONT_FAMILIES, FONT_SIZES } from '@/lib/styleConstants';
import { HexColorPicker } from 'react-colorful';
import { Palette, Type, AlignLeft, AlignCenter, AlignRight } from 'lucide-react';

interface StyleControlsProps {
  style: StyleAttributes;
  onChange: (style: Partial<StyleAttributes>) => void;
  disabled?: boolean;
}

export default function StyleControls({
  style,
  onChange,
  disabled = false,
}: StyleControlsProps) {
  const [showColorPicker, setShowColorPicker] = useState(false);

  return (
    <div className="space-y-4">
      {/* Font Family */}
      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          <Type className="w-4 h-4" />
          Font Family
        </label>
        <select
          value={style.font_family || 'Arial'}
          onChange={(e) => onChange({ font_family: e.target.value })}
          disabled={disabled}
          className="input w-full"
        >
          {FONT_FAMILIES.map((font) => (
            <option key={font} value={font} style={{ fontFamily: font }}>
              {font}
            </option>
          ))}
        </select>
      </div>

      {/* Font Size */}
      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          <Type className="w-4 h-4" />
          Font Size ({style.size_pt || 16}pt)
        </label>
        <input
          type="range"
          min="8"
          max="96"
          step="2"
          value={style.size_pt || 16}
          onChange={(e) => onChange({ size_pt: parseInt(e.target.value, 10) })}
          disabled={disabled}
          className="w-full"
        />
        <div className="flex gap-2 mt-2 flex-wrap">
          {[12, 16, 24, 32, 48, 64].map((size) => (
            <button
              key={size}
              onClick={() => onChange({ size_pt: size })}
              disabled={disabled}
              className={`
                px-2 py-1 text-xs rounded transition-colors
                ${
                  style.size_pt === size
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300'
                }
              `}
            >
              {size}pt
            </button>
          ))}
        </div>
      </div>

      {/* Color */}
      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          <Palette className="w-4 h-4" />
          Text Color
        </label>
        <div className="flex gap-2">
          <button
            onClick={() => setShowColorPicker(!showColorPicker)}
            disabled={disabled}
            className="flex items-center gap-2 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
          >
            <div
              className="w-6 h-6 rounded border border-gray-300"
              style={{ backgroundColor: style.color_hex || '#000000' }}
            />
            <span className="text-sm">{style.color_hex || '#000000'}</span>
          </button>
          <input
            type="text"
            value={style.color_hex || '#000000'}
            onChange={(e) => onChange({ color_hex: e.target.value })}
            disabled={disabled}
            placeholder="#000000"
            className="input flex-1"
            maxLength={7}
          />
        </div>
        {showColorPicker && (
          <div className="mt-2 relative">
            <div
              className="fixed inset-0 z-10"
              onClick={() => setShowColorPicker(false)}
            />
            <div className="relative z-20">
              <HexColorPicker
                color={style.color_hex || '#000000'}
                onChange={(color) => onChange({ color_hex: color })}
              />
            </div>
          </div>
        )}
        <div className="flex gap-2 mt-2 flex-wrap">
          {['#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF'].map(
            (color) => (
              <button
                key={color}
                onClick={() => onChange({ color_hex: color })}
                disabled={disabled}
                className="w-8 h-8 rounded border-2 border-gray-300 hover:border-primary-500 transition-colors"
                style={{ backgroundColor: color }}
                title={color}
              />
            )
          )}
        </div>
      </div>

      {/* Alignment */}
      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Alignment
        </label>
        <div className="flex gap-2">
          <button
            onClick={() => onChange({ alignment: 'left' })}
            disabled={disabled}
            className={`
              flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors
              ${
                style.alignment === 'left'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300'
              }
            `}
          >
            <AlignLeft className="w-4 h-4" />
            Left
          </button>
          <button
            onClick={() => onChange({ alignment: 'center' })}
            disabled={disabled}
            className={`
              flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors
              ${
                style.alignment === 'center'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300'
              }
            `}
          >
            <AlignCenter className="w-4 h-4" />
            Center
          </button>
          <button
            onClick={() => onChange({ alignment: 'right' })}
            disabled={disabled}
            className={`
              flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors
              ${
                style.alignment === 'right'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300'
              }
            `}
          >
            <AlignRight className="w-4 h-4" />
            Right
          </button>
        </div>
      </div>

      {/* Text Style */}
      <div>
        <label className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 block">
          Text Style
        </label>
        <div className="flex gap-2">
          <button
            onClick={() => onChange({ bold: !style.bold })}
            disabled={disabled}
            className={`
              flex-1 px-3 py-2 rounded-lg font-bold transition-colors
              ${
                style.bold
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300'
              }
            `}
          >
            B
          </button>
          <button
            onClick={() => onChange({ italic: !style.italic })}
            disabled={disabled}
            className={`
              flex-1 px-3 py-2 rounded-lg italic transition-colors
              ${
                style.italic
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300'
              }
            `}
          >
            I
          </button>
        </div>
      </div>

      {/* Rotation */}
      <div>
        <label className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 block">
          Rotation ({style.rotation || 0}°)
        </label>
        <input
          type="range"
          min="-45"
          max="45"
          step="1"
          value={style.rotation || 0}
          onChange={(e) => onChange({ rotation: parseInt(e.target.value, 10) })}
          disabled={disabled}
          className="w-full"
        />
        <button
          onClick={() => onChange({ rotation: 0 })}
          disabled={disabled}
          className="mt-2 text-xs text-primary-600 hover:text-primary-700"
        >
          Reset Rotation
        </button>
      </div>
    </div>
  );
}
