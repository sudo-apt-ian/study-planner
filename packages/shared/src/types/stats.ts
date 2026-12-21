export interface DailyActivity {
  date: string;
  reviews: number;
  goodEasy: number;
  focusMinutes: number;
}

export interface DueForecastDay {
  date: string;
  dueCount: number;
}

export interface HeatmapDay {
  date: string;
  reviews: number;
  focusMinutes: number;
}

export interface ContributionYearData {
  year: number;
  availableYears: number[];
  heatmap: HeatmapDay[];
}

export interface StatsOverview {
  generatedAt: string;
  totals: {
    cards: { total: number; due: number; new: number; learning: number };
    reviews: {
      total: number;
      goodEasy: number;
      again: number;
      hard: number;
      accuracy: number;
    };
    focus: { sessions: number; minutes: number };
  };
  streak: { current: number; longest: number };
  daily: DailyActivity[];
  heatmap: HeatmapDay[];
  forecast: DueForecastDay[];
}