'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Download,
  Eye,
  Loader2,
  Save,
  Sparkles,
  Undo,
  Redo,
} from 'lucide-react';
import { supabase, Region, Project, StyleAttributes } from '@/lib/supabase';
import ImageCanvas from '@/components/ImageCanvas';
import RegionList from '@/components/RegionList';
import StyleControls from '@/components/StyleControls';
import BeforeAfterToggle from '@/components/BeforeAfterToggle';

export default function EditorPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = params.id as string;

  const [project, setProject] = useState<Project | null>(null);
  const [regions, setRegions] = useState<Region[]>([]);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [showBeforeAfter, setShowBeforeAfter] = useState(false);
  const [loading, setLoading] = useState(true);

  const selectedRegion = regions.find((r) => r.region_id === selectedRegionId);

  useEffect(() => {
    loadProject();
  }, [projectId]);

  const loadProject = async () => {
    try {
      setLoading(true);

      // Get project
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('*')
        .eq('project_id', projectId)
        .single();

      if (projectError) throw projectError;

      setProject(projectData);

      // Get regions if they exist
      const { data: regionsData, error: regionsError } = await supabase
        .from('regions')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: true });

      if (regionsError) throw regionsError;

      setRegions(regionsData || []);

      // Auto-detect if no regions exist and status is new
      if (
        projectData.status === 'new' &&
        (!regionsData || regionsData.length === 0)
      ) {
        await handleDetectText();
      }
    } catch (error) {
      console.error('Error loading project:', error);
      toast.error('Failed to load project');
      router.push('/');
    } finally {
      setLoading(false);
    }
  };

  const handleDetectText = async () => {
    if (!project) return;

    setIsDetecting(true);
    const detectToast = toast.loading('Detecting text regions...');

    try {
      const response = await fetch('/api/detectRegions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId,
          image_url: project.input_images[0],
        }),
      });

      const result = await response.json();

      if (!result.ok) {
        throw new Error(result.error?.message || 'Detection failed');
      }

      toast.success(
        `Detected ${result.data.region_count} text region${
          result.data.region_count !== 1 ? 's' : ''
        }`,
        { id: detectToast }
      );

      // Reload regions
      await loadProject();
    } catch (error) {
      console.error('Detection error:', error);
      toast.error(error instanceof Error ? error.message : 'Detection failed', {
        id: detectToast,
      });
    } finally {
      setIsDetecting(false);
    }
  };

  const handleTextChange = async (regionId: string, text: string) => {
    try {
      const response = await fetch('/api/updateRegion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId,
          region_id: regionId,
          edited_text: text,
        }),
      });

      const result = await response.json();

      if (!result.ok) {
        throw new Error(result.error?.message || 'Update failed');
      }

      // Update local state
      setRegions((prev) =>
        prev.map((r) =>
          r.region_id === regionId
            ? {
                ...r,
                edited_text: text,
                status: text ? 'edited' : 'detected',
              }
            : r
        )
      );
    } catch (error) {
      console.error('Update error:', error);
      toast.error('Failed to update text');
    }
  };

  const handleStyleChange = async (style: Partial<StyleAttributes>) => {
    if (!selectedRegionId) return;

    try {
      const region = regions.find((r) => r.region_id === selectedRegionId);
      if (!region) return;

      const newStyle = { ...region.style_attributes, ...style };

      const response = await fetch('/api/updateRegion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId,
          region_id: selectedRegionId,
          style_attributes: newStyle,
        }),
      });

      const result = await response.json();

      if (!result.ok) {
        throw new Error(result.error?.message || 'Update failed');
      }

      // Update local state
      setRegions((prev) =>
        prev.map((r) =>
          r.region_id === selectedRegionId
            ? { ...r, style_attributes: newStyle }
            : r
        )
      );
    } catch (error) {
      console.error('Style update error:', error);
      toast.error('Failed to update style');
    }
  };

  const handleRender = async () => {
    if (!project) return;

    // Check if any regions are edited
    const editedRegions = regions.filter(
      (r) => r.edited_text && r.status === 'edited'
    );

    if (editedRegions.length === 0) {
      toast.error('Please edit at least one text region before rendering');
      return;
    }

    setIsRendering(true);
    const renderToast = toast.loading('Rendering edited image...');

    try {
      const response = await fetch('/api/renderProject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id: projectId }),
      });

      const result = await response.json();

      if (!result.ok) {
        throw new Error(result.error?.message || 'Render failed');
      }

      toast.success(
        `Rendered successfully in ${(result.data.render_duration_ms / 1000).toFixed(1)}s`,
        { id: renderToast }
      );

      // Reload project to get output
      await loadProject();
    } catch (error) {
      console.error('Render error:', error);
      toast.error(error instanceof Error ? error.message : 'Render failed', {
        id: renderToast,
      });
    } finally {
      setIsRendering(false);
    }
  };

  const handleDownload = async () => {
    if (!project || !project.output_images || project.output_images.length === 0) {
      toast.error('No rendered image available');
      return;
    }

    try {
      const response = await fetch(project.output_images[0]);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name || 'edited-image'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success('Image downloaded successfully');
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Failed to download image');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  if (!project) {
    return null;
  }

  return (
    <div className="h-screen flex flex-col bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/')}
              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl font-semibold">{project.name}</h1>
              <p className="text-sm text-gray-500">
                Status: {project.status} • {regions.length} region
                {regions.length !== 1 ? 's' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {regions.length > 0 && (
              <button
                onClick={handleDetectText}
                disabled={isDetecting}
                className="btn btn-secondary flex items-center gap-2"
              >
                {isDetecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Re-detect
              </button>
            )}

            {project.output_images && project.output_images.length > 0 && (
              <button
                onClick={() => setShowBeforeAfter(!showBeforeAfter)}
                className="btn btn-secondary flex items-center gap-2"
              >
                <Eye className="w-4 h-4" />
                {showBeforeAfter ? 'Hide' : 'Show'} Comparison
              </button>
            )}

            <button
              onClick={handleRender}
              disabled={isRendering || regions.length === 0}
              className="btn btn-primary flex items-center gap-2"
            >
              {isRendering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              Render
            </button>

            {project.output_images && project.output_images.length > 0 && (
              <button
                onClick={handleDownload}
                className="btn btn-primary flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Download
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Canvas Area */}
        <div className="flex-1 p-4">
          {showBeforeAfter &&
          project.output_images &&
          project.output_images.length > 0 ? (
            <BeforeAfterToggle
              beforeImage={project.input_images[0]}
              afterImage={project.output_images[0]}
            />
          ) : (
            <ImageCanvas
              imageUrl={project.input_images[0]}
              regions={regions}
              selectedRegionId={selectedRegionId}
              onRegionSelect={setSelectedRegionId}
              showBoxes={!showBeforeAfter}
            />
          )}
        </div>

        {/* Right Sidebar */}
        <div className="w-96 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 flex flex-col">
          {/* Region List */}
          <div className="flex-1 overflow-hidden flex flex-col border-b border-gray-200 dark:border-gray-700">
            <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
              <h2 className="font-semibold">Text Regions</h2>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <RegionList
                regions={regions}
                selectedRegionId={selectedRegionId}
                onRegionSelect={setSelectedRegionId}
                onTextChange={handleTextChange}
              />
            </div>
          </div>

          {/* Style Controls */}
          {selectedRegion && (
            <div className="flex-1 overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
                <h2 className="font-semibold">Style Controls</h2>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                <StyleControls
                  style={selectedRegion.style_attributes}
                  onChange={handleStyleChange}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
