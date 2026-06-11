import React, { useState, useRef, useEffect } from "react";
import { motion } from "motion/react";
import { User } from "firebase/auth";
import { PaletteColor } from "../types";
import { uploadFileToDrive, getOrCreateFolder } from "../lib/drive";
import { Cloud, Download, Copy, Pipette, UploadCloud, Check, Sparkles, AlertCircle, Code, Sun, ArrowUpDown, Share2 } from "lucide-react";

interface ColorExtractorProps {
  user: User | null;
  accessToken: string | null;
  onRefreshDrive: () => void;
  onLogin: () => void;
}

// Helper functions for WCAG 2.0 contrast ratio calculations
const getRelativeLuminance = (hex: string): number => {
  const cleanHex = hex.startsWith("#") ? hex.slice(1) : hex;
  let rHex = cleanHex.substring(0, 2);
  let gHex = cleanHex.substring(2, 4);
  let bHex = cleanHex.substring(4, 6);
  if (cleanHex.length === 3) {
    rHex = cleanHex.substring(0, 1) + cleanHex.substring(0, 1);
    gHex = cleanHex.substring(1, 2) + cleanHex.substring(1, 2);
    bHex = cleanHex.substring(2, 3) + cleanHex.substring(2, 3);
  }
  const rgb = [
    parseInt(rHex || "0", 16) / 255,
    parseInt(gHex || "0", 16) / 255,
    parseInt(bHex || "0", 16) / 255,
  ];

  const a = rgb.map((v) => {
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });

  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
};

const getContrastRatio = (color1: string, color2: string): number => {
  if (!color1 || !color2) return 1;
  const lum1 = getRelativeLuminance(color1);
  const lum2 = getRelativeLuminance(color2);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
};

export default function ColorExtractor({
  user,
  accessToken,
  onRefreshDrive,
  onLogin,
}: ColorExtractorProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("toolkit_pro_palette_imageurl");
    }
    return null;
  });
  const [fileName, setFileName] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("toolkit_pro_palette_filename") || "";
    }
    return "";
  });
  const [palette, setPalette] = useState<PaletteColor[]>(() => {
    if (typeof window !== "undefined") {
      const persisted = localStorage.getItem("toolkit_pro_palette_colors");
      if (persisted) {
        try {
          return JSON.parse(persisted);
        } catch (e) {
          console.error("Failed to parse palette colors:", e);
        }
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      if (imageUrl) {
        localStorage.setItem("toolkit_pro_palette_imageurl", imageUrl);
      } else {
        localStorage.removeItem("toolkit_pro_palette_imageurl");
      }
      localStorage.setItem("toolkit_pro_palette_filename", fileName);
      localStorage.setItem("toolkit_pro_palette_colors", JSON.stringify(palette));
    }
  }, [imageUrl, fileName, palette]);

  const [hoverColor, setHoverColor] = useState<string | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);

  const [wcagTextColor, setWcagTextColor] = useState<string>("");
  const [wcagBgColor, setWcagBgColor] = useState<string>("");
  
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isSavingAll, setIsSavingAll] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<{ success?: boolean; msg?: string; iconType?: "cloud" | "share" } | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paletteTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (paletteTimeoutRef.current) {
        clearTimeout(paletteTimeoutRef.current);
      }
    };
  }, []);

  // Auto-hide alerts
  useEffect(() => {
    if (saveStatus) {
      const timer = setTimeout(() => setSaveStatus(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [saveStatus]);

  useEffect(() => {
    if (copiedHex) {
      const timer = setTimeout(() => setCopiedHex(null), 2000);
      return () => clearTimeout(timer);
    }
  }, [copiedHex]);

  useEffect(() => {
    if (copiedJson) {
      const timer = setTimeout(() => setCopiedJson(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [copiedJson]);

  useEffect(() => {
    if (palette.length >= 2) {
      const isTextInPalette = palette.some(c => c.hex === wcagTextColor);
      const isBgInPalette = palette.some(c => c.hex === wcagBgColor);
      
      if (!isTextInPalette || !isBgInPalette) {
        let bestText = palette[0].hex;
        let bestBg = palette[1].hex;
        let maxContrast = 0;
        
        for (let i = 0; i < palette.length; i++) {
          for (let j = 0; j < palette.length; j++) {
            if (i === j) continue;
            const contrast = getContrastRatio(palette[i].hex, palette[j].hex);
            if (contrast > maxContrast) {
              maxContrast = contrast;
              bestBg = palette[i].hex;
              bestText = palette[j].hex;
            }
          }
        }
        setWcagBgColor(bestBg);
        setWcagTextColor(bestText);
      }
    } else if (palette.length === 1) {
      setWcagBgColor(palette[0].hex);
      setWcagTextColor("#ffffff");
    }
  }, [palette]);

  // Extract palette when image loads
  const extractPalette = (imgSrc: string) => {
    if (paletteTimeoutRef.current) {
      clearTimeout(paletteTimeoutRef.current);
    }

    setIsProcessing(true);
    
    paletteTimeoutRef.current = setTimeout(() => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setIsProcessing(false);
          return;
        }

        // Resize very small to downsample and grab key clusters
        canvas.width = 12;
        canvas.height = 12;
        ctx.drawImage(img, 0, 0, 12, 12);

        const imgData = ctx.getImageData(0, 0, 12, 12).data;
        const rgbList: { r: number; g: number; b: number }[] = [];

        for (let i = 0; i < imgData.length; i += 4) {
          const r = imgData[i];
          const g = imgData[i + 1];
          const b = imgData[i + 2];
          const a = imgData[i + 3];
          // Only sample if pixel is mostly opaque
          if (a > 200) {
            rgbList.push({ r, g, b });
          }
        }

        // Convert RGBs to Hex
        const hexList = rgbList.map((rgb) => {
          const toHex = (c: number) => {
            const hex = c.toString(16);
            return hex.length === 1 ? "0" + hex : hex;
          };
          return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
        });

        // Filter out hex values that are extremely close to white/black or duplicate
        const uniqueHex: string[] = [];
        const threshold = 18; // Euclidean RGB spacing threshold

        const parseHex = (hex: string) => {
          const r = parseInt(hex.substring(1, 3), 16);
          const g = parseInt(hex.substring(3, 5), 16);
          const b = parseInt(hex.substring(5, 7), 16);
          return { r, g, b };
        };

        for (let i = 0; i < hexList.length; i++) {
          const currentHex = hexList[i];
          const currentRgb = parseHex(currentHex);

          // Skip absolute whites or pure blacks
          const luminance = 0.2126 * currentRgb.r + 0.7152 * currentRgb.g + 0.0722 * currentRgb.b;
          if (luminance > 248 || luminance < 8) continue;

          let isDistinct = true;
          for (let j = 0; j < uniqueHex.length; j++) {
            const uRgb = parseHex(uniqueHex[j]);
            // Calculate Euclidean distance in RGB color space
            const dist = Math.sqrt(
              Math.pow(currentRgb.r - uRgb.r, 2) +
                Math.pow(currentRgb.g - uRgb.g, 2) +
                Math.pow(currentRgb.b - uRgb.b, 2)
            );
            if (dist < threshold) {
              isDistinct = false;
              break;
            }
          }

          if (isDistinct) {
            uniqueHex.push(currentHex);
            if (uniqueHex.length >= 6) break; // Limit to sweet-spot 5-6 designer colors
          }
        }

        // Standard Fallback colors if none found
        if (uniqueHex.length === 0) {
          uniqueHex.push("#0f172a", "#3b82f6", "#10b981", "#f59e0b", "#ef4444");
        }

        // Build model structures
        const paletteColors = uniqueHex.map((hex, index) => {
          const rgb = parseHex(hex);
          const yiq = (rgb.r * 299 + rgb.g * 587 + rgb.b * 114) / 1000;
          const contrastColor = yiq >= 128 ? "#090d16" : "#ffffff";
          return {
            hex,
            name: `Dominant Hue ${index + 1}`,
            contrastColor,
          };
        });

        setPalette(paletteColors);
        setIsProcessing(false);
      };
      img.src = imgSrc;
    }, 750);
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("Invalid format! Pick standard JPEG, WebP, or PNG graphics.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      if (e.target?.result) {
        const resultSrc = e.target.result as string;
        setImageUrl(resultSrc);
        setFileName(file.name);
        extractPalette(resultSrc);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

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
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  // Eyedropper custom color picker: Click on standard image canvas to grab colors
  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!imageUrl || !imageRef.current) return;

    const img = imageRef.current;
    
    // Draw raw image to helper canvas dynamically to capture coordinates pixel perfectly
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight);

    // Get click coordinates relative to image render dimensions
    const rect = img.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * img.naturalWidth;
    const y = ((e.clientY - rect.top) / rect.height) * img.naturalHeight;

    const pixel = ctx.getImageData(x, y, 1, 1).data;
    const hex = `#${((1 << 24) + (pixel[0] << 16) + (pixel[1] << 8) + pixel[2]).toString(16).slice(1)}`;

    // Add picked color to the palette (replacing last color or expanding)
    const yiq = (pixel[0] * 299 + pixel[1] * 587 + pixel[2] * 114) / 1000;
    const contrastColor = yiq >= 128 ? "#000000" : "#ffffff";
    const pickedElement: PaletteColor = {
      hex,
      name: `Picked Hue`,
      contrastColor,
    };

    // Replace if we already have a picked hue, otherwise append
    setPalette((prev) => {
      const filtered = prev.filter((p) => p.name !== "Picked Hue");
      return [...filtered, pickedElement].slice(-6); // Limit to 6
    });
  };

  const copyToClipboard = (hexValue: string) => {
    navigator.clipboard.writeText(hexValue);
    setCopiedHex(hexValue);
  };

  const getThemeJson = () => {
    const cssVariables: Record<string, string> = {};
    const semanticNames = [
      "primary",
      "secondary",
      "accent",
      "muted",
      "highlight",
      "neutral",
    ];
    palette.forEach((color, idx) => {
      const name = idx < semanticNames.length ? semanticNames[idx] : `color-${idx + 1}`;
      cssVariables[`--color-${name}`] = color.hex;
    });
    return JSON.stringify(cssVariables, null, 2);
  };

  const copyJsonToClipboard = () => {
    const jsonStr = getThemeJson();
    navigator.clipboard.writeText(jsonStr);
    setCopiedJson(true);
  };

  // Draw palette graphical card: Color block columns + spec labels
  const getPaletteCanvas = (): Promise<string> => {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement("canvas");
      canvas.width = 900;
      canvas.height = 450;
      const ctx = canvas.getContext("2d");
      if (!ctx || palette.length === 0) {
        reject("Canvas unavailable or palette is empty");
        return;
      }

      // Background Fill
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 900, 450);

      // Card Header
      ctx.fillStyle = "#0f172a";
      ctx.font = 'bold 20px "Space Grotesk", sans-serif';
      ctx.fillText("TOOLKIT PRO  //  COLOR PALETTE SPEC", 40, 45);

      ctx.fillStyle = "#64748b";
      ctx.font = '500 12px "Inter", sans-serif';
      ctx.fillText(`EXTRACTED FROM: ${fileName.toUpperCase() || "UPLOADED FILE"}`, 40, 70);

      // Draw Color Blocks side-by-side
      const blockWidth = 820 / palette.length;
      const blockHeight = 220;
      const startX = 40;
      const startY = 100;

      palette.forEach((color, i) => {
        const xNow = startX + i * blockWidth;
        // Shadow/Border around block
        ctx.fillStyle = color.hex;
        ctx.fillRect(xNow, startY, blockWidth - 10, blockHeight);

        // HEX text inside column bottom (vertical representation)
        ctx.fillStyle = color.contrastColor;
        ctx.font = 'bold 13px "JetBrains Mono", monospace';
        ctx.save();
        ctx.translate(xNow + blockWidth / 2 - 5, startY + blockHeight - 20);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "left";
        ctx.fillText(color.hex.toUpperCase(), 0, 0);
        ctx.restore();

        // Footer Color details text
        ctx.fillStyle = "#1e293b";
        ctx.font = 'bold 12px "JetBrains Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText(color.hex.toUpperCase(), xNow + (blockWidth - 10) / 2, startY + blockHeight + 30);

        // Render complementary RGB codes
        const rVal = parseInt(color.hex.substring(1, 3), 16);
        const gVal = parseInt(color.hex.substring(3, 5), 16);
        const bVal = parseInt(color.hex.substring(5, 7), 16);
        ctx.fillStyle = "#475569";
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillText(`RGB(${rVal}, ${gVal}, ${bVal})`, xNow + (blockWidth - 10) / 2, startY + blockHeight + 46);
        
        ctx.fillStyle = "#64748b";
        ctx.font = 'semibold 9px "Inter", sans-serif';
        ctx.fillText(`HUE ${i + 1}`, xNow + (blockWidth - 10) / 2, startY + blockHeight + 62);
      });

      // App credit line
      ctx.fillStyle = "#cbd5e1";
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.textAlign = "right";
      ctx.fillText("toolkitpro.drive.local", 860, 415);

      resolve(canvas.toDataURL("image/png"));
    });
  };

  const handleDownload = async () => {
    try {
      const dataUrl = await getPaletteCanvas();
      const link = document.createElement("a");
      link.download = `toolkit_pro_palette_${fileName.replace(/\.[^/.]+$/, "") || "design"}.png`;
      link.href = dataUrl;
      link.click();

      // Support Monetag Direct Link Integration
      try {
        window.open("https://omg10.com/4/11125963", "_blank", "noopener,noreferrer");
      } catch (e) {
        console.warn("Direct link popup blocked by browser policies", e);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to render palette image.");
    }
  };

  const handleSaveToDrive = async () => {
    if (!user || !accessToken) {
      onLogin();
      return;
    }

    const confirmSave = window.confirm(
      "Save this color palette specification sheet as a PNG to Google Drive?"
    );
    if (!confirmSave) return;

    setIsSaving(true);
    setSaveStatus(null);
    try {
      const dataUrl = await getPaletteCanvas();
      const cleanName = fileName.replace(/\.[^/.]+$/, "") || "palette";
      const filename = `Color_Palette_${cleanName}.png`;

      await uploadFileToDrive(accessToken, filename, "image/png", dataUrl);
      setSaveStatus({
        success: true,
        msg: `Successfully uploaded "${filename}" to Google Drive!`,
      });
      onRefreshDrive();
    } catch (err: any) {
      console.error(err);
      setSaveStatus({
        success: false,
        msg: err.message || "Failed to save palette schema sheet to Google Drive.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSortByLuminance = () => {
    if (palette.length === 0) return;
    const sorted = [...palette].sort((a, b) => {
      const lumA = getRelativeLuminance(a.hex);
      const lumB = getRelativeLuminance(b.hex);
      return lumA - lumB; // Darkest to lightest
    });
    setPalette(sorted);
  };

  const handleSaveAllToDrive = async () => {
    if (!user || !accessToken) {
      onLogin();
      return;
    }

    const confirmSave = window.confirm(
      "Save the full palette package (Theme JSON variables + spec sheet PNG) to Google Drive under 'ToolkitPro/Palettes' folder?"
    );
    if (!confirmSave) return;

    setIsSavingAll(true);
    setSaveStatus(null);
    try {
      // 1. Resolve folder hierarchy 'ToolkitPro/Palettes'
      const appFolderName = "ToolkitPro";
      const appFolderId = await getOrCreateFolder(accessToken, appFolderName);
      
      const palettesFolderName = "Palettes";
      const palettesFolderId = await getOrCreateFolder(accessToken, palettesFolderName, appFolderId);

      const cleanName = fileName.replace(/\.[^/.]+$/, "") || "palette";
      const dateStr = new Date().toISOString().slice(0, 10);
      const uniqueSuffix = `${cleanName}_${dateStr}`;

      // 2. Generate PNG Data URL
      const pngDataUrl = await getPaletteCanvas();
      const pngFilename = `Color_Palette_${uniqueSuffix}.png`;

      // 3. Generate JSON Data URL
      const themeJsonContent = {
        name: `Color_Palette_${cleanName}`,
        createdAt: new Date().toISOString(),
        colors: palette,
        cssVariables: JSON.parse(getThemeJson())
      };
      
      const jsonStr = JSON.stringify(themeJsonContent, null, 2);
      // Robust base64 encoding that handles potential special characters
      const base64Json = btoa(unescape(encodeURIComponent(jsonStr)));
      const jsonDataUrl = `data:application/json;base64,${base64Json}`;
      const jsonFilename = `Color_Palette_${uniqueSuffix}.json`;

      // 4. Sequentially upload both assets into the target folder
      await uploadFileToDrive(accessToken, jsonFilename, "application/json", jsonDataUrl, palettesFolderId);
      await uploadFileToDrive(accessToken, pngFilename, "image/png", pngDataUrl, palettesFolderId);

      setSaveStatus({
        success: true,
        msg: `Successfully saved theme JSON and Spec PNG in Google Drive under "ToolkitPro/Palettes"!`,
      });
      onRefreshDrive();
    } catch (err: any) {
      console.error(err);
      setSaveStatus({
        success: false,
        msg: err.message || "Failed to save complete palette package to Google Drive.",
      });
    } finally {
      setIsSavingAll(false);
    }
  };

  const handleSharePalette = async () => {
    if (palette.length === 0) return;

    const paletteName = fileName ? fileName.replace(/\.[^/.]+$/, "") : "Custom Palette";
    const colorsText = palette.map((color, idx) => `🎨 Color ${idx + 1}: ${color.hex.toUpperCase()}`).join("\n");
    const jsonVarsText = getThemeJson();
    
    const textMessage = `🎨 ToolkitPro Palette: "${paletteName}"\n\nExtracted Colors:\n${colorsText}\n\nCSS Theme Variables:\n${jsonVarsText}\n\nCreated with ToolkitPro. Check out your design colors!`;

    // Attempt sharing via Web Share API
    if (navigator.share) {
      try {
        await navigator.share({
          title: `ToolkitPro - ${paletteName}`,
          text: textMessage,
          url: window.location.href,
        });
        setSaveStatus({
          success: true,
          msg: "Palette shared successfully!",
          iconType: "share",
        });
      } catch (err: any) {
        if (err.name !== "AbortError") {
          console.error("Native Web Share failed:", err);
          // Fallback to Clipboard Copy
          try {
            await navigator.clipboard.writeText(textMessage);
            setSaveStatus({
              success: true,
              msg: "Native share was restricted or canceled. Palette copied to clipboard instead!",
              iconType: "share",
            });
          } catch (clipErr) {
            console.error("Clipboard fallback failed:", clipErr);
            setSaveStatus({
              success: false,
              msg: "Share failed and clipboard access is restricted.",
              iconType: "share",
            });
          }
        }
      }
    } else {
      // Direct Clipboard Fallback
      try {
        await navigator.clipboard.writeText(textMessage);
        setSaveStatus({
          success: true,
          msg: "Web Share API not supported on this browser. Formatted palette copied to clipboard!",
          iconType: "share",
        });
      } catch (clipErr) {
        console.error("Clipboard copy failed:", clipErr);
        setSaveStatus({
          success: false,
          msg: "Web Share not supported and clipboard access is restricted.",
          iconType: "share",
        });
      }
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 font-sans">
      {/* Upload sidebar: 5 Cols */}
      <div className="lg:col-span-5 bg-slate-50 rounded-2xl p-6 border border-slate-100 flex flex-col space-y-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 mb-1 col-span-1 border-0">
            <Pipette className="w-4 h-4 text-emerald-500" /> Palette Core
          </h3>
          <p className="text-xs text-slate-500">
            Drop creator images to downsample coordinates or tap directly on the loaded canvas to sample custom design hues.
          </p>
        </div>

        {/* Upload Container */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`h-44 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-all ${
            isDragging
              ? "border-emerald-500 bg-emerald-50/50 scale-[1.01]"
              : imageUrl
              ? "border-slate-300 bg-white hover:border-slate-400"
              : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            className="hidden"
          />

          <UploadCloud className={`w-10 h-10 mb-3 ${isDragging ? "text-emerald-500" : "text-slate-400"}`} />
          {imageUrl ? (
            <div>
              <p className="text-xs font-semibold text-slate-800 break-all px-2">{fileName}</p>
              <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-100 px-2 py-0.5 rounded-full mt-1.5 inline-block">
                Color Palette Extracted
              </span>
            </div>
          ) : (
            <div>
              <p className="text-xs font-semibold text-slate-700">Drag & Drop palette image</p>
              <p className="text-[10px] text-slate-400 mt-1">Samples dominant designer colors automatically</p>
            </div>
          )}
        </div>

        {/* Pipette hover tooltip helper */}
        {imageUrl && (
          <div className="p-3.5 bg-indigo-50 border border-indigo-100/50 rounded-xl flex items-start space-x-2.5 text-xs text-indigo-800">
            <AlertCircle className="w-4 h-4 mt-0.5 text-indigo-500 shrink-0" />
            <p className="leading-relaxed">
              <strong>Eye Dropper Active:</strong> Tap directly on any visual spot in the right-side preview image to inject a precise custom tone into your spectrum.
            </p>
          </div>
        )}

        {/* WCAG Accessibility Contrast Evaluator Section */}
        {palette.length > 0 && (
          <div className="bg-white rounded-2xl p-5 border border-slate-200/60 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-xs font-bold text-slate-850 uppercase tracking-widest flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-500" /> Contrast Evaluator
              </h4>
              <button 
                onClick={() => {
                  const temp = wcagTextColor;
                  setWcagTextColor(wcagBgColor);
                  setWcagBgColor(temp);
                }}
                className="text-[10px] font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                title="Swap Text and Background colors"
              >
                <Code className="w-3 h-3 rotate-90" /> Swap Colors
              </button>
            </div>

            {/* Quick selectors row */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Palette Selector Link</span>
              <div className="flex items-center gap-3">
                <div className="flex flex-wrap gap-2 flex-1">
                  {palette.map((color, idx) => {
                    const isBg = color.hex === wcagBgColor;
                    const isText = color.hex === wcagTextColor;
                    return (
                      <div key={idx} className="group/swatch relative flex flex-col items-center">
                        <button
                          onClick={() => {
                            if (isBg) {
                              setWcagTextColor(color.hex);
                            } else {
                              setWcagBgColor(color.hex);
                            }
                          }}
                          className={`w-7 h-7 rounded-full border shadow-xs relative focus:outline-none hover:scale-110 transition-transform cursor-pointer ${
                            isBg ? "border-slate-800 scale-105" : isText ? "border-slate-800 scale-105" : "border-black/10"
                          }`}
                          style={{ backgroundColor: color.hex }}
                          title={`Click BG, or hover for choices.`}
                        >
                          {isBg && (
                            <span className="absolute inset-0 flex items-center justify-center text-[8px] font-black text-white mix-blend-difference drop-shadow-xs">
                              BG
                            </span>
                          )}
                          {isText && (
                            <span className="absolute inset-0 flex items-center justify-center text-[8px] font-black text-white mix-blend-difference drop-shadow-xs">
                              TX
                            </span>
                          )}
                        </button>
                        
                        {/* Hover Quick Set Controls tooltips */}
                        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-700 rounded-md p-1 shadow-md hidden group-hover/swatch:flex gap-1 z-10 text-[9px] text-white">
                          <button 
                            onClick={() => setWcagBgColor(color.hex)} 
                            className="px-1.5 py-0.5 hover:bg-slate-700 rounded transition-colors font-medium cursor-pointer"
                          >
                            Set BG
                          </button>
                          <div className="w-[1px] bg-slate-700" />
                          <button 
                            onClick={() => setWcagTextColor(color.hex)} 
                            className="px-1.5 py-0.5 hover:bg-slate-700 rounded transition-colors font-medium cursor-pointer"
                          >
                            Set TX
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Selector Dropdowns */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Background</label>
                <div className="relative">
                  <select 
                    value={wcagBgColor}
                    onChange={(e) => setWcagBgColor(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 cursor-pointer appearance-none"
                  >
                    {palette.map((color, idx) => (
                      <option key={idx} value={color.hex}>{color.hex.toUpperCase()} (S{idx + 1})</option>
                    ))}
                  </select>
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded border border-black/10 shadow-xs" style={{ backgroundColor: wcagBgColor }} />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Text Color</label>
                <div className="relative">
                  <select 
                    value={wcagTextColor}
                    onChange={(e) => setWcagTextColor(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 cursor-pointer appearance-none"
                  >
                    {palette.map((color, idx) => (
                      <option key={idx} value={color.hex}>{color.hex.toUpperCase()} (S{idx + 1})</option>
                    ))}
                  </select>
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded border border-black/10 shadow-xs" style={{ backgroundColor: wcagTextColor }} />
                </div>
              </div>
            </div>

            {/* Calculation results / score badges */}
            {wcagBgColor && wcagTextColor && (() => {
              const ratio = getContrastRatio(wcagBgColor, wcagTextColor);
              
              const passAANormal = ratio >= 4.5;
              const passAAANormal = ratio >= 7.0;
              const passAALarge = ratio >= 3.0;
              const passAAALarge = ratio >= 4.5;

              return (
                <div className="space-y-3">
                  {/* Sample Preview Block */}
                  <div 
                    className="rounded-xl p-4 border border-slate-200/40 shadow-inner flex flex-col justify-center min-h-[90px] relative transition-colors duration-200 overflow-hidden" 
                    style={{ backgroundColor: wcagBgColor, color: wcagTextColor }}
                  >
                    <div className="text-right absolute top-2 right-3 font-mono text-[8px] tracking-tight opacity-75">
                      LIVE PREVIEW CARD
                    </div>
                    
                    <p className="font-sans font-bold text-xs uppercase tracking-wider mb-1">Headline Text</p>
                    <p className="font-sans text-xs leading-relaxed font-normal">
                      Accessible contrast ensures everyone can read and enjoy your layout colors properly.
                    </p>
                  </div>

                  {/* Ratio & Compliance Badges Grid */}
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 space-y-3">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[10px] font-bold text-slate-450 uppercase tracking-wider">Contrast Ratio</span>
                      <div className="flex items-baseline gap-1 text-slate-800">
                        <span className="font-mono text-xl font-black">{ratio.toFixed(2)}</span>
                        <span className="text-xs font-bold text-slate-400 font-mono">: 1</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      {/* Normal Text Rows */}
                      <div className="flex flex-col gap-1 p-2 bg-white rounded-lg border border-slate-200/50">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Normal Text</span>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-600">WCAG AA (4.5)</span>
                          <span>
                            {passAANormal ? (
                              <span className="text-emerald-600 font-bold flex items-center gap-0.5">Pass <Check className="w-3 h-3" /></span>
                            ) : (
                              <span className="text-rose-600 font-bold">Fail</span>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-600">WCAG AAA (7.0)</span>
                          <span>
                            {passAAANormal ? (
                              <span className="text-emerald-600 font-bold flex items-center gap-0.5">Pass <Check className="w-3 h-3" /></span>
                            ) : (
                              <span className="text-rose-600 font-bold">Fail</span>
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Large Text Rows */}
                      <div className="flex flex-col gap-1 p-2 bg-white rounded-lg border border-slate-200/50">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Large Text (&gt;18pt)</span>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-600">WCAG AA (3.0)</span>
                          <span>
                            {passAALarge ? (
                              <span className="text-emerald-600 font-bold flex items-center gap-0.5">Pass <Check className="w-3 h-3" /></span>
                            ) : (
                              <span className="text-rose-600 font-bold">Fail</span>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-600">WCAG AAA (4.5)</span>
                          <span>
                            {passAAALarge ? (
                              <span className="text-emerald-600 font-bold flex items-center gap-0.5">Pass <Check className="w-3 h-3" /></span>
                            ) : (
                              <span className="text-rose-600 font-bold">Fail</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Advice text based on ratio */}
                    <div className="text-[10px] text-slate-500 italic leading-normal border-t border-slate-200/40 pt-2 flex items-start gap-1">
                      <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        {ratio >= 7.0 
                          ? "Flawless AAA rating. Perfect for any text or graphic elements!" 
                          : ratio >= 4.5 
                          ? "AA compliant. Safe for normal block copy paragraphs." 
                          : ratio >= 3.0 
                          ? "AA Large compliant. Highly suitable for large icons and headings." 
                          : "Insufficient contrast. Text might be hard to read."}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Interactive Display Area: 7 Cols */}
      <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
        {saveStatus && (
          <div
            className={`p-4 rounded-xl border text-sm flex items-center ${
              saveStatus.success
                ? "bg-emerald-50 border-emerald-100 text-emerald-800"
                : "bg-rose-50 border-rose-100 text-rose-800"
            }`}
          >
            {saveStatus.iconType === "share" ? (
              <Share2 className={`w-5 h-5 mr-2.5 ${saveStatus.success ? "text-emerald-500" : "text-rose-500"}`} />
            ) : (
              <Cloud className={`w-5 h-5 mr-2.5 ${saveStatus.success ? "text-emerald-500" : "text-rose-500"}`} />
            )}
            {saveStatus.msg}
          </div>
        )}

        {/* Main Canvas preview backdrop */}
        <div className="flex-1 flex flex-col bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200/50 dark:border-slate-800 p-3.5 sm:p-6 min-h-[280px] sm:min-h-[380px]">
          {isProcessing ? (
            <div className="flex-1 flex flex-col justify-between space-y-6 animate-pulse">
              {/* Shimmer Image Box */}
              <div className="flex-1 flex items-center justify-center min-h-[160px] max-h-[220px] rounded-xl border border-slate-200 bg-slate-200/60 relative overflow-hidden">
                <Pipette className="w-8 h-8 text-slate-300 animate-spin" />
              </div>

              {/* Shimmer Swatches Header and grid */}
              <div>
                <div className="h-9 bg-slate-200/60 rounded-xl w-2/3 mb-4 border border-slate-200/50" />
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3.5">
                  {[1, 2, 3, 4, 5, 6].map((idx) => (
                    <div
                      key={idx}
                      className="h-20 rounded-xl bg-slate-200/60 border border-slate-200/50"
                    />
                  ))}
                </div>
              </div>

              {/* Shimmer CSS Block */}
              <div className="space-y-2.5">
                <div className="h-4 bg-slate-200/60 rounded w-1/4" />
                <div className="h-32 bg-slate-200/40 border border-slate-200/30 rounded-xl animate-pulse" />
              </div>
            </div>
          ) : imageUrl ? (
            <div className="flex-1 flex flex-col justify-between space-y-6">
              {/* Loaded Image Display for eye dropping */}
              <div className="flex-1 flex flex-col items-center justify-center min-h-[160px] max-h-[220px] overflow-hidden rounded-xl border bg-black/5 relative relative-group">
                <img
                  ref={imageRef}
                  src={imageUrl}
                  alt="Source"
                  onClick={handleImageClick}
                  className="max-h-[220px] max-w-full object-contain cursor-crosshair hover:opacity-95 transition-opacity"
                  title="Click to drophue custom color"
                />
              </div>

              {/* Extracted Swatches row */}
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 bg-white/60 p-2.5 rounded-xl border border-slate-200/50">
                  <span className="text-[10px] font-bold text-slate-600 uppercase tracking-widest flex items-center gap-1.5">
                    <Pipette className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> Color Spec Swatches (Tap to copy hex)
                  </span>
                  <button
                    onClick={handleSortByLuminance}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100/70 border border-emerald-200/55 rounded-lg shadow-2xs transition-all cursor-pointer select-none"
                    title="Sort color swatches by relative luminance (darkest to lightest)"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Sort by Luminance</span>
                  </button>
                </div>
                
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3.5">
                  {palette.map((color, idx) => (
                    <motion.button
                      key={idx}
                      whileHover={{ scale: 1.06, y: -4 }}
                      whileTap={{ scale: 0.96 }}
                      transition={{ type: "spring", stiffness: 400, damping: 20 }}
                      onClick={() => copyToClipboard(color.hex)}
                      style={{ backgroundColor: color.hex }}
                      className="h-20 rounded-xl relative overflow-hidden flex flex-col justify-end p-2.5 text-left border cursor-pointer border-black/5 group shadow-sm"
                      title={`Copy ${color.hex}`}
                    >
                      {/* Copy confirmation check */}
                      {copiedHex === color.hex ? (
                        <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                          <Check className="w-5 h-5 text-white" />
                        </div>
                      ) : (
                        <span className="absolute top-2 right-2 p-1 bg-white/10 opacity-0 group-hover:opacity-100 rounded text-white transition-opacity">
                          <Copy className="w-3 h-3" />
                        </span>
                      )}

                      <span
                        style={{ color: color.contrastColor }}
                        className="text-[10px] uppercase font-bold tracking-tighter block leading-none"
                      >
                        {color.hex}
                      </span>
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* Theme JSON Variables Export Section */}
              <div className="border-t border-slate-200/60 pt-4 mt-1">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                    <Code className="w-3.5 h-3.5 text-slate-450" />
                    Theme CSS Variables Block
                  </span>
                  <button
                    onClick={copyJsonToClipboard}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-slate-705 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-sm transition-all cursor-pointer"
                  >
                    {copiedJson ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="text-emerald-700 font-medium font-sans">Copied JSON!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                        <span className="font-sans">Copy JSON</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="bg-slate-950 rounded-xl p-3.5 border border-slate-800 text-left font-mono text-[11px] leading-relaxed text-emerald-400 overflow-x-auto relative shadow-inner max-h-48 dark:bg-slate-950">
                  <pre className="select-all whitespace-pre-wrap">{getThemeJson()}</pre>
                </div>
              </div>

            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6">
              <Pipette className="w-12 h-12 text-slate-300 mb-2.5 animate-bounce" />
              <h4 className="text-sm font-semibold text-slate-700">Extractor empty</h4>
              <p className="text-xs text-slate-400 max-w-xs mt-1">
                Drag a colorful graphic image over to draft modular CSS hexadecimal codes and downsampled color grids instantly.
              </p>
            </div>
          )}
        </div>

        {/* Sync trigger row */}
        {palette.length > 0 && (
          <div className="flex flex-col md:flex-row gap-3 pt-3 text-xs">
            <button
              onClick={handleDownload}
              className="md:w-1/4 inline-flex items-center justify-center px-4 py-3 border border-slate-200 hover:bg-slate-50 rounded-xl bg-white text-slate-800 font-semibold shadow-sm transition-all cursor-pointer"
              id="btn-download-palette"
            >
              <Download className="w-4 h-4 mr-1.5 text-slate-400" />
              Download Spec Sheet
            </button>

            <button
              onClick={handleSharePalette}
              className="md:w-1/4 inline-flex items-center justify-center px-4 py-3 border border-slate-200 hover:bg-slate-50 rounded-xl bg-white text-slate-800 font-semibold shadow-sm transition-all cursor-pointer"
              id="btn-share-palette"
            >
              <Share2 className="w-4 h-4 mr-1.5 text-emerald-500 hover:scale-105 transition-transform" />
              Share Palette
            </button>

            {user ? (
              <div className="flex-1 flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleSaveToDrive}
                  disabled={isSaving || isSavingAll}
                  className="flex-1 inline-flex items-center justify-center px-4 py-3 rounded-xl bg-slate-800 text-white hover:bg-slate-700 font-semibold transition-all cursor-pointer disabled:opacity-50"
                  id="btn-save-palette-drive"
                >
                  <Cloud className="w-3.5 h-3.5 mr-1.5 text-slate-300" />
                  {isSaving ? "Saving PNG..." : "Save PNG to Drive"}
                </button>

                <button
                  onClick={handleSaveAllToDrive}
                  disabled={isSaving || isSavingAll}
                  className="flex-1 inline-flex items-center justify-center px-4 py-3 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 font-bold shadow-md transition-all cursor-pointer disabled:opacity-50"
                  id="btn-save-all-palette-drive"
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1.5 text-emerald-100 animate-pulse" />
                  {isSavingAll ? "Saving Pack..." : "Save All (JSON + PNG)"}
                </button>
              </div>
            ) : (
              <button
                onClick={onLogin}
                className="flex-1 inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-200 text-slate-800 hover:bg-slate-300 font-semibold transition-all shadow-sm"
                title="Authenticate Drive upload via your Google Workspace account"
                id="btn-prompt-login-palette"
              >
                <Cloud className="w-4 h-4 mr-2 text-slate-600" />
                Sign in to Save Pack to Drive
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
