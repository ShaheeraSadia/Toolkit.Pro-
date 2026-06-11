import React, { useState, useRef, useEffect } from "react";
import { User } from "firebase/auth";
import { DriveFile } from "../types";
import { deleteDriveFile, getOrCreateFolder, uploadFileToDrive, createDriveFolder, moveDriveFile } from "../lib/drive";
import {
  Cloud,
  RefreshCw,
  Search,
  Trash2,
  ExternalLink,
  Eye,
  FileImage,
  Filter,
  UploadCloud,
  Check,
  AlertCircle,
  Copy,
  ChevronLeft,
  ChevronRight,
  X,
  Folder,
  FolderPlus,
  Move,
} from "lucide-react";

interface DriveExplorerProps {
  user: User | null;
  accessToken: string | null;
  files: DriveFile[];
  isLoading: boolean;
  onRefresh: () => void;
  onSelectTab: (tab: any) => void;
}

export default function DriveExplorer({
  user,
  accessToken,
  files,
  isLoading,
  onRefresh,
  onSelectTab,
}: DriveExplorerProps) {
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "quote" | "compress" | "qr" | "palette" | "general">("all");
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  // Real-time network and session sync status monitoring
  const [isOnline, setIsOnline] = useState(typeof window !== "undefined" ? window.navigator.onLine : true);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Directory Organization state variables
  const [appRootId, setAppRootId] = useState<string | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [currentPath, setCurrentPath] = useState<{ id: string; name: string }[]>([]);
  const [viewMode, setViewMode] = useState<"tree" | "flat">("tree");

  // Create Folder state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  // Moving file state
  const [movingFile, setMovingFile] = useState<DriveFile | null>(null);
  const [isMovingFile, setIsMovingFile] = useState(false);

  // Auto-resolve ToolkitPro application folder ID
  useEffect(() => {
    if (!accessToken) return;

    const tkFolder = files.find(
      (f) => f.mimeType === "application/vnd.google-apps.folder" && f.name === "ToolkitPro"
    );

    if (tkFolder) {
      setAppRootId(tkFolder.id);
      if (!currentFolderId) {
        setCurrentFolderId(tkFolder.id);
        setCurrentPath([{ id: tkFolder.id, name: "ToolkitPro" }]);
      }
    } else {
      getOrCreateFolder(accessToken, "ToolkitPro")
        .then((id) => {
          setAppRootId(id);
          if (!currentFolderId) {
            setCurrentFolderId(id);
            setCurrentPath([{ id, name: "ToolkitPro" }]);
          }
        })
        .catch((err) => console.error("Failed to lazily establish app root folder:", err));
    }
  }, [files, accessToken]);

  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ success?: boolean; msg?: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fileToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const uploadFiles = async (filesToUpload: File[]) => {
    if (!accessToken) {
      setUploadStatus({
        success: false,
        msg: "Please connect your Google Drive account first.",
      });
      return;
    }

    setIsUploading(true);
    setUploadStatus(null);

    try {
      // 1. Resolve target folder - upload to the currently browsed folder if inside custom subfolders,
      // otherwise default to standard 'ToolkitPro/Uploads' folder.
      let targetFolderId = currentFolderId;
      let targetFolderName = currentPath[currentPath.length - 1]?.name || "ToolkitPro";

      if (!targetFolderId || targetFolderId === appRootId) {
        const appFolderId = appRootId || (await getOrCreateFolder(accessToken, "ToolkitPro"));
        targetFolderId = await getOrCreateFolder(accessToken, "Uploads", appFolderId);
        targetFolderName = "ToolkitPro/Uploads";
      }

      let successCount = 0;
      for (const file of filesToUpload) {
        try {
          const base64DataUrl = await fileToDataUrl(file);
          await uploadFileToDrive(
            accessToken,
            file.name,
            file.type || "application/octet-stream",
            base64DataUrl,
            targetFolderId
          );
          successCount++;
        } catch (uploadErr) {
          console.error(`Failed to upload ${file.name}:`, uploadErr);
        }
      }

      if (successCount === filesToUpload.length) {
        setUploadStatus({
          success: true,
          msg: `Successfully uploaded ${successCount} ${successCount === 1 ? "file" : "files"} to "${targetFolderName}" folder!`,
        });
      } else if (successCount > 0) {
        setUploadStatus({
          success: true,
          msg: `Uploaded ${successCount} out of ${filesToUpload.length} files to "${targetFolderName}" folder.`,
        });
      } else {
        throw new Error("Unable to upload files. Please make sure they are valid files.");
      }

      onRefresh();
    } catch (err: any) {
      console.error(err);
      setUploadStatus({
        success: false,
        msg: err.message || "Failed to upload files to Google Drive.",
      });
    } finally {
      setIsUploading(false);
      // Auto dismiss success toast after 6 seconds
      setTimeout(() => {
        setUploadStatus((prev) => (prev?.success ? null : prev));
      }, 6000);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const filesToUpload = Array.from(e.dataTransfer.files) as File[];
    if (filesToUpload.length === 0) return;

    await uploadFiles(filesToUpload);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const filesToUpload = Array.from(e.target.files) as File[];
    if (filesToUpload.length === 0) return;

    await uploadFiles(filesToUpload);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDelete = async (fileId: string, fileName: string) => {
    if (!accessToken) return;

    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${fileName}" from your Google Drive? This action cannot be undone.`
    );
    if (!confirmed) return;

    setIsDeletingId(fileId);
    try {
      await deleteDriveFile(accessToken, fileId);
      onRefresh(); // Reload files
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to delete file from Google Drive.");
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleCreateFolderAction = async () => {
    if (!accessToken || !newFolderName.trim()) return;

    setIsCreatingFolder(true);
    try {
      const activeFolderId = currentFolderId || appRootId || (await getOrCreateFolder(accessToken, "ToolkitPro"));
      await createDriveFolder(accessToken, newFolderName.trim(), activeFolderId);
      
      setNewFolderName("");
      setShowCreateModal(false);
      onRefresh(); // Refresh and rebuild structures
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to create folder in Google Drive.");
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleMoveFileAction = async (targetFolderId: string) => {
    if (!accessToken || !movingFile) return;

    setIsMovingFile(true);
    try {
      const previousParentId = currentFolderId || (movingFile.parents && movingFile.parents[0]) || appRootId || "";
      await moveDriveFile(accessToken, movingFile.id, targetFolderId, previousParentId);
      
      setMovingFile(null);
      onRefresh(); // Reload files
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to move file in Google Drive.");
    } finally {
      setIsMovingFile(false);
    }
  };

  const enterFolder = (folder: DriveFile) => {
    const updatedPath = [...currentPath, { id: folder.id, name: folder.name }];
    setCurrentPath(updatedPath);
    setCurrentFolderId(folder.id);
  };

  const navigateToFolderFromBreadcrumb = (index: number) => {
    const newPath = currentPath.slice(0, index + 1);
    setCurrentPath(newPath);
    setCurrentFolderId(newPath[index].id);
  };

  // Classify file based on its name prefixes/suffix
  const getFileCategory = (name: string): "quote" | "compress" | "qr" | "palette" | "general" => {
    const n = name.toLowerCase();
    if (n.startsWith("quote_designer_")) return "quote";
    if (n.includes("_compressed")) return "compress";
    if (n.startsWith("qr_code_")) return "qr";
    if (n.startsWith("color_palette_")) return "palette";
    return "general";
  };

  // Retrieve folders nested inside current directory (under folder view mode)
  const currentFolders = files.filter((f) => {
    if (f.mimeType !== "application/vnd.google-apps.folder") return false;
    if (f.id === appRootId) return false;

    // Check directory bounds
    const parentId = currentFolderId || appRootId;
    const isDirectChild = f.parents?.includes(parentId || "");

    const matchesSearch = f.name.toLowerCase().includes(search.toLowerCase());
    return isDirectChild && matchesSearch;
  });

  // Retrieve files nested inside current directory
  const currentFiles = files.filter((f) => {
    if (f.mimeType === "application/vnd.google-apps.folder") return false;

    // Filter by hierarchy if tree mode is active
    if (viewMode === "tree") {
      const parentId = currentFolderId || appRootId;
      const isDirectChild = f.parents?.includes(parentId || "");
      if (!isDirectChild) return false;
    }

    const matchesSearch = f.name.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;

    if (filterType !== "all") {
      const cat = getFileCategory(f.name);
      if (cat !== filterType) return false;
    }

    return true;
  });

  const getHiResImage = (link?: string) => {
    if (!link) return "";
    return link.replace(/=s\d+(-c)?$/, "=s1000");
  };

  const formatBytes = (bytesStr?: string) => {
    if (!bytesStr) return "Unknown size";
    const bytes = parseInt(bytesStr, 10);
    if (isNaN(bytes)) return bytesStr;
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handlePrevPreview = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (previewIndex !== null && previewIndex > 0) {
      setPreviewIndex(previewIndex - 1);
      setCopiedLink(false);
    }
  };

  const handleNextPreview = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (previewIndex !== null && previewIndex < currentFiles.length - 1) {
      setPreviewIndex(previewIndex + 1);
      setCopiedLink(false);
    }
  };

  const handleCopyLink = (url?: string) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const isSyncing = isOnline && !!accessToken && (isLoading || isUploading || isCreatingFolder || isMovingFile || isDeletingId !== null);
  const syncStatus: "Online" | "Syncing" | "Offline" = !isOnline || !accessToken
    ? "Offline"
    : isSyncing
      ? "Syncing"
      : "Online";

  return (
    <div className="space-y-6 font-sans">
      {/* DRIVE HEADER WITH INTEGRATED REAL-TIME SYNC STATUS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-150/40 dark:border-slate-800/80 shadow-sm transition-colors">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30">
              <Cloud className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white font-sans">Google Drive Cloud Workspace</h3>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xl font-medium">
            Save, sync, and organize compressed files, customized card design assets, and median-cut color spectrum palettes in your secure personal Google Drive.
          </p>
        </div>

        {/* Sync status pill visual display */}
        <div className="flex items-center gap-2.5 sm:self-center">
          <span className="text-[10px] font-black text-slate-400 dark:text-slate-505 uppercase tracking-widest font-mono">
            SYNC STATUS:
          </span>
          
          {syncStatus === "Offline" && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-850 text-slate-600 dark:text-slate-400 text-xs font-bold font-mono border border-slate-200 dark:border-slate-800 shadow-3xs">
              <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-600 shrink-0" />
              <span>Offline</span>
            </div>
          )}

          {syncStatus === "Syncing" && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-955/35 text-indigo-700 dark:text-indigo-400 text-xs font-bold font-mono border border-indigo-100/60 dark:border-indigo-900/30 shadow-3xs">
              <RefreshCw className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-405 animate-spin shrink-0" />
              <span>Syncing...</span>
            </div>
          )}

          {syncStatus === "Online" && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-955/35 text-emerald-800 dark:text-emerald-400 text-xs font-bold font-mono border border-emerald-100/60 dark:border-emerald-900/30 shadow-3xs">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span>Online</span>
            </div>
          )}
        </div>
      </div>

      {/* File Drop Zone / Upload Area */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-3xl p-8 text-center transition-all duration-300 cursor-pointer overflow-hidden ${
          isDragOver
            ? "border-emerald-500 bg-emerald-50/40 dark:border-emerald-500 dark:bg-emerald-950/20 scale-[0.99] shadow-inner"
            : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900 hover:shadow-md"
        }`}
        id="drive-drop-zone"
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileSelect}
          multiple
          className="hidden"
        />

        {isUploading ? (
          <div className="flex flex-col items-center justify-center space-y-3 animate-pulse">
            <RefreshCw className="w-10 h-10 text-emerald-500 animate-spin" />
            <span className="text-xs font-bold text-slate-800 dark:text-white">
              Uploading files to drive folder...
            </span>
            <p className="text-[11px] text-slate-450 dark:text-slate-505">
              Please don't close this window during the import process.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center space-y-3">
            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-full border border-slate-100 dark:border-slate-850">
              <UploadCloud className={`w-8 h-8 ${isDragOver ? "text-emerald-500 animate-bounce" : "text-slate-400 dark:text-slate-550"}`} />
            </div>
            
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-slate-800 dark:text-white">
                Drag & Drop files from your desktop
              </h4>
              <p className="text-[11.5px] text-slate-450 dark:text-slate-500 max-w-sm mx-auto">
                Or <span className="text-emerald-500 font-semibold underline">browse local files</span> to upload instantly to your specific <span className="font-semibold text-slate-700 dark:text-slate-350">{currentPath[currentPath.length - 1]?.name || "ToolkitPro"}</span> folder on Google Drive.
              </p>
            </div>
          </div>
        )}

        {/* Global Notifications for Upload status */}
        {uploadStatus && (
          <div
            className={`absolute inset-x-0 bottom-0 py-2.5 px-4 text-[11px] font-semibold text-center border-t flex items-center justify-center gap-1.5 transition-all ${
              uploadStatus.success
                ? "bg-emerald-50 border-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900/40 dark:text-emerald-300"
                : "bg-rose-50 border-rose-100 text-rose-800 dark:bg-rose-955/40 dark:border-rose-900/40 dark:text-rose-300"
            }`}
            onClick={(e) => {
              e.stopPropagation(); // Prevent file picker opening when dismissing message
              setUploadStatus(null);
            }}
          >
            {uploadStatus.success ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
            )}
            <span className="truncate">{uploadStatus.msg}</span>
            <span className="text-[9px] font-normal text-slate-400 dark:text-slate-550 ml-1 leading-none hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
              (Dismiss)
            </span>
          </div>
        )}
      </div>

      {/* Search and Filters Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        {/* Search Input with inline helper tags */}
        <div className="relative flex-1 max-w-md flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved files in Drive..."
            className="w-full text-xs pl-10 pr-20 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-slate-800 dark:focus:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-905 dark:text-white shadow-inner"
          />
          {search ? (
            <div className="absolute right-2 flex items-center gap-1.5">
              <span className="text-[9px] font-bold text-indigo-650 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-1.5 py-0.5 rounded">
                {currentFiles.length} found
              </span>
              <button
                onClick={() => setSearch("")}
                className="text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-350 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold cursor-pointer"
                title="Clear search"
              >
                ×
              </button>
            </div>
          ) : (
            <span className="absolute right-3.5 text-[10px] font-bold text-slate-300 dark:text-slate-655 pointer-events-none">
              Ctrl + F
            </span>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-400 dark:text-slate-500 mr-1.5 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Filter:
          </span>
          {[
            { id: "all", label: "All Items" },
            { id: "quote", label: "Quote Cards" },
            { id: "compress", label: "JPEG Compressions" },
            { id: "qr", label: "QR Codes" },
            { id: "palette", label: "Color Palettes" },
            { id: "general", label: "Your Uploads" },
          ].map((type) => (
            <button
              key={type.id}
              onClick={() => setFilterType(type.id as any)}
              className={`px-3 py-1.5 rounded-lg border font-medium transition-all cursor-pointer ${
                filterType === type.id
                  ? "bg-slate-950 dark:bg-indigo-650 border-slate-900 dark:border-indigo-600 text-white shadow"
                  : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
              }`}
            >
              {type.label}
            </button>
          ))}

          {/* Sync Manual Refresh */}
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="ml-auto inline-flex items-center gap-1 bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900 rounded-lg px-3 py-1.5 font-medium cursor-pointer disabled:opacity-50"
            id="btn-refresh-drive-list"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-400 ${isLoading ? "animate-spin" : ""}`} />
            Sync
          </button>
        </div>
      </div>

      {/* Directory Browser Subbar */}
      {accessToken && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/50 px-4 py-3 rounded-2xl border border-slate-150 dark:border-slate-800/60 shadow-xs">
          {/* Left Side: Path Breadcrumbs */}
          <div className="flex items-center space-x-1 overflow-x-auto py-1 scrollbar-none text-xs text-slate-550 custom-scrollbar">
            <Folder className="w-4 h-4 text-emerald-500 shrink-0" />
            {currentPath.map((folder, index) => (
              <React.Fragment key={folder.id}>
                {index > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-350 shrink-0" />}
                <button
                  type="button"
                  onClick={() => navigateToFolderFromBreadcrumb(index)}
                  className={`font-semibold hover:text-indigo-650 dark:hover:text-indigo-400 hover:underline shrink-0 ${
                    index === currentPath.length - 1
                      ? "text-slate-905 dark:text-white pointer-events-none font-bold"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {folder.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          {/* Right Side: viewMode buttons + "Create Folder" button */}
          <div className="flex items-center gap-2">
            {/* View Mode Switcher */}
            <div className="bg-slate-200/65 dark:bg-slate-955 p-1 rounded-xl border border-slate-200/50 dark:border-slate-850 flex items-center text-xs">
              <button
                type="button"
                onClick={() => setViewMode("tree")}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer select-none ${
                  viewMode === "tree"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                Folder view
              </button>
              <button
                type="button"
                onClick={() => setViewMode("flat")}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer select-none ${
                  viewMode === "flat"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-505 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                Flat view
              </button>
            </div>

            {/* Create Folder button */}
            <button
              type="button"
              onClick={() => {
                setNewFolderName("");
                setShowCreateModal(true);
              }}
              disabled={!accessToken}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-350 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 px-3 py-2 rounded-xl transition-all cursor-pointer select-none disabled:opacity-50"
              id="btn-create-folder"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Create Folder</span>
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        /* Progress Loader grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white dark:bg-slate-900 border border-slate-105 dark:border-slate-800 rounded-2xl h-44 p-4 flex flex-col justify-between">
              <div className="w-full h-24 bg-slate-100 dark:bg-slate-800/80 rounded-xl" />
              <div className="space-y-1.5 mt-2">
                <div className="h-3 w-3/4 bg-slate-100 dark:bg-slate-800/80 rounded" />
                <div className="h-2 w-1/2 bg-slate-100 dark:bg-slate-800/80 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : viewMode === "tree" && currentFolders.length === 0 && currentFiles.length === 0 ? (
        /* Empty Folder / Directory state */
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-12 text-center flex flex-col items-center justify-center min-h-[260px] shadow-sm animate-fade-in">
          <Folder className="w-12 h-12 text-slate-200 dark:text-slate-700 mb-2" />
          <h4 className="text-sm font-bold text-slate-800 dark:text-white">This folder is empty</h4>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-sm leading-relaxed">
            Drag-and-drop elements or upload files here to save them directly to <span className="font-semibold text-slate-700 dark:text-slate-350">{currentPath[currentPath.length - 1]?.name}</span>, or click "Create Folder" to set up further custom subdivisions.
          </p>
        </div>
      ) : currentFiles.length === 0 && viewMode === "flat" ? (
        /* Empty Flat Filter / Search state */
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-12 text-center flex flex-col items-center justify-center min-h-[260px] shadow-sm animate-fade-in">
          <Cloud className="w-12 h-12 text-slate-200 dark:text-slate-700 mb-2" />
          <h4 className="text-sm font-bold text-slate-800 dark:text-white">No synchronized files found</h4>
          <p className="text-xs text-slate-400 dark:text-slate-500 max-w-sm mt-1 mb-6 leading-relaxed">
            {search || filterType !== "all"
              ? "We couldn't match any saved assets with your current search criteria."
              : "Your custom Google Drive file list is empty! Open creative modules and click 'Save to Google Drive' to secure templates in your cloud space."}
          </p>
          {(search || filterType !== "all") ? (
            <button
              onClick={() => {
                setSearch("");
                setFilterType("all");
              }}
              className="text-xs font-semibold text-slate-900 dark:text-slate-300 border border-slate-200 dark:border-slate-800 px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-xl bg-white dark:bg-slate-950 cursor-pointer"
            >
              Reset Filters
            </button>
          ) : (
            <div className="flex flex-wrap gap-3 font-semibold text-xs justify-center">
              <button
                onClick={() => onSelectTab("quote")}
                className="bg-slate-950 dark:bg-indigo-650 text-white rounded-xl px-4 py-2 hover:bg-slate-900 dark:hover:bg-indigo-700 shadow transition-colors cursor-pointer"
                id="btn-goto-quote"
              >
                Create Quote Card
              </button>
              <button
                onClick={() => onSelectTab("compress")}
                className="bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors cursor-pointer"
                id="btn-goto-compress"
              >
                Compress Image
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Composite Folders and Files content spaces */
        <div className="space-y-8 text-left animate-fade-in">
          {/* FOLDERS GRID PANEL */}
          {viewMode === "tree" && currentFolders.length > 0 && (
            <div className="space-y-3">
              <h5 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400 dark:text-slate-500 pl-1 flex items-center gap-1.5 scroll-mt-6">
                <Folder className="w-3.5 h-3.5 text-slate-450" />
                Folders ({currentFolders.length})
              </h5>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {currentFolders.map((folder) => (
                  <div
                    key={folder.id}
                    onClick={() => enterFolder(folder)}
                    className="bg-white dark:bg-slate-900 px-4 py-3.5 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center justify-between group cursor-pointer hover:border-slate-350 dark:hover:border-slate-700 hover:shadow-xs transition-all text-left"
                  >
                    <div className="flex items-center space-x-3 overflow-hidden">
                      <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl group-hover:scale-105 transition-all text-emerald-600 dark:text-emerald-400">
                        <Folder className="w-4 h-4 fill-emerald-100 dark:fill-emerald-900" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 dark:text-white truncate" title={folder.name}>
                        {folder.name}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(folder.id, folder.name);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-rose-605 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all cursor-pointer flex items-center justify-center shrink-0"
                      title="Permanently remove folder"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* FILES GRID PANEL */}
          <div className="space-y-3">
            {viewMode === "tree" && currentFolders.length > 0 && currentFiles.length > 0 && (
              <h5 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400 dark:text-slate-505 pl-1 flex items-center gap-1.5 pt-2">
                <FileImage className="w-3.5 h-3.5 text-slate-450" />
                Files ({currentFiles.length})
              </h5>
            )}

            {currentFiles.length === 0 && viewMode === "tree" && currentFolders.length > 0 ? (
              <div className="text-center text-xs text-slate-400 dark:text-slate-500 italic py-6">
                No files inside this directory. Navigate to one of the folders above or upload files directly.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6">
                {currentFiles.map((file) => {
                  const cat = getFileCategory(file.name);
                  const globalIndex = currentFiles.indexOf(file);
                  return (
                    <div
                      key={file.id}
                      className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-100 dark:border-slate-850 overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between group animate-fade-in"
                    >
                      {/* Upper thumbnail preview container */}
                      <div
                        onClick={() => setPreviewIndex(globalIndex)}
                        className="h-36 bg-slate-55 dark:bg-slate-900 border-b border-slate-50 dark:border-slate-850/60 flex items-center justify-center relative select-none cursor-pointer overflow-hidden"
                      >
                        {file.thumbnailLink ? (
                          <img
                            src={file.thumbnailLink}
                            alt={file.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform group-hover:scale-102"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex flex-col items-center text-slate-400">
                            <FileImage className="w-10 h-10 text-slate-300 dark:text-slate-650" />
                          </div>
                        )}

                        {/* Hover Quick Preview Action */}
                        <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                          <span className="inline-flex items-center gap-1.5 bg-white text-slate-900 px-3 py-1.5 rounded-full text-[11px] font-bold shadow-md transform translate-y-2 group-hover:translate-y-0 transition-all duration-300">
                            <Eye className="w-3.5 h-3.5 text-indigo-505" />
                            Preview File
                          </span>
                        </div>

                        {/* Thumbnail Badge categorization overlays */}
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center rounded-md bg-slate-955 dark:bg-slate-900/90 px-2 py-1 text-[10px] font-bold text-white shadow uppercase tracking-wide">
                          {cat}
                        </span>
                      </div>

                      {/* File Info parameters */}
                      <div className="p-4 space-y-3.5 flex-1 flex flex-col justify-between text-left">
                        <div>
                          <h5 className="text-xs font-bold text-slate-800 dark:text-white truncate" title={file.name}>
                            {file.name}
                          </h5>
                          <p className="text-[10px] text-slate-450 dark:text-slate-505 mt-0.5">
                            Uploaded on {new Date(file.createdTime).toLocaleDateString()}
                          </p>
                        </div>

                        {/* Action drawers */}
                        <div className="flex items-center space-x-1.5 pt-2 border-t border-slate-100 dark:border-slate-850 text-xs">
                          {/* Fast Preview Eye Action */}
                          <button
                            type="button"
                            onClick={() => setPreviewIndex(globalIndex)}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 transition-all gap-1 cursor-pointer"
                            title="Sleek File Preview"
                            id={`btn-preview-${file.id}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Organize file structure location */}
                          <button
                            type="button"
                            onClick={() => setMovingFile(file)}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 dark:border-slate-850 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 transition-all gap-1 cursor-pointer"
                            title="Move file to another dynamic directory folder"
                          >
                            <Move className="w-3.5 h-3.5 text-slate-400" />
                          </button>

                          {/* View File in Google Drive layout */}
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 inline-flex items-center justify-center px-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-905 text-slate-707 dark:text-slate-300 font-semibold text-[10px] bg-white dark:bg-slate-900 transition-all gap-1 cursor-pointer"
                          >
                            View
                            <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                          </a>

                          {/* Delete item secure dispatch */}
                          <button
                            type="button"
                            onClick={() => handleDelete(file.id, file.name)}
                            disabled={isDeletingId === file.id}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-455 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-450 hover:bg-rose-50 dark:hover:bg-rose-955/20 border border-transparent hover:border-rose-100 dark:hover:border-rose-900/40 transition-all cursor-pointer"
                            title="Permanently remove file from Google Drive"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Interactive Lightbox / Modal File Preview */}
      {previewIndex !== null && currentFiles[previewIndex] && (() => {
        const previewFile = currentFiles[previewIndex];
        return (
          <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in"
            id="preview-file-modal"
            onClick={() => setPreviewIndex(null)}
          >
            <div 
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-slate-100 dark:border-slate-800 overflow-hidden shadow-2xl flex flex-col md:flex-row animate-scale-up"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Left Portion: Big Image/File Type Visual representation */}
              <div className="relative md:w-3/5 bg-slate-50/50 dark:bg-black/20 min-h-[300px] md:min-h-[420px] flex items-center justify-center border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800 overflow-hidden">
                {previewFile.thumbnailLink ? (
                  <img
                    src={getHiResImage(previewFile.thumbnailLink)}
                    alt={previewFile.name}
                    referrerPolicy="no-referrer"
                    className="max-h-[380px] max-w-full object-contain p-4 self-center rounded-2xl drop-shadow-lg transition-transform"
                  />
                ) : (
                  <div className="flex flex-col items-center space-y-2.5 text-slate-400 dark:text-slate-500">
                    <div className="p-5 bg-slate-100 dark:bg-slate-850 rounded-full">
                      <FileImage className="w-14 h-14 text-indigo-500" />
                    </div>
                    <span className="text-[10px] uppercase tracking-wider font-bold">Preview not available</span>
                  </div>
                )}

                {/* Slider Navigation arrows */}
                {previewIndex > 0 && (
                  <button
                    onClick={(e) => handlePrevPreview(e)}
                    className="absolute left-3 p-2.5 rounded-full bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 shadow-md transition-all cursor-pointer border border-slate-200/50 dark:border-slate-800"
                    title="Previous item"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                {previewIndex < currentFiles.length - 1 && (
                  <button
                    onClick={(e) => handleNextPreview(e)}
                    className="absolute right-3 p-2.5 rounded-full bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 shadow-md transition-all cursor-pointer border border-slate-200/50 dark:border-slate-800"
                    title="Next item"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Right Portion: File Info details & Interactive Actions */}
              <div className="md:w-2/5 p-6 flex flex-col justify-between text-left space-y-5">
                <div className="space-y-4">
                  <div className="flex items-start justify-between">
                    <span className="inline-flex items-center rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/45 px-2.5 py-1 text-[9.5px] font-bold text-indigo-600 dark:text-indigo-300 uppercase tracking-widest leading-none">
                      {getFileCategory(previewFile.name)}
                    </span>
                    <button
                      onClick={() => setPreviewIndex(null)}
                      className="p-1 px-1.5 rounded-lg text-slate-400 dark:text-slate-555 hover:text-slate-855 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-850 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug break-all line-clamp-3" title={previewFile.name}>
                      {previewFile.name}
                    </h4>
                    <p className="text-[10px] text-slate-455 dark:text-slate-500 font-medium">
                      {previewFile.mimeType}
                    </p>
                  </div>

                  {/* Sub-details key fields */}
                  <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3 text-[11px] leading-relaxed">
                    <div className="flex justify-between items-center text-slate-500">
                      <span className="font-semibold text-slate-450">File Size:</span>
                      <span className="font-mono text-slate-850 dark:text-slate-200 font-bold">{formatBytes(previewFile.size)}</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-505">
                      <span className="font-semibold text-slate-450">Registered:</span>
                      <span className="text-slate-850 dark:text-slate-200 font-semibold">{new Date(previewFile.createdTime).toLocaleDateString()} {new Date(previewFile.createdTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-505">
                      <span className="font-semibold text-slate-450">ID Handle:</span>
                      <span className="font-mono text-[9px] text-slate-400 dark:text-slate-505 select-all truncate max-w-[120px]">{previewFile.id}</span>
                    </div>
                  </div>
                </div>

                {/* Interaction drawer */}
                <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                  {copiedLink && (
                    <div className="bg-emerald-950/40 border border-emerald-850 text-emerald-400 py-1.5 rounded-xl text-[10px] font-semibold text-center flex items-center justify-center gap-1.5 animate-fade-in">
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Link successfully copied!
                    </div>
                  )}
                  
                  <a
                    href={previewFile.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-650 hover:bg-indigo-700 text-white font-bold text-xs transition-colors shadow cursor-pointer text-center"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open in Google Drive
                  </a>

                  <div className="flex gap-2">
                    <button
                      onClick={() => handleCopyLink(previewFile.webViewLink)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer bg-white dark:bg-slate-900 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      Copy Link
                    </button>

                    <button
                      onClick={() => {
                        const id = previewFile.id;
                        const name = previewFile.name;
                        setPreviewIndex(null);
                        handleDelete(id, name);
                      }}
                      disabled={isDeletingId === previewFile.id}
                      className="inline-flex items-center justify-center p-2 rounded-xl border border-rose-200/60 dark:border-rose-950/30 text-rose-650 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all cursor-pointer"
                      title="Permanently remove file from Google Drive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CREATE FOLDER MODAL */}
      {showCreateModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowCreateModal(false)}
        >
          <div 
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full border border-slate-100 dark:border-slate-850/80 overflow-hidden shadow-2xl p-6 space-y-4 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center space-x-3 text-emerald-600 dark:text-emerald-400">
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/50 rounded-xl border border-emerald-100 dark:border-emerald-900/25">
                <FolderPlus className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-slate-905 dark:text-white">Create New Folder</h4>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Create a custom subdirectory folder under <span className="font-semibold text-slate-700 dark:text-slate-300">{currentPath[currentPath.length - 1]?.name || "ToolkitPro"}</span> to organize your automotive cards, compressed images, color palettes, and other synchronizations.
            </p>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-1 font-mono">
                Folder Name
              </label>
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. Marketing Q1, Client Pitch..."
                autoFocus
                className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-slate-850 dark:focus:border-slate-705 bg-slate-50 dark:bg-slate-950 text-slate-905 dark:text-white"
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreateFolderAction();
                }}
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-xl bg-transparent transition-colors cursor-pointer select-none"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateFolderAction}
                disabled={isCreatingFolder || !newFolderName.trim()}
                className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl px-4 py-2 text-xs font-bold shadow-md transition-all cursor-pointer select-none"
              >
                {isCreatingFolder ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <span>Create Folder</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOVE FILE / REORGANIZE MODAL */}
      {movingFile && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-955/70 backdrop-blur-sm animate-fade-in"
          onClick={() => setMovingFile(null)}
        >
          <div 
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full border border-slate-100 dark:border-slate-850/80 overflow-hidden shadow-2xl p-6 space-y-4 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center space-x-3 text-indigo-650 dark:text-indigo-400">
              <div className="p-2.5 bg-indigo-50 dark:bg-indigo-950/50 rounded-xl border border-indigo-100 dark:border-indigo-900/25">
                <Move className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Organize Synced Asset</h4>
            </div>

            <div className="space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-450 leading-relaxed">
                Moving <span className="font-bold text-slate-750 dark:text-slate-300 truncate max-w-[200px] align-bottom">"{movingFile.name}"</span>
              </p>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Choose a custom target directory from the list of established folders below inside your Toolkit Google Drive workspace:
              </p>
            </div>

            <div className="max-h-48 overflow-y-auto border border-slate-150 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-950/40 divide-y divide-slate-100 dark:divide-slate-850 p-1">
              {/* Option to move back to ToolkitPro Root */}
              <button
                type="button"
                onClick={() => handleMoveFileAction(appRootId || "")}
                disabled={isMovingFile || currentFolderId === appRootId}
                className="w-full text-left font-semibold text-xs py-2.5 px-3 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-350 first:rounded-t-xl flex items-center justify-between group disabled:opacity-50"
              >
                <span className="flex items-center gap-2">
                  <Folder className="w-4 h-4 text-slate-400 fill-slate-150" />
                  <span>ToolkitPro (Main Directory)</span>
                </span>
                {currentFolderId === appRootId && (
                  <span className="text-[9px] font-bold text-indigo-550 dark:text-indigo-400 uppercase tracking-widest pl-1">Current</span>
                )}
              </button>

              {/* Render existing custom directories */}
              {files
                .filter(f => f.mimeType === "application/vnd.google-apps.folder" && f.id !== appRootId && f.id !== movingFile.id)
                .map((folder) => {
                  const isCurrentParent = currentFolderId === folder.id;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => handleMoveFileAction(folder.id)}
                      disabled={isMovingFile || isCurrentParent}
                      className="w-full text-left font-semibold text-xs py-2.5 px-3 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 flex items-center justify-between group disabled:opacity-50"
                    >
                      <span className="flex items-center gap-2">
                        <Folder className="w-4 h-4 text-amber-500 fill-amber-100 dark:fill-amber-955/20" />
                        <span className="truncate">{folder.name}</span>
                      </span>
                      {isCurrentParent && (
                        <span className="text-[9px] font-bold text-indigo-550 dark:text-indigo-400 uppercase tracking-widest pl-1 font-mono">Current</span>
                      )}
                    </button>
                  );
                })}
              
              {/* If no other folders exist */}
              {files.filter(f => f.mimeType === "application/vnd.google-apps.folder" && f.id !== appRootId && f.id !== movingFile.id).length === 0 && (
                <div className="py-4 text-center text-[10px] text-slate-400 dark:text-slate-500 italic">
                  No other custom directories. Click "Create Folder" first to add some custom structures.
                </div>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setMovingFile(null)}
                className="px-4 py-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-xl bg-transparent transition-colors cursor-pointer select-none"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
