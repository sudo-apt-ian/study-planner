export type GroupRole = 'owner' | 'member';

import type { QuizTeam } from '../quiz/teams.js';

export interface Group {
  id: string;
  name: string;
  inviteCode: string;
  createdBy: string;
  createdAt: string;
}

export interface GroupMember {
  userId: string;
  userName: string;
  role: GroupRole;
  joinedAt: string;
  lastSeenAt: string | null;
}

export interface GroupDetail {
  group: Group;
  you: string;
  members: GroupMember[];
  weeklyLeaderboard: WeeklyLeaderboardEntry[];
  allTimeLeaderboard: WeeklyLeaderboardEntry[];
}

export interface GroupSummary {
  id: string;
  name: string;
  memberCount: number;
  myRole: GroupRole;
  createdAt: string;
}

export type QuizStatus = 'lobby' | 'active' | 'finished';
export type QuizQuestionSource = 'card' | 'custom';

export interface QuizSettings {
  timerSeconds: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  hideLeaderboard: boolean;
  teamsEnabled: boolean;
  teamSize: number;
  revealDelaySeconds: number | null;
}

export interface QuizTemplateQuestion {
  sourceType: QuizQuestionSource;
  cardId: string | null;
  prompt: string;
  options: string[];
  correctOption: number;
}

export interface QuizTemplate {
  id: string;
  name: string;
  createdAt: string;
  questionCount: number;
  questions: QuizTemplateQuestion[];
  settings: QuizSettings;
}

export interface GroupQuestionBankItem {
  id: string;
  prompt: string;
  options: string[];
  correctOption: number;
  createdBy: string;
  createdAt: string;
}

export interface GroupQuiz {
  id: string;
  title: string;
  status: QuizStatus;
  deckId: string | null;
  questionCount: number;
  currentQuestion: number;
  createdBy: string;
  hostName: string;
  answeredCount: number;
  participantCount: number;
  topScore: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface PublicQuizQuestion {
  id: string;
  index: number;
  prompt: string;
  options: string[];
}

export interface QuizLeaderboardEntry {
  userId: string;
  userName: string;
  score: number;
  correctCount: number;
  answeredCount: number;
}

export interface QuizAnswer {
  questionId: string;
  userId: string;
  userName: string;
  selectedOption: number;
  isCorrect: boolean;
  points: number;
  responseTimeMs: number;
}

export interface QuizReviewAnswer {
  userId: string;
  userName: string;
  selectedOption: number | null;
  isCorrect: boolean;
  points: number;
  responseTimeMs: number;
}

export interface QuizReviewQuestion {
  id: string;
  index: number;
  prompt: string;
  options: string[];
  correctOption: number;
  correctAnswer: string;
  yourAnswer: QuizReviewAnswer | null;
  answers: QuizReviewAnswer[];
  missedCardId: string | null;
  addedToQuizMisses: boolean;
  sourceType: QuizQuestionSource;
}

export interface QuizReview {
  questions: QuizReviewQuestion[];
  missedCount: number;
  missedCardIds: string[];
  allMissesAdded: boolean;
}

export interface AddMissedResult {
  added: number;
  alreadyHave: number;
  skippedUnavailable: number;
  deckId: string | null;
}

export interface QuizSession {
  id: string;
  title: string;
  status: QuizStatus;
  deckId: string | null;
  questionCount: number;
  currentQuestion: number;
  startedAt: string | null;
  finishedAt: string | null;
  createdBy: string;
  isHost: boolean;
  settings: QuizSettings;
}

export interface QuizMember {
  userId: string;
  userName: string;
  ready: boolean;
  lastSeenAt: string | null;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationList {
  notifications: Notification[];
  unreadCount: number;
}

export interface WeeklyLeaderboardEntry {
  userId: string;
  userName: string;
  points: number;
  quizzesCompleted: number;
  streak: number;
}

export interface QuizState {
  quiz: QuizSession;
  you: string;
  question: PublicQuizQuestion | null;
  correctAnswer: string | null;
  review: QuizReview | null;
  members: QuizMember[];
  allAnswered: boolean;
  revealAt: string | null;
  myAnswer: {
    questionId: string;
    selectedOption: number;
    isCorrect: boolean;
    points: number;
  } | null;
  currentAnswers: QuizAnswer[];
  leaderboard: QuizLeaderboardEntry[];
  leaderboardVisible: boolean;
  teams: QuizTeam[];
  timerEndsAt: string | null;
}