export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  createdTime: string;
  size?: string;
  thumbnailLink?: string;
  webViewLink?: string;
  parents?: string[];
}

export type BgStyleType = "gradient" | "color" | "image";

export interface QuoteConfig {
  text: string;
  author: string;
  fontFamily: "Space Grotesk" | "Playfair Display" | "Inter" | "JetBrains Mono";
  fontSize: number;
  fontColor: string;
  textAlign: "left" | "center" | "right";
  bgStyle: BgStyleType;
  bgValue: string; // gradient CSS or solid hex color, or uploaded image base64
  overlayOpacity: number; // 0 to 1
  overlayBlur: number; // 0 to 20 px
  padding: number; // card padding
}

export interface PaletteColor {
  hex: string;
  name: string;
  contrastColor: string;
}

export interface CompressionResult {
  fileName: string;
  mimeType: string;
  originalSize: number;
  compressedSize: number;
  savingPercentage: number;
  dataUrl: string;
}

export type ActiveTab = "quote" | "compress" | "qr" | "palette" | "drive" | "resources" | "legal";
