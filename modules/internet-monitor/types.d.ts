/**
 * TypeScript declarations for Internet Monitor Module
 */

declare global {
  interface Window {
    Module: any;
    Log: any;
    Chart: any;
  }
}

export interface InternetMonitorConfig {
  serverId?: string;
  type?: string;
  updateInterval?: number;
  verbose?: boolean;
  displayStrength?: boolean;
  displaySpeed?: boolean;
  strengthIconSize?: number;
  maxGaugeScale?: number;
  retryAttempts?: number;
  retryDelay?: number;
  chartAnimation?: boolean;
  showUnits?: boolean;
  colorScheme?: {
    excellent: string;
    good: string;
    fair: string;
    poor: string;
    background: string;
  };
  wifiSymbol?: {
    size: number;
    fullColor: string;
    almostColor: string;
    halfColor: string;
    noneColor: string;
  };
}

export interface ModuleState {
  isRunning: boolean;
  isUpdating: boolean;
  retryCount: number;
  lastUpdate: Date | null;
  error: Error | null;
}

export interface SpeedTestData {
  server: {
    host: string;
    location: string;
    country: string;
  };
  download: {
    bandwidth: number;
  };
  upload: {
    bandwidth: number;
  };
  ping: {
    latency: number;
  };
}

export interface ProgressEvent {
  type: "download" | "upload" | "ping" | "testStart" | "testEnd";
  download?: {
    bandwidth: number;
  };
  upload?: {
    bandwidth: number;
  };
  ping?: {
    latency: number;
  };
}

export interface ErrorData {
  message: string;
  retryCount: number;
  maxRetries: number;
}

export interface StatusData {
  isUpdating: boolean;
}

export interface ChartInstance {
  data: {
    datasets: Array<{
      data: number[];
      backgroundColor: string[];
      borderWidth: number;
      cutout?: string;
    }>;
  };
  update: (mode?: string) => void;
}

export interface DOMElements {
  statusDisplay?: HTMLElement;
  lastUpdate?: HTMLElement;
  pingStrength?: HTMLElement;
  strengthText?: HTMLElement;
  downloadSpeedDisplay?: HTMLElement;
  uploadSpeedDisplay?: HTMLElement;
  serverInfo?: HTMLElement;
  errorDisplay?: HTMLElement;
}

export interface ChartInstances {
  download: ChartInstance | null;
  upload: ChartInstance | null;
}

export {};
