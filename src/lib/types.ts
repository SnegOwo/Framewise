export interface Project {
  id: number;
  name: string;
  client: string | null;
  color: string;
  archived: boolean;
  createdAt: number;
}

export interface ProjectTotal {
  projectId: number | null;
  name: string;
  seconds: number;
}

export interface AppTotal {
  app: string;
  seconds: number;
  adobe: boolean;
}

export interface AppDetails {
  name: string;
  path: string | null;
}

export interface DetectedApp {
  app: string;
  path: string;
}

export interface DayTotal {
  day: string;
  seconds: number;
}

export interface Goal {
  id: number;
  scope: "global" | "project";
  projectId: number | null;
  projectName: string | null;
  period: "daily" | "weekly";
  targetSeconds: number;
  createdAt: number;
}

export interface GoalProgress {
  goal: Goal;
  periodKey: string;
  startDay: string;
  endDay: string;
  seconds: number;
  targetSeconds: number;
  percent: number;
  reached: boolean;
}

export type MediaFit = "cover" | "contain";
export type MediaKind = "image" | "video";
export type MediaMotion = "full" | "balanced" | "static";
export type BackdropSlot = "main" | "mini";

/** Backdrop attached to one window. */
export interface MediaConfig {
  /** Absolute path of the copy inside Framewise's media folder. */
  path: string | null;
  kind: MediaKind | null;
  fit: MediaFit;
  /** Darkening overlay, percent. */
  dim: number;
  /** Blur radius in CSS pixels. */
  blur: number;
  /** Frosted-glass strength in CSS pixels; 0 disables the glass layer. */
  glass: number;
  /** Dither pattern strength, percent; 0 disables the pattern. */
  dither: number;
  /** Size of the stored copy in bytes. */
  bytes: number;
}

/** Everything the custom theme panel owns. */
export interface Appearance {
  customColors: boolean;
  /** `#rrggbb`, or empty for "use the theme colour". */
  accentColor: string;
  /** `#rrggbb`, or empty for "use the theme background". */
  bgColor: string;
  mediaMain: MediaConfig;
  mediaMini: MediaConfig;
  mediaMotion: MediaMotion;
  /** Frame cap for animated images. 0 means unlimited. */
  mediaMaxFps: number;
  /** Drop shadow under the app's panels, 0-100. 0 disables it. */
  elementShadow: number;
}

export interface Settings {
  theme: "dark" | "light" | "system";
  autoPauseIdle: boolean;
  idleMinutes: number;
  paused: boolean;
  activeProjectId: number | null;
  countMediaEncoderBackground: boolean;
  launchAtLogin: boolean;
  notifyGoals: boolean;
  celebrateSound: boolean;
  goalsFocusOnly: boolean;
  onboardingComplete: boolean;
  autoUpdateCheck: boolean;
  appearance: Appearance;
  ignoreApps: string[];
  adobeApps: string[];
  dataPath: string;
  version: string;
  portable: boolean;
}

export interface Status {
  paused: boolean;
  locked: boolean;
  idle: boolean;
  idleSeconds: number;
  activeProjectId: number | null;
  activeProjectName: string | null;
  currentApp: string | null;
  currentProjectId: number | null;
  trackingSince: number | null;
  todaySeconds: number;
  weekSeconds: number;
  projectTodaySeconds: number;
  projectWeekSeconds: number;
  todayByProject: ProjectTotal[];
  weekByProject: ProjectTotal[];
  todayFocusedByProject: ProjectTotal[];
  weekFocusedByProject: ProjectTotal[];
  todayByApp: AppTotal[];
  renderActive: boolean;
  activeProjectHasTools: boolean;
  currentAppFocused: boolean | null;
}

export interface Session {
  id: number;
  app: string;
  projectId: number | null;
  projectName: string | null;
  startedAt: number;
  endedAt: number;
  day: string;
  adobe: boolean;
  source: string;
}

export interface Report {
  startDay: string;
  endDay: string;
  totalSeconds: number;
  projectId: number | null;
  perApp: AppTotal[];
  perProject: ProjectTotal[];
  perDay: DayTotal[];
  bestDay: DayTotal | null;
  firstActivity: number | null;
  lastActivity: number | null;
  sessionCount: number;
  goals: GoalProgress[];
}

export interface HeatmapCell {
  day: string;
  seconds: number;
}

export interface Bootstrap {
  settings: Settings;
  projects: Project[];
  goals: Goal[];
  status: Status;
  today: string;
  weekStart: string;
  weekEnd: string;
  streakDays: number;
}

export interface SessionFilter {
  startDay?: string | null;
  endDay?: string | null;
  projectId?: number | null;
  unassigned?: boolean | null;
  limit?: number | null;
}

export interface ProjectAppTotal {
  app: string;
  seconds: number;
  focused: boolean | null;
}

export interface ProjectDetail {
  project: Project;
  totalSeconds: number;
  todaySeconds: number;
  weekSeconds: number;
  focusedSeconds: number;
  unfocusedSeconds: number;
  tools: string[];
  perApp: ProjectAppTotal[];
  perDay: DayTotal[];
  firstActivity: number | null;
  lastActivity: number | null;
  sessionCount: number;
}

export interface AppSettingsUpdate {
  theme?: "dark" | "light" | "system";
  autoPauseIdle?: boolean;
  idleMinutes?: number;
  countMediaEncoderBackground?: boolean;
  launchAtLogin?: boolean;
  notifyGoals?: boolean;
  celebrateSound?: boolean;
  goalsFocusOnly?: boolean;
  onboardingComplete?: boolean;
  autoUpdateCheck?: boolean;
}

export type ToastTone = "neutral" | "success" | "error";

export interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}
