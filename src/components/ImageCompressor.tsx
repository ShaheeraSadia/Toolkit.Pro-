import React, { useState, useRef, useEffect } from "react";
import JSZip from "jszip";
import { User } from "firebase/auth";
import { CompressionResult } from "../types";
import { uploadFileToDrive } from "../lib/drive";
import { 
  Cloud, 
  Download, 
  FileImage, 
  Image as ImageIcon, 
  Sparkles, 
  UploadCloud, 
  SlidersHorizontal, 
  ArrowRight, 
  CheckCircle2, 
  Trash2, 
  Play, 
  Check, 
  RefreshCw,
  Plus,
  Archive,
  FileArchive,
  History,
  X,
  Maximize2,
  Eye
} from "lucide-react";

interface ImageCompressorProps {
  user: User | null;
  accessToken: string | null;
  onRefreshDrive: () => void;
  onLogin: () => void;
}

export interface QueueItem {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  originalUrl: string;
  quality: number;
  compressedResult: CompressionResult | null;
  isCompressing: boolean;
  isSaving: boolean;
  saveStatus: { success?: boolean; msg?: string } | null;
  aspectRatio?: "original" | "1:1" | "16:9" | "9:16";
}

export interface CompressionSession {
  id: string;
  timestamp: string;
  filesCount: number;
  totalOriginalSize: number;
  totalCompressedSize: number;
  savingsPercentage: number;
  files: {
    id: string;
    name: string;
    size: number;
    type: string;
    originalUrl: string;
    quality: number;
    compressedResult: CompressionResult | null;
  }[];
}

export default function ImageCompressor({
  user,
  accessToken,
  onRefreshDrive,
  onLogin,
}: ImageCompressorProps) {
  // Batch Queue States
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isGlobalDragging, setIsGlobalDragging] = useState<boolean>(false);
  const [isBatchCompressing, setIsBatchCompressing] = useState<boolean>(false);
  const [isBatchSaving, setIsBatchSaving] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);

  // Quick Compress mode state
  const [isQuickCompressEnabled, setIsQuickCompressEnabled] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("toolkit_quick_compress_enabled") === "true";
    }
    return false;
  });

  const handleToggleQuickCompress = () => {
    setIsQuickCompressEnabled((prev) => {
      const next = !prev;
      localStorage.setItem("toolkit_quick_compress_enabled", next ? "true" : "false");
      return next;
    });
  };

  // Recent Sessions State
  const [sessions, setSessions] = useState<CompressionSession[]>([]);

  // LocalStorage integration on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("toolkit_recent_compression_sessions");
      if (stored) {
        setSessions(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Failed to parse sessions:", e);
    }
  }, []);

  // Core compatibility states synced dynamically with selected queue item
  const [originalFile, setOriginalFile] = useState<{ name: string; size: number; type: string } | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [quality, setQuality] = useState<number>(0.75); // 10% to 100%
  const [aspectRatio, setAspectRatio] = useState<"original" | "1:1" | "16:9" | "9:16">("original");
  const [compressedResult, setCompressedResult] = useState<CompressionResult | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<{ success?: boolean; msg?: string } | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Full-Screen Image Preview & Comparison Modal States
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState<boolean>(false);
  const [previewMode, setPreviewMode] = useState<"side-by-side" | "slider" | "ab-toggle">("side-by-side");
  const [dashboardView, setDashboardView] = useState<"side-by-side" | "original" | "compressed" | "quick-toggle">("side-by-side");
  const [sliderPosition, setSliderPosition] = useState<number>(50);
  const [showOriginalInAB, setShowOriginalInAB] = useState<boolean>(false);

  const sliderContainerRef = useRef<HTMLDivElement>(null);
  const handleSliderMove = (clientX: number) => {
    if (!sliderContainerRef.current) return;
    const rect = sliderContainerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const pct = (x / rect.width) * 100;
    setSliderPosition(Math.max(0, Math.min(100, pct)));
  };

  const onSliderMouseMove = (e: React.MouseEvent) => {
    if (e.buttons === 1) {
      handleSliderMove(e.clientX);
    }
  };

  const onSliderTouchMove = (e: React.TouchEvent) => {
    if (e.touches && e.touches[0]) {
      handleSliderMove(e.touches[0].clientX);
    }
  };

  // Active item resolution
  const activeItem = queue.find(item => item.id === selectedId) || (queue.length > 0 ? queue[0] : null);

  // Sync active queue item back into compatibility states
  useEffect(() => {
    if (activeItem) {
      setOriginalFile({
        name: activeItem.name,
        size: activeItem.size,
        type: activeItem.type,
      });
      setOriginalUrl(activeItem.originalUrl);
      setQuality(activeItem.quality);
      setAspectRatio(activeItem.aspectRatio || "original");
      setCompressedResult(activeItem.compressedResult);
      setIsCompressing(activeItem.isCompressing);
      setIsSaving(activeItem.isSaving);
      setSaveStatus(activeItem.saveStatus);
    } else {
      setOriginalFile(null);
      setOriginalUrl(null);
      setQuality(0.75);
      setAspectRatio("original");
      setCompressedResult(null);
      setIsCompressing(false);
      setIsSaving(false);
      setSaveStatus(null);
    }
  }, [activeItem, selectedId, queue]);

  // Process and load multiple selected/dropped files
  const processMultipleFiles = (filesList: FileList | File[]) => {
    const validFiles = Array.from(filesList).filter(file => file.type.startsWith("image/"));
    if (validFiles.length === 0) {
      alert("Invalid selection! Please select or drop valid JPEG, PNG, or WebP images.");
      return;
    }

    const newItems: QueueItem[] = [];
    let filesProcessed = 0;

    validFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        if (e.target?.result) {
          const item: QueueItem = {
            id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 9),
            file: file,
            name: file.name,
            size: file.size,
            type: file.type,
            originalUrl: e.target.result as string,
            quality: 0.75, // default
            aspectRatio: "original",
            compressedResult: null,
            isCompressing: false,
            isSaving: false,
            saveStatus: null
          };
          newItems.push(item);
        }

        filesProcessed++;
        if (filesProcessed === validFiles.length) {
          if (isQuickCompressEnabled) {
            // Immediately compress in the background before adding to the queue!
            const itemsWithCompState = newItems.map(item => ({ ...item, isCompressing: true }));
            setQueue(prev => {
              const updated = [...prev, ...itemsWithCompState];
              if (!selectedId && itemsWithCompState.length > 0) {
                setSelectedId(itemsWithCompState[0].id);
              }
              return updated;
            });

            // Perform compression
            Promise.all(
              itemsWithCompState.map(item => compressSingleItem(item, item.quality))
            ).then((compressedItems) => {
              setQueue(prev => {
                const updated = prev.map(q => {
                  const comp = compressedItems.find(c => c.id === q.id);
                  return comp ? comp : q;
                });
                saveBatchSession(updated);
                return updated;
              });
            }).catch(err => {
              console.error("Batch auto compress failed:", err);
            });
          } else {
            // Standard preview step
            setQueue(prev => {
              const updated = [...prev, ...newItems];
              // Automatically select the first file from the batch if none was selected
              if (!selectedId && newItems.length > 0) {
                setSelectedId(newItems[0].id);
              }
              return updated;
            });
          }
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      processMultipleFiles(files);
    }
  };

  // Drag and drop handlers (for the component-specific box)
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processMultipleFiles(e.dataTransfer.files);
    }
  };

  // Global Drag and Drop over the whole workspace
  const handleGlobalDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    setIsGlobalDragging(true);
  };

  const handleGlobalDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsGlobalDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processMultipleFiles(e.dataTransfer.files);
    }
  };

  // Quality sync for the currently selected item
  const handleQualityChange = (val: number) => {
    setQuality(val);
    if (selectedId) {
      setQueue(prev => prev.map(item => item.id === selectedId ? { ...item, quality: val } : item));
    }
  };

  // Aspect ratio sync for the currently selected item
  const handleAspectRatioChange = (val: "original" | "1:1" | "16:9" | "9:16") => {
    setAspectRatio(val);
    if (selectedId) {
      setQueue(prev => prev.map(item => item.id === selectedId ? { ...item, aspectRatio: val } : item));
    }
  };

  // Core drawing and compressor function
  const compressSingleItem = (item: QueueItem, targetQuality: number): Promise<QueueItem> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let sWidth = img.width;
        let sHeight = img.height;
        let sx = 0;
        let sy = 0;

        const targetRatioSetting = item.aspectRatio || "original";
        if (targetRatioSetting !== "original") {
          let targetRatio = 1;
          if (targetRatioSetting === "1:1") targetRatio = 1;
          else if (targetRatioSetting === "16:9") targetRatio = 16 / 9;
          else if (targetRatioSetting === "9:16") targetRatio = 9 / 16;

          const currentRatio = img.width / img.height;
          if (currentRatio > targetRatio) {
            sWidth = img.height * targetRatio;
            sx = (img.width - sWidth) / 2;
          } else {
            sHeight = img.width / targetRatio;
            sy = (img.height - sHeight) / 2;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = sWidth;
        canvas.height = sHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({
            ...item,
            isCompressing: false,
            saveStatus: { success: false, msg: "Failed to initialize canvas Context." }
          });
          return;
        }

        ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, sWidth, sHeight);
        
        let targetMime = item.type;
        if (item.type === "image/png") {
          targetMime = "image/jpeg"; // best compression ratio
        }

        const compressedDataUrl = canvas.toDataURL(targetMime, targetQuality);
        const base64Content = compressedDataUrl.substring(compressedDataUrl.indexOf(",") + 1);
        const compressedSize = Math.round((base64Content.length * 3) / 4);
        const savingPercentage = Math.round(((item.size - compressedSize) / item.size) * 100);

        const compressedResult: CompressionResult = {
          fileName: item.name.replace(/\.[^/.]+$/, "") + `_compressed.jpg`,
          mimeType: targetMime,
          originalSize: item.size,
          compressedSize: compressedSize,
          savingPercentage: Math.max(0, savingPercentage),
          dataUrl: compressedDataUrl,
        };

        resolve({
          ...item,
          quality: targetQuality,
          compressedResult,
          isCompressing: false,
        });
      };

      img.onerror = () => {
        resolve({
          ...item,
          isCompressing: false,
          saveStatus: { success: false, msg: "Could not decode source image." }
        });
      };
      img.src = item.originalUrl;
    });
  };

  // Batch Session Persistence Engine
  const saveBatchSession = (items: QueueItem[]) => {
    const compressedList = items.filter(item => item.compressedResult);
    if (compressedList.length === 0) return;

    const totalOriginal = compressedList.reduce((sum, item) => sum + item.size, 0);
    const totalCompressed = compressedList.reduce((sum, item) => sum + (item.compressedResult?.compressedSize || 0), 0);
    const savingsBytes = Math.max(0, totalOriginal - totalCompressed);
    const savingsPct = totalOriginal > 0 ? Math.round((savingsBytes / totalOriginal) * 100) : 0;

    // Prune big base64 strings to stay safely under localStorage quotas
    const sessionFiles = items.map(el => ({
      id: el.id,
      name: el.name,
      size: el.size,
      type: el.type,
      originalUrl: el.originalUrl.length > 300000 ? "" : el.originalUrl,
      quality: el.quality,
      compressedResult: el.compressedResult ? {
        ...el.compressedResult,
        dataUrl: el.compressedResult.dataUrl.length > 300000 ? "" : el.compressedResult.dataUrl
      } : null,
    }));

    const newSession: CompressionSession = {
      id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toISOString(),
      filesCount: items.length,
      totalOriginalSize: totalOriginal,
      totalCompressedSize: totalCompressed,
      savingsPercentage: savingsPct,
      files: sessionFiles
    };

    setSessions(prev => {
      // De-duplicate snapshots with same name structure
      const namesSig = items.map(f => f.name).sort().join(",");
      const filtered = prev.filter(s => {
        const signature = s.files.map(f => f.name).sort().join(",");
        return signature !== namesSig;
      });

      const updated = [newSession, ...filtered].slice(0, 5);

      try {
        localStorage.setItem("toolkit_recent_compression_sessions", JSON.stringify(updated));
      } catch (err) {
        console.warn("Storage quota exceeded. Maintaining latest batches in active RAM state.", err);
      }
      return updated;
    });
  };

  const handleLoadSession = (session: CompressionSession) => {
    const restoredQueue: QueueItem[] = session.files.map(f => {
      // If image base64 was pruned, fall back to a beautiful placeholder to prevent blank elements
      const fallbackUrl = f.originalUrl || "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=300&q=80";
      const placeholderFile = new File([], f.name, { type: f.type });
      return {
        id: f.id,
        file: placeholderFile,
        name: f.name,
        size: f.size,
        type: f.type,
        originalUrl: fallbackUrl,
        quality: f.quality,
        compressedResult: f.compressedResult ? {
          ...f.compressedResult,
          dataUrl: f.compressedResult.dataUrl || fallbackUrl
        } : null,
        isCompressing: false,
        isSaving: false,
        saveStatus: null
      };
    });

    setQueue(restoredQueue);
    if (restoredQueue.length > 0) {
      setSelectedId(restoredQueue[0].id);
    }
  };

  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions(prev => {
      const updated = prev.filter(s => s.id !== id);
      try {
        localStorage.setItem("toolkit_recent_compression_sessions", JSON.stringify(updated));
      } catch (err) {
        console.error(err);
      }
      return updated;
    });
  };

  // Trigger individual compressor
  const handleCompress = async () => {
    if (!activeItem) return;
    setQueue(prev => prev.map(item => item.id === activeItem.id ? { ...item, isCompressing: true } : item));
    const result = await compressSingleItem(activeItem, quality);
    setQueue(prev => {
      const updated = prev.map(item => item.id === activeItem.id ? result : item);
      saveBatchSession(updated);
      return updated;
    });
  };

  // Batch compress entire workspace queue
  const handleCompressAll = async () => {
    if (queue.length === 0) return;
    setIsBatchCompressing(true);
    setQueue(prev => prev.map(item => ({ ...item, isCompressing: true })));

    const compressedQueue = await Promise.all(
      queue.map(item => compressSingleItem(item, item.quality))
    );

    setQueue(compressedQueue);
    setIsBatchCompressing(false);
    saveBatchSession(compressedQueue);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const dm = 2;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
  };

  // Individual handles
  const handleDownload = () => {
    if (!compressedResult) return;
    const link = document.createElement("a");
    link.download = compressedResult.fileName;
    link.href = compressedResult.dataUrl;
    link.click();

    // Support Monetag Direct Link Integration
    try {
      window.open("https://omg10.com/4/11125963", "_blank", "noopener,noreferrer");
    } catch (e) {
      console.warn("Direct link popup blocked by browser policies", e);
    }
  };

  const handleSaveToDrive = async () => {
    if (!user || !accessToken || !compressedResult || !activeItem) {
      onLogin();
      return;
    }

    const confirmSave = window.confirm(
      `Save this compressed image (${formatFileSize(compressedResult.compressedSize)}) to your Google Drive?`
    );
    if (!confirmSave) return;

    setQueue(prev => prev.map(item => item.id === activeItem.id ? { ...item, isSaving: true, saveStatus: null } : item));

    try {
      await uploadFileToDrive(
        accessToken,
        compressedResult.fileName,
        compressedResult.mimeType,
        compressedResult.dataUrl
      );
      setQueue(prev => prev.map(item => item.id === activeItem.id ? {
        ...item,
        isSaving: false,
        saveStatus: {
          success: true,
          msg: `Successfully uploaded to Google Drive!`,
        }
      } : item));
      onRefreshDrive();
    } catch (err: any) {
      console.error(err);
      setQueue(prev => prev.map(item => item.id === activeItem.id ? {
        ...item,
        isSaving: false,
        saveStatus: {
          success: false,
          msg: err.message || "Failed to upload to Google Drive.",
        }
      } : item));
    }
  };

  // Batch queue handlers
  const handleDownloadAllAsZip = async () => {
    const compressedItems = queue.filter(item => item.compressedResult);
    if (compressedItems.length === 0) {
      alert("No compressed images available! Please compress some images in the workspace first.");
      return;
    }

    setIsZipping(true);
    try {
      const zip = new JSZip();
      compressedItems.forEach((item) => {
        if (!item.compressedResult) return;
        const dataUrl = item.compressedResult.dataUrl;
        const base64Index = dataUrl.indexOf(";base64,");
        if (base64Index !== -1) {
          const base64Content = dataUrl.substring(base64Index + 8);
          zip.file(item.compressedResult.fileName, base64Content, { base64: true });
        }
      });

      const zipBlob = await zip.generateAsync({ type: "blob" });
      const dlLink = document.createElement("a");
      dlLink.href = URL.createObjectURL(zipBlob);
      dlLink.download = `toolkitpro_compressed_${Date.now()}.zip`;
      document.body.appendChild(dlLink);
      dlLink.click();
      document.body.removeChild(dlLink);

      // Support Monetag Direct Link Integration
      try {
        window.open("https://omg10.com/4/11125963", "_blank", "noopener,noreferrer");
      } catch (e) {
        console.warn("Direct link popup blocked by browser policies", e);
      }
    } catch (err: any) {
      console.error("ZIP creation failed:", err);
      alert("Could not compile ZIP file: " + (err.message || String(err)));
    } finally {
      setIsZipping(false);
    }
  };

  const handleDownloadAll = () => {
    const compressedItems = queue.filter(item => item.compressedResult);
    if (compressedItems.length === 0) {
      alert("No compressed images available! Compress files before choosing download all.");
      return;
    }

    compressedItems.forEach((item, index) => {
      setTimeout(() => {
        if (!item.compressedResult) return;
        const link = document.createElement("a");
        link.download = item.compressedResult.fileName;
        link.href = item.compressedResult.dataUrl;
        link.click();
      }, index * 200);
    });

    // Support Monetag Direct Link Integration
    try {
      window.open("https://omg10.com/4/11125963", "_blank", "noopener,noreferrer");
    } catch (e) {
      console.warn("Direct link popup blocked by browser policies", e);
    }
  };

  const handleSaveAllToDrive = async () => {
    if (!user || !accessToken) {
      onLogin();
      return;
    }

    const compressedItems = queue.filter(item => item.compressedResult);
    if (compressedItems.length === 0) {
      alert("No compressed images available! Compress files before saving to Drive.");
      return;
    }

    const confirmSave = window.confirm(
      `Save all ${compressedItems.length} compressed files to your Google Drive?`
    );
    if (!confirmSave) return;

    setIsBatchSaving(true);

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (!item.compressedResult) continue;

      setQueue(prev => prev.map(q => q.id === item.id ? { ...q, isSaving: true, saveStatus: null } : q));

      try {
        await uploadFileToDrive(
          accessToken,
          item.compressedResult.fileName,
          item.compressedResult.mimeType,
          item.compressedResult.dataUrl
        );
        setQueue(prev => prev.map(q => q.id === item.id ? {
          ...q,
          isSaving: false,
          saveStatus: { success: true, msg: "Saved to Google Drive" }
        } : q));
      } catch (err: any) {
        console.error(err);
        setQueue(prev => prev.map(q => q.id === item.id ? {
          ...q,
          isSaving: false,
          saveStatus: { success: false, msg: err.message || "Failed to save" }
        } : q));
      }
    }

    setIsBatchSaving(false);
    onRefreshDrive();
  };

  const handleRemoveFromQueue = (idToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation(); // prevent selection change
    setQueue(prev => {
      const filtered = prev.filter(item => item.id !== idToRemove);
      if (selectedId === idToRemove) {
        setSelectedId(filtered.length > 0 ? filtered[0].id : null);
      }
      return filtered;
    });
  };

  const handleClearQueue = () => {
    setQueue([]);
    setSelectedId(null);
  };

  return (
    <div 
      onDragEnter={handleGlobalDragEnter}
      onDragOver={(e) => e.preventDefault()}
      className="relative grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-12 gap-5 sm:gap-6 font-sans"
      id="compressor-workspace-root"
    >
      {/* Global Drag and Drop Overlay Backdrop */}
      {isGlobalDragging && (
        <div 
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setIsGlobalDragging(false)}
          onDrop={handleGlobalDrop}
          className="absolute inset-0 bg-emerald-900/60 dark:bg-emerald-955/80 backdrop-blur-sm border-4 border-dashed border-emerald-400 dark:border-emerald-500 rounded-2xl z-50 flex flex-col items-center justify-center text-white p-6 transition-all duration-200"
          id="global-drag-overlay"
        >
          <UploadCloud className="w-16 h-16 text-emerald-300 dark:text-emerald-400 animate-bounce mb-4" />
          <h3 className="text-xl font-bold tracking-tight">Drop your creative images anywhere!</h3>
          <p className="text-xs text-emerald-200 mt-2">
            Release to import multiple images directly into the active workspace queue.
          </p>
        </div>
      )}

      {/* Settings Column: 4 Cols */}
      <div className="lg:col-span-1 xl:col-span-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800/60 flex flex-col space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <SlidersHorizontal className="w-4 h-4 text-emerald-500" /> Compression Pitch
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Increase slider to retain sharp visual fidelity or reduce to minimize file footprint. Supports batch file uploads.
          </p>
        </div>

        {/* Quick Compress Toggle Control Switch */}
        <div 
          className="flex items-center justify-between p-3.5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200/50 dark:border-slate-800/80 shadow-3xs select-none cursor-pointer hover:border-slate-300 dark:hover:border-slate-800 transition-all group"
          onClick={handleToggleQuickCompress}
        >
          <div className="space-y-0.5 text-left">
            <label className="text-[11px] font-black uppercase text-slate-700 dark:text-slate-300 tracking-wider flex items-center gap-1.5 cursor-pointer">
              ⚡ Quick Compress
            </label>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-normal">
              Bypass previews & auto-compress as soon as files are dropped.
            </p>
          </div>
          <button
            id="quick-compress-toggle"
            type="button"
            onClick={(e) => { e.stopPropagation(); handleToggleQuickCompress(); }}
            className={`w-10 h-5.5 rounded-full p-0.5 transition-colors duration-300 focus:outline-none cursor-pointer relative shrink-0 ${
              isQuickCompressEnabled ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-800"
            }`}
            aria-label="Toggle Quick Compress"
          >
            <div
              className={`w-4.5 h-4.5 rounded-full bg-white shadow-sm transform transition-transform duration-300 ${
                isQuickCompressEnabled ? "translate-x-4.5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Drag and Drop Zone Card */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`h-40 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-all ${
            isDragging
              ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-955/20 scale-[1.01]"
              : activeItem
              ? "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-slate-400 dark:hover:border-slate-600"
              : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-705"
          }`}
          id="compressor-drop-zone"
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            multiple
            className="hidden"
          />

          <UploadCloud className={`w-10 h-10 mb-2 ${isDragging ? "text-emerald-500" : "text-slate-400"}`} />
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Drag & Drop single or multiple files
            </p>
            <p className="text-[10px] text-slate-400 dark:text-slate-550 mt-1">
              Supports continuous drops • WebP, JPEG, PNG downscale
            </p>
          </div>
        </div>

        {/* Real-time Compression Summary */}
        <div className="bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-200/50 dark:border-slate-800/80 space-y-3 shadow-sm font-sans text-left" id="compression-summary-realtime">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <h4 className="text-[11px] font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-505" /> Compression Summary
            </h4>
            <span className="text-[10px] font-semibold text-slate-400 bg-slate-50 dark:bg-slate-900 px-2 py-0.5 rounded-full">
              {queue.length} File{queue.length !== 1 ? 's' : ''}
            </span>
          </div>

          {queue.length === 0 ? (
            <div className="text-center py-3 text-[11px] text-slate-400 dark:text-slate-500">
              No images in queue. Drop or load files to forecast mobile performance metrics and Core Web Vitals rankings.
            </div>
          ) : (() => {
            const totalOriginal = queue.reduce((sum, item) => sum + item.size, 0);
            const totalProjected = queue.reduce((sum, item) => {
              if (item.compressedResult) {
                return sum + item.compressedResult.compressedSize;
              }
              // Projected estimate formula
              return sum + Math.round(item.size * (0.12 + item.quality * 0.48));
            }, 0);
            const totalSavingsBytes = Math.max(0, totalOriginal - totalProjected);
            const savingsPercentage = totalOriginal > 0 ? Math.round((totalSavingsBytes / totalOriginal) * 100) : 0;

            return (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-550 block">Original Weight</span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {formatFileSize(totalOriginal)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-550 block flex items-center gap-1">
                      Projected Weight <span className="inline-block w-1.5 h-1.5 bg-indigo-500 rounded-full animate-ping" />
                    </span>
                    <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                      {formatFileSize(totalProjected)}
                    </span>
                  </div>
                </div>

                {/* Progress bar and savings ratio */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="font-semibold text-slate-550 dark:text-slate-400">Estimated Bandwidth Savings:</span>
                    <span className="font-black text-emerald-600 dark:text-emerald-400">
                      -{savingsPercentage}% ({formatFileSize(totalSavingsBytes)})
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-905 rounded-full h-2 overflow-hidden relative border border-slate-200/20">
                    <div 
                      className="bg-gradient-to-r from-emerald-500 to-indigo-500 h-full rounded-full transition-all duration-300"
                      style={{ width: `${savingsPercentage}%` }}
                    />
                  </div>
                </div>

                <p className="text-[9.5px] text-slate-450 dark:text-slate-500 leading-normal border-t border-slate-100 dark:border-slate-900 pt-2">
                  AdSense Compliance: Photo pruning occurs within local browsers, discarding bulky EXIF camera headers prior to transmission to uphold stringent privacy mandates.
                </p>
              </div>
            );
          })()}
        </div>

        {/* Queue Management Panel */}
        {queue.length > 0 && (
          <div className="space-y-3 pt-4 border-t border-slate-200/60 dark:border-slate-800/60 flex-1 flex flex-col justify-start">
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-bold text-slate-550 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5 font-sans">
                Workspace Queue ({queue.length})
              </h4>
              <button
                onClick={handleClearQueue}
                className="text-[10px] text-rose-500 hover:text-rose-600 font-bold transition-colors cursor-pointer select-none"
              >
                Clear Queue
              </button>
            </div>

            {/* Scrollable list of files in the queue */}
            <div className="max-h-72 overflow-y-auto pr-1 space-y-2" id="workspace-queue-list">
              {queue.map((item) => {
                const isSelected = item.id === selectedId;
                const hasResult = !!item.compressedResult;

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`flex items-center justify-between p-2 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/10 ring-1 ring-emerald-500"
                        : "border-slate-100 dark:border-slate-805 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900/60 hover:border-slate-200"
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                      {/* Miniature thumbnail */}
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-105 dark:bg-slate-900 flex-shrink-0 flex items-center justify-center border border-slate-200/50 dark:border-slate-800/40 relative">
                        <img
                          src={item.originalUrl}
                          alt="thumbnail"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        {item.isCompressing && (
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate" title={item.name}>
                          {item.name}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[10px] text-slate-400 dark:text-slate-500">
                            {formatFileSize(item.size)}
                          </span>
                          {hasResult && (
                            <span className="text-[9px] font-extrabold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1 py-0.2 rounded">
                              -{item.compressedResult?.savingPercentage}%
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-1.5 ml-2">
                      {item.saveStatus?.success && (
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" title="Saved to Drive" />
                      )}
                      <button
                        onClick={(e) => handleRemoveFromQueue(item.id, e)}
                        className="p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/20 text-slate-400 hover:text-rose-500 dark:text-slate-500 transition-colors cursor-pointer shrink-0"
                        title="Remove file from queue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bulk ZIP promo banner appears when multiple files are processed */}
            {queue.filter(item => item.compressedResult).length >= 2 && (
              <div 
                className="p-3 bg-gradient-to-tr from-indigo-950/95 to-slate-900 border border-indigo-500/20 rounded-xl flex items-center justify-between text-left gap-3 shadow-lg my-1 animate-pulse"
                id="image-compressor-batch-zip-promo-banner"
              >
                <div className="min-w-0 flex-1">
                  <span className="text-[8px] font-black uppercase tracking-wider text-emerald-405 bg-emerald-950/80 px-2 py-0.5 rounded-md inline-block">
                    ⚡ Bulk ZIP Archive
                  </span>
                  <p className="text-[11px] font-bold text-white mt-1">
                    Multiple Assets Compressed
                  </p>
                  <p className="text-[9px] text-slate-300 leading-tight mt-0.5">
                    Package all {queue.filter(item => item.compressedResult).length} optimized assets into one simple download.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadAllAsZip}
                  disabled={isZipping}
                  className="px-3 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-lg transition-transform hover:scale-[1.02] active:scale-98 cursor-pointer select-none shrink-0 flex items-center gap-1 shadow-sm"
                  title="Generate and download a single ZIP package containing All compressed images"
                >
                  <FileArchive className="w-3.5 h-3.5 shrink-0" />
                  <span>ZIP All</span>
                </button>
              </div>
            )}

            {/* Batch actions bar in settings panel */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 font-sans">
              <button
                onClick={handleCompressAll}
                disabled={isBatchCompressing || queue.length === 0}
                className="col-span-2 py-2 rounded-xl bg-emerald-650 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-sm shadow-emerald-500/20"
                id="btn-compress-all-queue"
              >
                {isBatchCompressing ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Compressing Batch...
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-white text-white" />
                    Compress All ({queue.length})
                  </>
                )}
              </button>

              <button
                onClick={handleDownloadAllAsZip}
                disabled={isZipping || queue.filter(item => item.compressedResult).length === 0}
                className="col-span-2 py-2 rounded-xl bg-indigo-650 hover:bg-indigo-600 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-sm shadow-indigo-550/15"
                id="btn-download-all-zip"
              >
                {isZipping ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Packaging ZIP...
                  </>
                ) : (
                  <>
                    <FileArchive className="w-3.5 h-3.5" />
                    Download ZIP Archive (.zip)
                  </>
                )}
              </button>

              <button
                onClick={handleDownloadAll}
                disabled={queue.filter(item => item.compressedResult).length === 0}
                className="py-1.5 rounded-lg border border-slate-205 dark:border-slate-800 text-slate-700 dark:text-slate-305 bg-white dark:bg-slate-950 font-semibold text-[10px] text-center hover:bg-slate-50 dark:hover:bg-slate-900 transition-all disabled:opacity-40 cursor-pointer"
                id="btn-download-all-queue"
                title="Download all items individually via consecutive browser popups"
              >
                Download Files (Indiv.)
              </button>

              <button
                onClick={handleSaveAllToDrive}
                disabled={isBatchSaving || queue.filter(item => item.compressedResult).length === 0}
                className="py-1.5 rounded-lg border border-slate-205 dark:border-slate-800 text-slate-750 dark:text-slate-300 bg-white dark:bg-slate-950 font-semibold text-[10px] text-center hover:bg-slate-50 dark:hover:bg-slate-900 transition-all disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1"
                id="btn-save-all-drive-queue"
              >
                <Cloud className="w-3 h-3 text-emerald-500" />
                {isBatchSaving ? "Saving..." : "Save All to Drive"}
              </button>
            </div>
          </div>
        )}

        {activeItem && (
          <div className="space-y-5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
            {/* Aspect Ratio Crop Selection */}
            <div>
              <div className="flex justify-between items-center text-xs text-slate-705 dark:text-slate-300 mb-2 font-semibold select-none">
                <span>Aspect Ratio Crop</span>
                <span className="text-[10px] font-black uppercase text-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 rounded-md">
                  {aspectRatio === "original" ? "Original Ratio" : `Cropped ${aspectRatio}`}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: "original", label: "Original" },
                  { id: "1:1", label: "1:1 Square" },
                  { id: "16:9", label: "16:9 Wide" },
                  { id: "9:16", label: "9:16 Port." }
                ].map((item) => {
                  const isActive = aspectRatio === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleAspectRatioChange(item.id as any)}
                      className={`py-2 px-1 text-[11px] font-bold rounded-xl border transition-all truncate select-none cursor-pointer text-center ${
                        isActive
                          ? "bg-slate-900 border-slate-900 text-white dark:bg-emerald-500 dark:border-emerald-500 dark:text-slate-950 font-extrabold shadow-sm"
                          : "bg-white border-slate-200 text-slate-650 hover:bg-slate-50 dark:bg-slate-950 dark:border-slate-805 dark:text-slate-400 dark:hover:bg-slate-900/60"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-550 mt-1.5 leading-normal">
                Auto center-crops the layout to match industry formats.
              </div>
            </div>

            {/* Slider */}
            <div>
              <div className="flex justify-between items-center text-xs text-slate-705 dark:text-slate-300 mb-1.5 font-semibold">
                <span className="truncate max-w-[200px]">Active Layout: {activeItem.name}</span>
                <span className="text-slate-900 dark:text-white font-bold">{Math.round(quality * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={quality}
                onChange={(e) => handleQualityChange(parseFloat(e.target.value))}
                className="w-full accent-slate-800 dark:accent-emerald-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-550 mt-0.5">
                <span>Extreme reduction</span>
                <span>Max parameters</span>
              </div>
            </div>

            <button
              onClick={handleCompress}
              disabled={isCompressing}
              className="w-full inline-flex items-center justify-center py-2.5 rounded-xl bg-slate-950 dark:bg-indigo-600 text-white font-semibold text-xs hover:bg-slate-900 dark:hover:bg-indigo-500 transition-colors shadow shadow-slate-950/20 disabled:opacity-50 cursor-pointer text-center"
              id="btn-trigger-compression"
            >
              {isCompressing ? "Compressing, please wait..." : `Compress Active: ${activeItem.name}`}
            </button>
          </div>
        )}
      </div>

      {/* Comparisons and Stage Area: 5 Cols */}
      <div className="lg:col-span-1 xl:col-span-5 flex flex-col justify-between space-y-4">
        {saveStatus && (
          <div
            className={`p-4 rounded-xl border text-xs flex items-center ${
              saveStatus.success
                ? "bg-emerald-55 border-emerald-100 dark:bg-emerald-950/15 dark:border-emerald-900/40 text-emerald-800 dark:text-emerald-400"
                : "bg-rose-50 border-rose-100 dark:bg-rose-950/15 dark:border-rose-900/40 text-rose-800 dark:text-rose-400"
            }`}
          >
            <Cloud className={`w-4 h-4 mr-2 shrink-0 ${saveStatus.success ? "text-emerald-500" : "text-rose-500"}`} />
            <span>{saveStatus.msg}</span>
          </div>
        )}

        <div className="flex-1 flex flex-col bg-slate-100 dark:bg-slate-950 border border-slate-200/50 dark:border-slate-800 p-3.5 sm:p-6 min-h-[280px] sm:min-h-[380px] rounded-2xl">
          {!activeItem ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <FileImage className="w-12 h-12 text-slate-305 dark:text-slate-700 mb-2.5 animate-bounce" />
              <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-305">Workspace Queue is Empty</h4>
              <p className="text-xs text-slate-400 dark:text-slate-500 max-w-xs mt-1">
                Upload or drag multiple creator images into the workspace to initialize a compressed comparative layout.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between h-full">
              {compressedResult ? (
                /* Post-compression view */
                <div className="space-y-6 flex-1 flex flex-col justify-between">
                  {/* Sync Details Banner */}
                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200/50 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm" id="banner-compress-status">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-lg flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                          Compression Completed!
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[180px] xs:max-w-[280px]">
                          Saved {formatFileSize(compressedResult.originalSize - compressedResult.compressedSize)} space.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3 sm:space-x-4 ml-13 sm:ml-0 shrink-0">
                      <button
                        onClick={() => setIsPreviewModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-650 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/50 rounded-xl text-[10px] font-black cursor-pointer transition-all select-none shadow-xs text-left uppercase tracking-wider"
                        title="Open full-screen side-by-side quality slider"
                        id="btn-trigger-fs-comparisons"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        Compare Fullscreen
                      </button>

                      <div className="text-right">
                        <p className="text-[9px] text-slate-400 uppercase font-black tracking-wider leading-none">Saving Ratio</p>
                        <p className="text-xs font-black text-emerald-605 dark:text-emerald-400 mt-1 leading-none text-right">
                          -{compressedResult.savingPercentage}%
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Comparisons Panel Grid with Global Dashboard Preview Mode Toggles */}
                  <div className="space-y-4 flex-1 flex flex-col justify-between" id="dashboard-comparisons-block">
                    {/* Perspective switches */}
                    <div className="flex items-center justify-between border-b border-slate-200/50 dark:border-slate-800/80 pb-2.5" id="dashboard-compare-view-controls">
                      <span className="text-[10px] font-black tracking-widest uppercase text-slate-400 dark:text-slate-500">
                        Preview Modes
                      </span>
                      <div className="bg-slate-200/50 dark:bg-slate-900 p-0.5 rounded-xl flex items-center space-x-0.5 border border-slate-300/30 dark:border-slate-800">
                        {[
                          { id: "side-by-side", label: "Side-by-Side", icon: ImageIcon },
                          { id: "quick-toggle", label: "A/B Flip", icon: Eye },
                          { id: "original", label: "Original Only", icon: FileImage },
                          { id: "compressed", label: "Optimized Only", icon: Sparkles },
                        ].map((m) => {
                          const IconComp = m.icon;
                          const isActive = dashboardView === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setDashboardView(m.id as any)}
                              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[9px] font-extrabold uppercase tracking-wide transition-all cursor-pointer ${
                                isActive
                                  ? "bg-slate-950 text-white dark:bg-emerald-500 dark:text-slate-950 shadow-sm font-black"
                                  : "text-slate-550 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                              }`}
                              title={`Switch layout to ${m.label}`}
                            >
                              <IconComp className="w-3.5 h-3.5 shrink-0" />
                              <span className="hidden sm:inline-block">{m.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* View Switch Router */}
                    {dashboardView === "side-by-side" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 flex-1 items-center">
                        <div 
                          onClick={() => setIsPreviewModalOpen(true)}
                          className="space-y-2 flex flex-col items-center group/img cursor-pointer text-center select-none"
                          title="Click to view interactive full-screen comparison"
                        >
                          <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">Original Source (Click to Maximize)</p>
                          <div className="aspect-video w-full rounded-2xl bg-black/5 dark:bg-black/40 border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden relative shadow-inner">
                            <img 
                              src={originalUrl || undefined} 
                              alt="Original" 
                              className="object-contain max-h-40 font-semibold group-hover/img:scale-105 transition-transform duration-300" 
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute inset-0 bg-indigo-950/40 backdrop-blur-xs opacity-0 group-hover/img:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center text-white p-4">
                              <Maximize2 className="w-6 h-6 text-white mb-2 animate-bounce" />
                              <span className="text-[10px] font-extrabold tracking-widest uppercase">Maximize Quality Review</span>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 font-mono">
                            {formatFileSize(compressedResult.originalSize)}
                          </span>
                        </div>

                        <div 
                          onClick={() => setIsPreviewModalOpen(true)}
                          className="space-y-2 flex flex-col items-center group/img cursor-pointer text-center select-none"
                          title="Click to view interactive full-screen comparison"
                        >
                          <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider flex items-center justify-center gap-1">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-500" /> Optimized Model (Click to Maximize)
                          </p>
                          <div className="aspect-video w-full rounded-2xl bg-black/5 dark:bg-black/40 border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden relative shadow-inner">
                            <img 
                              src={compressedResult.dataUrl} 
                              alt="CompressedResult" 
                              className="object-contain max-h-40 group-hover/img:scale-105 transition-transform duration-300" 
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute inset-0 bg-indigo-950/40 backdrop-blur-xs opacity-0 group-hover/img:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center text-white p-4">
                              <Maximize2 className="w-6 h-6 text-white mb-2 animate-bounce" />
                              <span className="text-[10px] font-extrabold tracking-widest uppercase">Maximize Quality Review</span>
                            </div>
                          </div>
                          <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 font-mono">
                            {formatFileSize(compressedResult.compressedSize)}
                          </span>
                        </div>
                      </div>
                    )}

                    {dashboardView === "quick-toggle" && (
                      <div className="flex-1 flex flex-col items-center justify-center py-2">
                        <div 
                          onClick={() => setShowOriginalInAB(!showOriginalInAB)}
                          className="relative aspect-video w-full rounded-2xl bg-black/5 dark:bg-black/40 border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden cursor-pointer group shadow-inner"
                          title="Click to toggle in-place comparison"
                        >
                          <img 
                            src={showOriginalInAB ? (originalUrl || undefined) : compressedResult.dataUrl} 
                            alt="A/B Quick Switch in Dashboard" 
                            className="object-contain max-h-40 group-hover:scale-102 transition-transform duration-150" 
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute top-2.5 left-2.5 bg-slate-950/85 border border-slate-800 text-[10px] font-extrabold px-2 py-0.5 rounded uppercase tracking-wider text-white">
                            {showOriginalInAB ? "Viewing: Original" : `Viewing: Optimized (-${compressedResult.savingPercentage}%)`}
                          </div>
                          <div className="absolute inset-0 bg-indigo-950/40 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex flex-col items-center justify-center text-white select-none pointer-events-none">
                            <RefreshCw className="w-5 h-5 text-emerald-400 mb-1 animate-spin" style={{ animationDuration: '4s' }} />
                            <span className="text-[9px] font-black uppercase tracking-wider">Click anywhere to toggle comparison</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between w-full mt-3 font-mono text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-900 pt-2.5">
                          <span>Original: <strong className="text-slate-755 dark:text-slate-300 font-bold">{formatFileSize(compressedResult.originalSize)}</strong></span>
                          <span>Optimized: <strong className="text-emerald-600 dark:text-emerald-400 font-black">{formatFileSize(compressedResult.compressedSize)}</strong></span>
                        </div>
                      </div>
                    )}

                    {dashboardView === "original" && (
                      <div className="flex-1 flex flex-col items-center justify-center py-2">
                        <div 
                          onClick={() => setIsPreviewModalOpen(true)}
                          className="relative aspect-video w-full rounded-2xl bg-black/5 dark:bg-black/40 border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden cursor-pointer group shadow-inner"
                        >
                          <img 
                            src={originalUrl || undefined} 
                            alt="Original Perspective View" 
                            className="object-contain max-h-40 group-hover:scale-102 transition-transform duration-150" 
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute top-2.5 left-2.5 bg-slate-950/85 border border-slate-800 text-[10px] font-extrabold px-2 py-0.5 rounded uppercase tracking-wider text-white">
                            Original Source (100%)
                          </div>
                          <div className="absolute inset-0 bg-indigo-950/40 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex flex-col items-center justify-center text-white">
                            <Maximize2 className="w-5 h-5 text-white mb-1" />
                            <span className="text-[9px] font-black uppercase tracking-wider">Click to Open Fullscreen compare</span>
                          </div>
                        </div>
                        <div className="w-full mt-3 font-mono text-[11px] text-slate-505 border-t border-slate-100 dark:border-slate-900 pt-2.5 text-center">
                          Original Size: <strong className="text-slate-705 dark:text-slate-300 font-bold">{formatFileSize(compressedResult.originalSize)}</strong>
                        </div>
                      </div>
                    )}

                    {dashboardView === "compressed" && (
                      <div className="flex-1 flex flex-col items-center justify-center py-2">
                        <div 
                          onClick={() => setIsPreviewModalOpen(true)}
                          className="relative aspect-video w-full rounded-2xl bg-black/5 dark:bg-black/40 border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden cursor-pointer group shadow-inner"
                        >
                          <img 
                            src={compressedResult.dataUrl} 
                            alt="Optimized Perspective View" 
                            className="object-contain max-h-40 group-hover:scale-102 transition-transform duration-150" 
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute top-2.5 left-2.5 bg-emerald-500 text-slate-950 border border-emerald-600 text-[10px] font-extrabold px-2 py-0.5 rounded uppercase tracking-wider">
                            Optimized View (-{compressedResult.savingPercentage}%)
                          </div>
                          <div className="absolute inset-0 bg-indigo-950/40 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex flex-col items-center justify-center text-white">
                            <Maximize2 className="w-5 h-5 text-white mb-1" />
                            <span className="text-[9px] font-black uppercase tracking-wider">Click to Open Fullscreen compare</span>
                          </div>
                        </div>
                        <div className="w-full mt-3 font-mono text-[11px] text-slate-505 border-t border-slate-100 dark:border-slate-900 pt-2.5 text-center">
                          Optimized Size: <strong className="text-emerald-600 dark:text-emerald-400 font-black">{formatFileSize(compressedResult.compressedSize)}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Pre-compression view */
                <div className="flex-1 flex flex-col items-center justify-center text-center py-6 animate-fade-in" id="pre-compression-state">
                  <div className="w-36 h-36 border border-slate-202 dark:border-slate-800 bg-white dark:bg-slate-900 shadow rounded-2xl overflow-hidden mb-4 flex items-center justify-center">
                    <img 
                      src={originalUrl || undefined} 
                      alt="Original loaded" 
                      className="max-w-full max-h-full object-contain" 
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate max-w-xs">{activeItem.name}</h4>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                    Original File Size: {formatFileSize(activeItem.size)}
                  </p>
                  <div className="mt-4 flex items-center justify-center bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 px-3 py-1 rounded-full text-[10px] font-semibold gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-500" /> Active file loaded • Adjust quality slider to process
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Compressed Action Row */}
        {compressedResult && activeItem && (
          <div className="space-y-4 pt-3 w-full font-sans">
            <div className="flex flex-col sm:flex-row gap-4 w-full">
              <button
                onClick={handleDownload}
                className="flex-1 inline-flex items-center justify-center px-4 py-3 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-905/60 rounded-xl bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs font-semibold shadow-sm transition-all cursor-pointer"
                id="btn-download-compressed"
              >
                <Download className="w-4 h-4 mr-2 text-slate-400" />
                Download Current File
              </button>

              {user ? (
                <button
                  onClick={handleSaveToDrive}
                  disabled={isSaving}
                  className="flex-1 inline-flex items-center justify-center px-4 py-3 rounded-xl bg-slate-950 dark:bg-indigo-600 text-white hover:bg-slate-900 dark:hover:bg-indigo-500 font-semibold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                  id="btn-save-compressed-drive"
                >
                  <Cloud className="w-4 h-4 mr-2 text-emerald-400 animate-pulse" />
                  {isSaving ? "Saving to Google Drive..." : "Save to Google Drive"}
                </button>
              ) : (
                <button
                  onClick={onLogin}
                  className="flex-1 inline-flex items-center justify-center px-4 py-3 rounded-xl bg-slate-205 dark:bg-slate-800 text-slate-850 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 font-semibold text-xs transition-all pointer sm:w-auto cursor-pointer"
                  title="Authenticate Drive upload via your Google Workspace account"
                  id="btn-prompt-login-compress"
                >
                  <Cloud className="w-4 h-4 mr-2 text-slate-600" />
                  Sign in to Save to Drive
                </button>
              )}
            </div>

            {queue.filter(item => item.compressedResult).length > 0 && (
              <button
                onClick={handleDownloadAllAsZip}
                disabled={isZipping}
                className="w-full inline-flex items-center justify-center px-4 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50 border border-indigo-700"
                id="btn-download-all-zip-results"
              >
                {isZipping ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                    Compiling All Compressed Images into ZIP Archive...
                  </>
                ) : (
                  <>
                    <FileArchive className="w-4 h-4 mr-2 text-indigo-200" />
                    Download All Processed Files as ZIP (.zip) — {queue.filter(item => item.compressedResult).length} item(s) ready
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Recent Sessions Sidebar: 3 Cols */}
      <div className="lg:col-span-2 xl:col-span-3 bg-slate-50 dark:bg-slate-905/30 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800/60 flex flex-col space-y-4 text-left" id="recent-sessions-sidebar">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5 mb-1 select-none">
            <History className="w-4 h-4 text-indigo-500 animate-[spin_10s_linear_infinite]" /> Recent Sessions
          </h3>
          <p className="text-[11px] text-slate-505 dark:text-slate-400">
            Quickly access and reload parameters of your last 5 local compression batches.
          </p>
        </div>

        <div className="flex-1 flex flex-col space-y-3 overflow-y-auto max-h-[500px]" id="sessions-timeline-container">
          {sessions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 border border-dashed border-slate-205 dark:border-slate-800/80 rounded-xl bg-white dark:bg-slate-950/20 py-8">
              <History className="w-8 h-8 text-slate-300 dark:text-slate-705 mb-2.5 animate-pulse" />
              <p className="text-xs font-bold text-slate-650 dark:text-slate-300">No Historical Batches</p>
              <p className="text-[10px] text-slate-450 dark:text-slate-500 mt-1 max-w-[170px] leading-normal">
                Batch compress files in your active queue to log auto snapshots.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((session) => {
                return (
                  <div 
                    key={session.id}
                    onClick={() => handleLoadSession(session)}
                    className="group bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200/55 dark:border-slate-800/60 transition-all cursor-pointer relative flex flex-col space-y-2 select-none shadow-sm hover:shadow"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 font-mono">
                        {new Date(session.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <div className="flex items-center space-x-1">
                        <span className="text-[9px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded">
                          -{session.savingsPercentage}%
                        </span>
                        <button 
                          onClick={(e) => handleDeleteSession(session.id, e)}
                          className="p-1 rounded text-slate-300 hover:text-rose-550 dark:text-slate-600 dark:hover:text-rose-450 transition-colors"
                          title="Purge session"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="text-left font-sans">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        Batch of {session.filesCount} file{session.filesCount !== 1 ? 's' : ''}
                      </p>
                      <p className="text-[10px] text-slate-450 dark:text-slate-500 mt-0.5 truncate max-w-[180px]">
                        {session.files.map(f => f.name).join(", ")}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-900 text-[10px] text-slate-500">
                      <span>Saved Weight:</span>
                      <span className="font-mono font-bold text-slate-705 dark:text-slate-300 scale-95 origin-right">
                        {formatFileSize(session.totalOriginalSize)} ➔ {formatFileSize(session.totalCompressedSize)}
                      </span>
                    </div>

                    {/* Quick Access Restore Banner indicator line */}
                    <div className="absolute inset-x-0 bottom-0 bg-indigo-500 h-0.5 rounded-b-xl scale-x-0 group-hover:scale-x-100 transition-transform duration-300" />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Full-Screen Image Preview Modal */}
      {isPreviewModalOpen && compressedResult && (
        <div 
          className="fixed inset-0 z-[100] bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-between p-4 sm:p-6 text-white font-sans overflow-hidden outline-none"
          id="fullscreen-compare-modal"
          onKeyDown={(e) => {
            if (e.key === "Escape") setIsPreviewModalOpen(false);
          }}
          tabIndex={0}
        >
          {/* Top Control Bar */}
          <div className="w-full max-w-7xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4 shrink-0">
            <div className="text-left">
              <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest bg-indigo-950/50 border border-indigo-900/60 px-2.5 py-1 rounded-md">
                Interactive Multi-Mode Quality Compare
              </span>
              <h4 className="text-sm sm:text-base font-extrabold text-white truncate max-w-xs sm:max-w-xl mt-1 leading-tight">
                {activeItem?.name}
              </h4>
              <p className="text-[11px] text-slate-400 mt-1">
                Original Size: <span className="font-mono text-slate-305 font-bold">{formatFileSize(compressedResult.originalSize)}</span> • 
                Compressed: <span className="font-mono text-emerald-405 font-bold">{formatFileSize(compressedResult.compressedSize)}</span> • 
                Savings ratio: <span className="text-emerald-400 font-black">-{compressedResult.savingPercentage}%</span>
              </p>
            </div>

            {/* Render Mode Selectors */}
            <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto select-none">
              <div className="bg-slate-900 border border-slate-800 p-1 rounded-xl flex items-center space-x-1">
                {[
                  { id: "side-by-side", label: "Side-by-Side" },
                  { id: "slider", label: "Interactive Slider" },
                  { id: "ab-toggle", label: "A/B Quick Switch" },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setPreviewMode(mode.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                      previewMode === mode.id
                        ? "bg-indigo-600 text-white"
                        : "text-slate-405 hover:text-white"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {/* Download & Close actions */}
              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-550 text-white text-xs font-black uppercase tracking-wider rounded-xl cursor-pointer transition-colors shadow-md"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>

              <button
                onClick={() => setIsPreviewModalOpen(false)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl cursor-pointer transition-colors"
                title="Close modal (ESC)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Core Interactive Comparison Area */}
          <div className="flex-1 w-full max-w-7xl flex items-center justify-center p-2 sm:p-4 min-h-0">
            {previewMode === "side-by-side" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full h-full max-h-[70vh] items-center">
                {/* Original side */}
                <div className="flex flex-col h-full bg-slate-900/30 border border-slate-800 rounded-2xl p-4 min-h-0 overflow-hidden text-center justify-between">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-900/60 px-2.5 py-1 rounded border border-slate-800 self-center">
                    Original Source (100% Raw)
                  </span>
                  <div className="flex-1 flex items-center justify-center min-h-0 mt-4 overflow-hidden rounded-xl bg-black/40">
                    <img 
                      src={originalUrl || undefined} 
                      alt="Original full quality" 
                      className="max-h-[50vh] object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span className="text-xs font-black font-mono text-slate-400 mt-3 block">
                    {formatFileSize(compressedResult.originalSize)}
                  </span>
                </div>

                {/* Compressed side */}
                <div className="flex flex-col h-full bg-slate-900/30 border border-slate-800 rounded-2xl p-4 min-h-0 overflow-hidden text-center justify-between">
                  <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest bg-emerald-950/20 px-2.5 py-1 rounded border border-emerald-900/40 self-center">
                    Optimized Quality Model (-{compressedResult.savingPercentage}%)
                  </span>
                  <div className="flex-1 flex items-center justify-center min-h-0 mt-4 overflow-hidden rounded-xl bg-black/40">
                    <img 
                      src={compressedResult.dataUrl} 
                      alt="Optimized full quality" 
                      className="max-h-[50vh] object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span className="text-xs font-black font-mono text-emerald-405 mt-3 block">
                    {formatFileSize(compressedResult.compressedSize)}
                  </span>
                </div>
              </div>
            )}

            {previewMode === "slider" && (
              <div 
                ref={sliderContainerRef}
                onMouseMove={onSliderMouseMove}
                onTouchMove={onSliderTouchMove}
                className="relative w-full max-w-4xl aspect-[16/10] sm:aspect-video rounded-2xl border border-slate-800 bg-black/40 overflow-hidden select-none cursor-ew-resize max-h-[70vh]"
                id="preview-contrast-slider-container"
              >
                {/* Optimized image as background */}
                <img 
                  src={compressedResult.dataUrl} 
                  alt="Optimized side element"
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                  referrerPolicy="no-referrer"
                />
                
                {/* Original image as absolute clip layer overlay */}
                <div 
                  className="absolute inset-y-0 left-0 overflow-hidden"
                  style={{ width: `${sliderPosition}%` }}
                >
                  <img 
                    src={originalUrl || undefined} 
                    alt="Original side element"
                    className="absolute inset-y-0 left-0 h-full object-contain pointer-events-none"
                    style={{ 
                      width: sliderContainerRef.current?.clientWidth || "800px", 
                      maxWidth: "none" 
                    }}
                    referrerPolicy="no-referrer"
                  />
                </div>

                {/* Slider bar splitter line element */}
                <div 
                  className="absolute inset-y-0 w-1 bg-indigo-550 shadow-lg flex items-center justify-center cursor-ew-resize"
                  style={{ left: `${sliderPosition}%` }}
                >
                  <div className="w-8 h-8 rounded-full bg-indigo-600 border border-slate-755 flex items-center justify-center font-bold text-xs select-none shadow">
                    ↔
                  </div>
                </div>

                {/* Overlay Badge Labels */}
                <span className="absolute left-4 top-4 text-[9px] font-black uppercase text-white bg-slate-900/80 px-2 py-0.5 rounded shadow">
                  Original
                </span>
                <span className="absolute right-4 top-4 text-[9px] font-black uppercase text-emerald-400 bg-slate-900/80 px-2 py-0.5 rounded shadow">
                  Optimized
                </span>
              </div>
            )}

            {previewMode === "ab-toggle" && (
              <div 
                onClick={() => setShowOriginalInAB(!showOriginalInAB)}
                className="relative w-full max-w-3xl aspect-[16/10] sm:aspect-video rounded-3xl border border-slate-800 bg-black/40 overflow-hidden cursor-pointer select-none max-h-[70vh] flex flex-col items-center justify-center group"
                title="Click anywhere to toggle before/after in-place comparison"
              >
                <img 
                  src={showOriginalInAB ? (originalUrl || undefined) : compressedResult.dataUrl} 
                  alt="A/B toggle element"
                  className="max-w-full max-h-full object-contain transition-all duration-150"
                  referrerPolicy="no-referrer"
                />

                {/* Interactive Status Indicator Overlay */}
                <div className="absolute inset-x-0 bottom-6 flex items-center justify-center select-none pointer-events-none outline-none">
                  <div className="bg-slate-950/85 text-[11px] font-black uppercase rounded-2xl px-4 py-2 border border-slate-800 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-505 animate-pulse" />
                    Viewing: <span className={showOriginalInAB ? "text-indigo-400" : "text-emerald-400"}>
                      {showOriginalInAB ? `Original (${formatFileSize(compressedResult.originalSize)})` : `Optimized (${formatFileSize(compressedResult.compressedSize)})`}
                    </span>
                    <span className="text-slate-500 font-normal px-1">|</span>
                    <span className="text-[10px] text-slate-400 group-hover:text-white transition-colors">Click anywhere to flip</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom instructions row */}
          <div className="w-full text-center text-xs text-slate-550 select-none pb-2 border-t border-slate-900 pt-3 flex flex-col sm:flex-row items-center justify-between gap-2 max-w-7xl shrink-0">
            <p>💡 Interactive compare modes allow validating precision artifact rendering prior to production distribution.</p>
            <button 
              onClick={() => setIsPreviewModalOpen(false)}
              className="text-indigo-400 hover:text-white font-extrabold cursor-pointer transition-colors"
            >
              Close Quality Viewer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
