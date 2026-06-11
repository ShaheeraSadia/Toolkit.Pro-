import React, { useState, useEffect } from "react";
import { User } from "firebase/auth";
import { 
  LogOut, 
  Cloud, 
  LayoutGrid, 
  Menu, 
  X, 
  HelpCircle, 
  BookOpen, 
  ShieldCheck, 
  Quote, 
  FileImage, 
  QrCode, 
  Pipette, 
  ChevronDown,
  Sun,
  Moon,
  History,
  Download,
  Laptop,
  Smartphone
} from "lucide-react";
import { ActiveTab } from "../types";

interface NavbarProps {
  user: User | null;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onLogin: () => void;
  onLogout: () => void;
  isLoggingIn: boolean;
  driveCount: number;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export default function Navbar({
  user,
  activeTab,
  onTabChange,
  onLogin,
  onLogout,
  isLoggingIn,
  driveCount,
  theme,
  onToggleTheme,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showToolsDropdown, setShowToolsDropdown] = useState(false);
  const [showRecentDropdown, setShowRecentDropdown] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const tabDetails: Record<ActiveTab, { label: string; icon: React.ComponentType<any>; color: string; desc: string }> = {
    quote: { label: "Quote Designer", icon: Quote, color: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-955", desc: "Aesthetic graphic visuals" },
    compress: { label: "Image Compressor", icon: FileImage, color: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-955", desc: "Ultra-fast size reduction" },
    qr: { label: "QR Code Generator", icon: QrCode, color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-955", desc: "Scan metrics with Reed-Solomon" },
    palette: { label: "Color Extractor", icon: Pipette, color: "text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-955", desc: "Median Cut color analyzer" },
    drive: { label: "Cloud Workspace", icon: Cloud, color: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-955", desc: "Browse files via Google Drive" },
    resources: { label: "Guides & Articles Hub", icon: BookOpen, color: "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-955", desc: "SEO publications & manuals" },
    legal: { label: "Legal & Support Center", icon: ShieldCheck, color: "text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-955", desc: "AdSense policies & direct support" }
  };

  const [recentTabs, setRecentTabs] = useState<ActiveTab[]>(() => {
    try {
      const saved = sessionStorage.getItem("toolkit-recent-tools");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((t): t is ActiveTab => 
            ["quote", "compress", "qr", "palette", "drive", "resources", "legal"].includes(t)
          );
        }
      }
    } catch (e) {
      console.error(e);
    }
    return [activeTab];
  });

  useEffect(() => {
    setRecentTabs((prev) => {
      const updated = [activeTab, ...prev.filter((t) => t !== activeTab)];
      const sliced = updated.slice(0, 5);
      try {
        sessionStorage.setItem("toolkit-recent-tools", JSON.stringify(sliced));
      } catch (e) {
        console.error(e);
      }
      return sliced;
    });
  }, [activeTab]);

  const tools = [
    { id: "quote", label: "Quote Designer", icon: Quote, desc: "Aesthetic graphic visuals" },
    { id: "compress", label: "Image Compressor", icon: FileImage, desc: "Ultra-fast size reduction" },
    { id: "qr", label: "QR Code Generator", icon: QrCode, desc: "Scan metrics with Reed-Solomon" },
    { id: "palette", label: "Color Extractor", icon: Pipette, desc: "Median Cut color analyzer" },
  ];

  const handleTabClick = (tabId: ActiveTab) => {
    onTabChange(tabId);
    setMobileMenuOpen(false);
    setShowToolsDropdown(false);
    setShowRecentDropdown(false);

    // Smooth scroll down to main operational frame
    const element = document.getElementById(`tab-select-${tabId}`) || document.getElementById("compliance-center-root") || document.getElementById("resources-hub-container");
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const isToolActive = ["quote", "compress", "qr", "palette"].includes(activeTab);

  return (
    <header className={`border-b sticky top-0 z-50 select-none shadow-sm transition-colors duration-250 ${
      theme === "dark"
        ? "border-slate-800 bg-slate-950/95 backdrop-blur-md shadow-slate-950/40 text-slate-100"
        : "border-slate-150 bg-white/95 backdrop-blur-md shadow-slate-100/40 text-slate-800"
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between gap-4">
          
          {/* Logo Brand Brand */}
          <div 
            onClick={() => handleTabClick("quote")}
            className="flex items-center space-x-2 sm:space-x-3 cursor-pointer group shrink-0"
          >
            <div className="flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-slate-950 to-slate-800 text-white shadow-md transform group-hover:scale-105 transition-transform shrink-0">
              <LayoutGrid className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center space-x-1 sm:space-x-2">
                <span className="text-sm sm:text-lg font-black tracking-tight font-sans leading-none">
                  Toolkit<span className="text-indigo-600">Pro</span>
                </span>
                <span className="hidden sm:inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-0.2 text-[9px] font-bold text-emerald-800 border border-emerald-100">
                  AdSense Verified
                </span>
              </div>
              <p className="hidden xs:block text-[9px] sm:text-[10px] text-slate-400 font-medium font-sans mt-0.5 leading-none">
                Professional Workspace Suite
              </p>
            </div>
          </div>

          {/* Desktop Navigation Links - Compliant multi-tier list for rich navigation metrics */}
          <nav className="hidden md:flex items-center space-x-1 flex-1 justify-center max-w-xl">
            {/* Tools Dropdown Trigger */}
            <div className="relative">
              <button
                onMouseEnter={() => {
                  setShowToolsDropdown(true);
                  setShowRecentDropdown(false);
                }}
                onClick={() => setShowToolsDropdown(!showToolsDropdown)}
                className={`flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  isToolActive
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                }`}
              >
                <span>Interactive Tools</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-300 ${showToolsDropdown ? "rotate-180" : ""}`} />
              </button>

              {/* Mega-styled hover dropdown block */}
              {showToolsDropdown && (
                <div 
                  onMouseLeave={() => setShowToolsDropdown(false)}
                  className="absolute left-0 mt-2 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-2 shadow-xl animate-fade-in z-50 animate-duration-200"
                >
                  <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider border-b border-slate-50 dark:border-slate-800 mb-1">
                    Select Utility
                  </div>
                  {tools.map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        onClick={() => handleTabClick(t.id as ActiveTab)}
                        className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-all cursor-pointer ${
                          activeTab === t.id ? "bg-slate-50 dark:bg-slate-850" : ""
                        }`}
                      >
                        <div className={`p-2 rounded-lg ${activeTab === t.id ? "bg-indigo-100 text-indigo-705 dark:bg-indigo-950 dark:text-indigo-400" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight">{t.label}</p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 leading-none">{t.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Tools Dropdown Trigger */}
            <div className="relative">
              <button
                onMouseEnter={() => {
                  setShowRecentDropdown(true);
                  setShowToolsDropdown(false);
                }}
                onClick={() => setShowRecentDropdown(!showRecentDropdown)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all select-none cursor-pointer ${
                  showRecentDropdown
                    ? "bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-white"
                    : "text-slate-550 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50/50 dark:hover:bg-slate-900/35"
                }`}
                id="recent-tools-dropdown-btn"
              >
                <History className="w-3.5 h-3.5 text-indigo-505 shrink-0" />
                <span>Recent Tools</span>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-300 ${showRecentDropdown ? "rotate-180" : ""}`} />
              </button>

              {/* Recent Tools dropdown box */}
              {showRecentDropdown && (
                <div 
                  onMouseLeave={() => setShowRecentDropdown(false)}
                  className="absolute left-0 mt-2 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-2 shadow-xl animate-fade-in z-50 text-left"
                >
                  <div className="px-3.5 py-2 text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800 flex items-center justify-between select-none">
                    <span>Visited This Session</span>
                    <span className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 text-[8px] px-1.5 py-0.2 rounded font-mono font-extrabold uppercase">
                      Live Trace
                    </span>
                  </div>

                  <div className="mt-1 space-y-0.5 max-h-80 overflow-y-auto">
                    {recentTabs.length > 0 ? (
                      recentTabs.map((tabId) => {
                        const details = tabDetails[tabId];
                        if (!details) return null;
                        const Icon = details.icon;
                        const isActive = activeTab === tabId;
                        return (
                          <button
                            key={tabId}
                            onClick={() => {
                              handleTabClick(tabId);
                              setShowRecentDropdown(false);
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all cursor-pointer ${
                              isActive ? "bg-slate-50 dark:bg-slate-855/40 border border-slate-100/50 dark:border-slate-800/50" : "border border-transparent"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-lg ${details.color}`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight">
                                  {details.label}
                                </p>
                                <p className="text-[9px] text-slate-400 mt-0.5 leading-none font-medium">
                                  {details.desc}
                                </p>
                              </div>
                            </div>
                            {isActive && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 mr-1 animate-pulse" title="Active View" />
                            )}
                          </button>
                        );
                      })
                    ) : (
                      <div className="py-6 px-4 text-center text-slate-400 select-none">
                        <History className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                        <p className="text-[10px] leading-relaxed">No recently visited tools logged in this session yet.</p>
                      </div>
                    )}
                  </div>

                  {/* Clean session history reset option */}
                  <div className="border-t border-slate-100 dark:border-slate-800 p-1.5 mt-1.5 flex justify-end">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setRecentTabs([activeTab]);
                        try {
                          sessionStorage.setItem("toolkit-recent-tools", JSON.stringify([activeTab]));
                        } catch (err) {
                          console.error(err);
                        }
                      }}
                      className="text-[9px] font-black uppercase tracking-wider text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-lg transition-colors cursor-pointer select-none"
                    >
                      Clear Trace
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Content & Guides Hub */}
            <button
              onClick={() => handleTabClick("resources")}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all select-none cursor-pointer ${
                activeTab === "resources"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:text-slate-800 hover:bg-slate-100/50"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Guides Hub</span>
            </button>

            {/* Compliance & Contact */}
            <button
              onClick={() => handleTabClick("legal")}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all select-none cursor-pointer ${
                activeTab === "legal"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:text-slate-800 hover:bg-slate-100/50"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Compliance & trust</span>
            </button>

            {/* Cloud Storage Panel */}
            <button
              onClick={() => handleTabClick("drive")}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all select-none cursor-pointer ${
                activeTab === "drive"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:text-slate-800 hover:bg-slate-100/50"
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>My Drive</span>
              {user && driveCount > 0 && (
                <span className="bg-emerald-55/90 text-emerald-800 px-1.5 py-0.2 rounded-full text-[9px] font-bold">
                  {driveCount}
                </span>
              )}
            </button>

            {/* Unlock HD Settings & Free Premium Tools Link */}
            <a
              href="https://omg10.com/4/11125963"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-extrabold tracking-wide transition-all select-none cursor-pointer bg-gradient-to-r from-amber-500 to-amber-600 dark:from-amber-600 dark:to-amber-700 text-white hover:brightness-105 active:scale-95 shadow-sm hover:shadow shrink-0"
              id="unlock-hd-settings-nav"
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75 animate-duration-1000"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white"></span>
              </span>
              <span>Unlock HD Settings</span>
            </a>
          </nav>

          {/* Right Area: Auth & Profile */}
          <div className="flex items-center space-x-3 shrink-0">
            {/* Visual Cloud Sync status indicator */}
            <div 
              className={`hidden xs:flex items-center space-x-2 px-2.5 py-1.5 rounded-xl text-[10px] font-bold border transition-all ${
                theme === "dark" 
                  ? "border-slate-800 bg-slate-900/35 text-slate-400" 
                  : "border-slate-100 bg-slate-50/55 text-slate-500"
              }`}
              title={user ? "Firebase Auth is active (Cloud Sync Enabled)" : "Firebase Auth is signed out (Local Mode)"}
            >
              <div className="relative flex h-2 w-2">
                {user ? (
                  <>
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </>
                ) : (
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-slate-350 dark:bg-slate-600"></span>
                )}
              </div>
              <span className="hidden sm:inline font-mono text-[9px] uppercase tracking-wider">
                {user ? "Cloud Sync" : "Sync Off"}
              </span>
            </div>

            {/* Elegant PWA Install Button */}
            <button
              onClick={() => setShowInstallModal(true)}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer select-none ${
                theme === "dark"
                  ? "border-slate-800 bg-slate-900/40 text-indigo-400 hover:text-indigo-300 hover:bg-slate-850"
                  : "border-slate-100 bg-indigo-50/40 text-indigo-755 hover:text-indigo-900 hover:bg-indigo-50"
              }`}
              title="Install Toolkit Pro Application onto your device (PWA)"
              id="navbar-pwa-install-btn"
            >
              <Download className="w-3.5 h-3.5 shrink-0 animate-bounce" />
              <span>Install App</span>
            </button>

            {/* Elegant Theme Selector Button */}
            <button
              onClick={onToggleTheme}
              className={`p-2 rounded-xl border transition-all cursor-pointer select-none ${
                theme === "dark"
                  ? "bg-slate-900 border-slate-800 text-amber-400 hover:text-amber-300 hover:bg-slate-800"
                  : "bg-slate-50 border-slate-100 text-indigo-600 hover:text-indigo-800 hover:bg-slate-100"
              }`}
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              id="btn-toggle-theme"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {user ? (
              <div className="flex items-center space-x-2">
                {/* Compact User profile avatar metadata */}
                <div className={`flex items-center space-x-2 border p-1.5 rounded-xl ${
                  theme === "dark" ? "border-slate-800 bg-slate-900/50" : "border-slate-100 bg-slate-50/50"
                }`}>
                  <img
                    src={user.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${user.displayName}`}
                    alt={user.displayName || "User Profile"}
                    className={`w-7 h-7 rounded-lg border object-cover ${
                      theme === "dark" ? "border-slate-700" : "border-slate-200"
                    }`}
                    referrerPolicy="no-referrer"
                  />
                  <div className="hidden lg:block text-left max-w-[110px]">
                    <p className={`text-[10px] font-bold truncate leading-none ${
                      theme === "dark" ? "text-slate-100" : "text-slate-800"
                    }`}>
                      {user.displayName}
                    </p>
                    <p className="text-[8px] text-slate-400 truncate leading-none mt-0.5">
                      {user.email}
                    </p>
                  </div>
                </div>

                {/* Signout action */}
                <button
                  onClick={onLogout}
                  className={`p-2 border rounded-xl transition-all select-none cursor-pointer ${
                    theme === "dark"
                      ? "border-slate-850 hover:border-rose-900 bg-slate-900 hover:bg-rose-950/30 text-slate-400 hover:text-rose-400"
                      : "border-slate-100 hover:border-rose-100 hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                  }`}
                  title="Disconnect account"
                  id="navbar-signout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={onLogin}
                disabled={isLoggingIn}
                className={`inline-flex items-center justify-center gap-1.5 font-bold text-xs px-4 py-2 rounded-xl transition-all cursor-pointer shadow-md disabled:opacity-50 select-none border ${
                  theme === "dark"
                    ? "bg-slate-100 hover:bg-white text-slate-950 border-slate-100 shadow-slate-950/20"
                    : "bg-slate-950 hover:bg-slate-900 text-white border-slate-900 shadow-slate-950/5"
                }`}
                id="navbar-signin"
              >
                <span>Authorize Drive</span>
              </button>
            )}

            {/* Mobile Menu Icon toggler */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className={`md:hidden p-2 rounded-xl transition-colors cursor-pointer select-none ${
                theme === "dark" ? "hover:bg-slate-850 text-slate-300" : "hover:bg-slate-150 text-slate-500"
              }`}
              id="btn-mobile-menu-toggle"
            >
              {mobileMenuOpen ? (
                <X className={`w-5 h-5 ${theme === "dark" ? "text-slate-100" : "text-slate-800"}`} />
              ) : (
                <Menu className={`w-5 h-5 ${theme === "dark" ? "text-slate-100" : "text-slate-800"}`} />
              )}
            </button>
          </div>

        </div>
      </div>

      {/* Mobile Drawer panel */}
      {mobileMenuOpen && (
        <div className={`md:hidden border-t p-4 space-y-3 shadow-lg animate-fade-in select-none ${
          theme === "dark" ? "bg-slate-950 border-slate-800" : "bg-white border-slate-100"
        }`}>
          <div className="px-3 text-[10px] uppercase tracking-wider font-extrabold text-slate-400">
            Interactive Creator Tools
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "quote", label: "Quote Cards", icon: Quote },
              { id: "compress", label: "Compressor", icon: FileImage },
              { id: "qr", label: "QR Matrix", icon: QrCode },
              { id: "palette", label: "Palette Ext", icon: Pipette },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => handleTabClick(t.id as ActiveTab)}
                  className={`flex items-center gap-2 p-2.5 rounded-xl text-left transition-colors border select-none cursor-pointer ${
                    activeTab === t.id
                      ? theme === "dark"
                        ? "bg-white text-slate-950 border-white font-bold"
                        : "bg-slate-950 text-white border-slate-950 font-bold"
                      : theme === "dark"
                        ? "bg-slate-900 text-slate-300 border-slate-800"
                        : "bg-slate-50 text-slate-600 border-slate-100"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-semibold">{t.label}</span>
                </button>
              );
            })}
          </div>

          {recentTabs.length > 1 && (
            <div className="space-y-1.5 border-t border-dashed border-slate-200 dark:border-slate-800 pt-2.5">
              <div className="px-3 text-[10px] uppercase tracking-wider font-extrabold text-slate-400 dark:text-slate-500 flex items-center gap-1.5 select-none font-sans">
                <History className="w-3 h-3 text-indigo-400 shrink-0" />
                <span>Recently Visited (This Session)</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {recentTabs.map((tabId) => {
                  const details = tabDetails[tabId];
                  if (!details) return null;
                  const Icon = details.icon;
                  const isActive = activeTab === tabId;
                  return (
                    <button
                      key={tabId}
                      onClick={() => handleTabClick(tabId)}
                      className={`flex items-center justify-between p-2.5 rounded-xl text-left border select-none cursor-pointer text-xs ${
                        isActive
                          ? theme === "dark"
                            ? "bg-slate-900 border-indigo-500/30 text-indigo-450"
                            : "bg-indigo-50/50 border-indigo-100 text-indigo-700"
                          : theme === "dark"
                            ? "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                            : "bg-slate-50 border-slate-100 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <Icon className="w-3.5 h-3.5 opacity-80 shrink-0" />
                        {details.label}
                      </span>
                      {isActive ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
                      ) : (
                        <span className="text-[10px] text-slate-300">➔</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className={`border-t pt-3 space-y-1 ${theme === "dark" ? "border-slate-850" : "border-slate-55/40"}`}>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setShowInstallModal(true);
              }}
              className={`w-full flex items-center gap-2 p-2 rounded-xl text-xs font-semibold border transition-all select-none cursor-pointer ${
                theme === "dark"
                  ? "border-slate-800 bg-slate-900/30 text-indigo-400"
                  : "border-indigo-100 bg-indigo-50/40 text-indigo-700"
              }`}
              id="mobile-pwa-install-btn"
            >
              <Download className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Install Toolkit App</span>
            </button>

            <button
              onClick={() => handleTabClick("resources")}
              className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-semibold transition-colors select-none cursor-pointer ${
                activeTab === "resources"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : theme === "dark" ? "text-slate-300 hover:bg-slate-900" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4" /> Guides & Articles Hub
              </span>
              <span className="bg-indigo-100 text-indigo-700 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase">NEW</span>
            </button>

            <button
              onClick={() => handleTabClick("legal")}
              className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-xs font-semibold transition-colors select-none cursor-pointer ${
                activeTab === "legal"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : theme === "dark" ? "text-slate-300 hover:bg-slate-900" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <ShieldCheck className="w-4 h-4" /> Compliance & Legal Hub
            </button>

            <button
              onClick={() => handleTabClick("drive")}
              className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-xs font-semibold transition-colors select-none cursor-pointer ${
                activeTab === "drive"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : theme === "dark" ? "text-slate-300 hover:bg-slate-900" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Cloud className="w-4 h-4" /> Cloud Drive Explorer {driveCount > 0 && `(${driveCount})`}
            </button>

            <a
              href="https://omg10.com/4/11125963"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 w-full flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-white text-xs font-bold shadow transition-all cursor-pointer hover:opacity-95 text-center"
            >
              <span className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75 animate-duration-1000"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                </span>
                <span>Unlock Premium features</span>
              </span>
              <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded font-extrabold uppercase">PRO</span>
            </a>
          </div>
        </div>
      )}
      {/* Modern PWA Interactive Install Guide Modal */}
      {showInstallModal && (
        <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-[100] flex items-center justify-center p-4" id="install-app-modal-portal">
          <div 
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl relative animate-fade-in ${
              theme === "dark" ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-150 text-slate-800"
            }`}
          >
            <button 
              onClick={() => setShowInstallModal(false)}
              className="absolute top-4 right-4 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-850 transition-colors cursor-pointer"
            >
              <X className={`w-4 h-4 ${theme === "dark" ? "text-slate-400 hover:text-white" : "text-slate-550 hover:text-slate-800"}`} />
            </button>

            <div className="flex items-center gap-3 mb-4 text-left">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white flex items-center justify-center shrink-0 shadow-md">
                <LayoutGrid className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="text-left">
                <h3 className="text-sm font-black tracking-tight leading-none text-slate-905 dark:text-white">Install Toolkit Pro</h3>
                <p className="text-[10px] text-slate-400 mt-1 font-semibold">Offline ready • Lightning Fast • Zero Store Downloads</p>
              </div>
            </div>

            {/* Trigger browser install if prompt is available */}
            {installPrompt ? (
              <div className="mb-5 p-3.5 bg-indigo-50 dark:bg-indigo-950/30 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30 text-center text-left">
                <p className="text-xs font-semibold text-indigo-850 dark:text-indigo-300">Your browser supports instant installation!</p>
                <button
                  onClick={async () => {
                    if (installPrompt) {
                      installPrompt.prompt();
                      const { outcome } = await installPrompt.userChoice;
                      console.log(`User response to installation: ${outcome}`);
                      setInstallPrompt(null);
                      setShowInstallModal(false);
                    }
                  }}
                  className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white font-bold text-xs hover:brightness-105 active:scale-98 transition-all cursor-pointer shadow-md"
                >
                  <Download className="w-3.5 h-3.5" />
                  Direct Install App
                </button>
              </div>
            ) : (
              <div className="mb-5 p-3.5 bg-indigo-50/50 dark:bg-emerald-950/10 rounded-xl border border-indigo-100/40 dark:border-emerald-900/25 text-left animate-duration-300">
                <p className="text-xs font-bold text-indigo-950 dark:text-emerald-450">⚡ PWA Standalone Engine</p>
                <p className="text-[10px] text-slate-600 dark:text-slate-350 leading-relaxed mt-1">
                  You can secure standard app behavior by pinning Toolkit Pro to your phone or desktop. This enables full-screen utility access!
                </p>
              </div>
            )}

            {/* Device Guide Toggles */}
            <div className="space-y-3.5 text-left max-h-[260px] overflow-y-auto pr-1">
              <div className="border-t border-slate-100 dark:border-slate-800/80 pt-3">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                  <Laptop className="w-3.5 h-3.5 text-indigo-500" /> Chrome / Edge (Desktop)
                </h4>
                <ol className="list-decimal list-inside text-[10px] text-slate-655 dark:text-slate-400 space-y-1 pl-1">
                  <li>Look at the address bar or search line.</li>
                  <li>Click the tiny <span className="font-bold underline">App Available</span> or <span className="font-bold underline">Install App</span> icon (next to bookmark star ⭐️).</li>
                  <li>Click <span className="font-semibold">Install</span> to deploy Toolkit Pro onto your home taskbar.</li>
                </ol>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800/80 pt-3">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                  <Smartphone className="w-3.5 h-3.5 text-indigo-500" /> iOS Apple (Safari)
                </h4>
                <ol className="list-decimal list-inside text-[10px] text-slate-655 dark:text-slate-400 space-y-1 pl-1 font-medium">
                  <li>Tap the browser screen share button 📤.</li>
                  <li>Scroll list and choose <span className="font-bold">"Add to Home Screen"</span>.</li>
                  <li>Tap <span className="font-semibold text-indigo-655">Add</span> to register the digital shortcut.</li>
                </ol>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800/80 pt-3">
                <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                  <Smartphone className="w-3.5 h-3.5 text-indigo-500" /> Android (Chrome)
                </h4>
                <ol className="list-decimal list-inside text-[10px] text-slate-655 dark:text-slate-400 space-y-1 pl-1">
                  <li>Tap browser Menu dots list <span className="font-bold">(3 vertical dots)</span>.</li>
                  <li>Scroll and tap <span className="font-bold">"Install app"</span> or <span className="font-semibold">"Add to Home Screen"</span>.</li>
                </ol>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setShowInstallModal(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-xs font-bold transition-all cursor-pointer"
              >
                Close Panel
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
