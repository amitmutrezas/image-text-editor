'use client';

import React, { useRef, useEffect, useState } from 'react';
import { Region } from '@/lib/supabase';
import { ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

interface ImageCanvasProps {
  imageUrl: string;
  regions: Region[];
  selectedRegionId: string | null;
  onRegionSelect: (regionId: string) => void;
  showBoxes?: boolean;
}

export default function ImageCanvas({
  imageUrl,
  regions,
  selectedRegionId,
  onRegionSelect,
  showBoxes = true,
}: ImageCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [zoom, setZoom] = useState(1);
  const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (imageRef.current) {
      const img = imageRef.current;
      const updateDimensions = () => {
        setImageDimensions({
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      };

      if (img.complete) {
        updateDimensions();
      } else {
        img.addEventListener('load', updateDimensions);
        return () => img.removeEventListener('load', updateDimensions);
      }
    }
  }, [imageUrl]);

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(prev + 0.25, 3));
  };

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(prev - 0.25, 0.25));
  };

  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1 || e.shiftKey) {
      // Middle mouse button or Shift+Left click for panning
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
      e.preventDefault();
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanning) {
      setPan({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  const getRegionStyle = (region: Region) => {
    const box = region.bounding_box;
    const displayWidth = imageRef.current?.clientWidth || 0;
    const displayHeight = imageRef.current?.clientHeight || 0;
    const scaleX = displayWidth / imageDimensions.width;
    const scaleY = displayHeight / imageDimensions.height;

    return {
      left: `${box.x * scaleX}px`,
      top: `${box.y * scaleY}px`,
      width: `${box.w * scaleX}px`,
      height: `${box.h * scaleY}px`,
      transform: box.rotation ? `rotate(${box.rotation}deg)` : undefined,
    };
  };

  return (
    <div className="relative flex flex-col h-full bg-gray-100 dark:bg-gray-900 rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="absolute top-4 right-4 z-10 flex gap-2 bg-white dark:bg-gray-800 rounded-lg shadow-lg p-2">
        <button
          onClick={handleZoomOut}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
          title="Zoom Out"
        >
          <ZoomOut className="w-5 h-5" />
        </button>
        <span className="px-3 py-2 text-sm font-medium">
          {Math.round(zoom * 100)}%
        </span>
        <button
          onClick={handleZoomIn}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
          title="Zoom In"
        >
          <ZoomIn className="w-5 h-5" />
        </button>
        <button
          onClick={handleResetZoom}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
          title="Reset View"
        >
          <Maximize2 className="w-5 h-5" />
        </button>
      </div>

      {/* Canvas */}
      <div
        ref={canvasRef}
        className="flex-1 overflow-auto relative cursor-move"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <div
          className="relative inline-block min-w-full min-h-full"
          style={{
            transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
            transformOrigin: 'top left',
            transition: isPanning ? 'none' : 'transform 0.2s',
          }}
        >
          {/* Image */}
          <img
            ref={imageRef}
            src={imageUrl}
            alt="Canvas"
            className="max-w-full h-auto block"
            draggable={false}
          />

          {/* Region overlays */}
          {showBoxes &&
            imageDimensions.width > 0 &&
            regions.map((region) => (
              <div
                key={region.region_id}
                className={`region-box ${
                  region.region_id === selectedRegionId ? 'selected' : ''
                } ${
                  region.confidence && region.confidence < 0.7
                    ? 'low-confidence'
                    : ''
                }`}
                style={getRegionStyle(region)}
                onClick={(e) => {
                  e.stopPropagation();
                  onRegionSelect(region.region_id);
                }}
                title={region.extracted_text || ''}
              >
                {/* Region label */}
                <div className="absolute -top-6 left-0 px-2 py-1 bg-primary-600 text-white text-xs rounded">
                  {region.status === 'edited' ? '✓ ' : ''}
                  {region.extracted_text?.substring(0, 20) || 'Text'}
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Instructions */}
      <div className="absolute bottom-4 left-4 bg-white/90 dark:bg-gray-800/90 rounded px-3 py-2 text-xs text-gray-600 dark:text-gray-400">
        Shift+Click or Middle Mouse to pan • Scroll to zoom
      </div>
    </div>
  );
}
