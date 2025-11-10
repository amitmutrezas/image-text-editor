'use client';

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, Image as ImageIcon, Zap, Download, History, LogIn } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '@/lib/supabase';

export default function HomePage() {
  const router = useRouter();
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [user, setUser] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    // Check auth status
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
    });

    // Listen for auth changes
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user || null);
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      await handleFileUpload(files[0]);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await handleFileUpload(files[0]);
    }
  };

  const handleFileUpload = async (file: File) => {
    if (!user) {
      toast.error('Please sign in to upload images');
      return;
    }

    // Validate file
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Please upload a valid image file (JPEG, PNG, WebP, or GIF)');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB');
      return;
    }

    setIsUploading(true);
    const uploadToast = toast.loading('Uploading image...');

    try {
      // Upload file
      const formData = new FormData();
      formData.append('file', file);
      formData.append('name', file.name);

      const response = await fetch('/api/uploadImage', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!result.ok) {
        throw new Error(result.error?.message || 'Upload failed');
      }

      toast.success('Image uploaded successfully!', { id: uploadToast });

      // Redirect to editor
      router.push(`/project/${result.data.project_id}`);
    } catch (error) {
      console.error('Upload error:', error);
      toast.error(error instanceof Error ? error.message : 'Upload failed', {
        id: uploadToast,
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleSignIn = async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/`,
        },
      });

      if (error) throw error;
    } catch (error) {
      console.error('Sign in error:', error);
      toast.error('Failed to sign in. Please try again.');
    }
  };

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
      toast.success('Signed out successfully');
    } catch (error) {
      console.error('Sign out error:', error);
      toast.error('Failed to sign out');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-purple-50 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900">
      {/* Header */}
      <header className="container mx-auto px-4 py-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ImageIcon className="w-8 h-8 text-primary-600" />
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Image Text Editor
            </h1>
          </div>
          <div className="flex items-center gap-4">
            {user && (
              <button
                onClick={() => router.push('/history')}
                className="btn btn-outline flex items-center gap-2"
              >
                <History className="w-4 h-4" />
                History
              </button>
            )}
            {user ? (
              <button onClick={handleSignOut} className="btn btn-secondary">
                Sign Out
              </button>
            ) : (
              <button
                onClick={handleSignIn}
                className="btn btn-primary flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="container mx-auto px-4 py-12">
        <div className="max-w-4xl mx-auto text-center mb-12">
          <h2 className="text-5xl font-bold text-gray-900 dark:text-white mb-6">
            AI-Powered Image Text Editing
          </h2>
          <p className="text-xl text-gray-600 dark:text-gray-300 mb-8">
            Upload images, detect text with OCR, edit content and styling, then download
            high-quality results powered by Google Vision and Gemini AI.
          </p>

          {/* Features */}
          <div className="grid md:grid-cols-3 gap-6 mb-12">
            <div className="card text-center">
              <Upload className="w-12 h-12 text-primary-600 mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">Upload & Detect</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Automatic text detection with Google Vision OCR
              </p>
            </div>
            <div className="card text-center">
              <Zap className="w-12 h-12 text-primary-600 mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">Edit & Style</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Change text, fonts, colors, and alignment with ease
              </p>
            </div>
            <div className="card text-center">
              <Download className="w-12 h-12 text-primary-600 mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">Render & Download</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                AI-powered rendering with Gemini for perfect results
              </p>
            </div>
          </div>

          {/* Upload Area */}
          {user ? (
            <div
              className={`
                drop-zone
                ${isDragging ? 'active' : ''}
                ${isUploading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !isUploading && fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFileSelect}
                className="hidden"
                disabled={isUploading}
              />
              <Upload className="w-16 h-16 mx-auto mb-4 text-gray-400" />
              <p className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-2">
                {isUploading
                  ? 'Uploading...'
                  : 'Drop your image here or click to browse'}
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Supports JPEG, PNG, WebP, and GIF (max 10MB)
              </p>
            </div>
          ) : (
            <div className="card text-center py-12">
              <LogIn className="w-16 h-16 mx-auto mb-4 text-gray-400" />
              <p className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-4">
                Sign in to start editing images
              </p>
              <button
                onClick={handleSignIn}
                className="btn btn-primary inline-flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Sign In with Google
              </button>
            </div>
          )}
        </div>

        {/* How It Works */}
        <div className="max-w-4xl mx-auto mt-16">
          <h3 className="text-2xl font-bold text-center mb-8">How It Works</h3>
          <div className="grid md:grid-cols-4 gap-6">
            <div className="text-center">
              <div className="w-12 h-12 bg-primary-600 text-white rounded-full flex items-center justify-center text-xl font-bold mx-auto mb-4">
                1
              </div>
              <h4 className="font-semibold mb-2">Upload Image</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Drop or select an image containing text
              </p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-primary-600 text-white rounded-full flex items-center justify-center text-xl font-bold mx-auto mb-4">
                2
              </div>
              <h4 className="font-semibold mb-2">Detect Text</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                AI automatically detects all text regions
              </p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-primary-600 text-white rounded-full flex items-center justify-center text-xl font-bold mx-auto mb-4">
                3
              </div>
              <h4 className="font-semibold mb-2">Edit & Style</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Modify text and adjust fonts, colors, sizes
              </p>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 bg-primary-600 text-white rounded-full flex items-center justify-center text-xl font-bold mx-auto mb-4">
                4
              </div>
              <h4 className="font-semibold mb-2">Download</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Get your edited image in high quality
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="container mx-auto px-4 py-8 mt-16 border-t border-gray-200 dark:border-gray-700">
        <p className="text-center text-sm text-gray-600 dark:text-gray-400">
          Powered by Google Cloud Vision API & Gemini 2.5 Flash Image
        </p>
      </footer>
    </div>
  );
}
