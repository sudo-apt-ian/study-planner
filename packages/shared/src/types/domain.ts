export type ReviewRating = 1 | 2 | 3 | 4; // 1 = Again, 2 = Hard, 3 = Good, 4 = Easy

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
  role: 'member' | 'admin';
  createdAt: string;
}

export interface Deck {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeckWithCounts extends Deck {
  newCount: number;
  learningCount: number;
  dueCount: number;
  totalCards: number;
}

export interface Card {
  id: string;
  deckId: string;
  front: string;
  back: string;
  tags: string[];
  interval: number;
  easeFactor: number;
  repetitions: number;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  cardId: string;
  rating: ReviewRating;
  previousInterval: number;
  newInterval: number;
  previousEaseFactor: number;
  newEaseFactor: number;
  reviewedAt: string;
}

export interface ReviewCard extends Card {
  deckName: string;
  deckColor: string;
}

export interface ReviewQueueResponse {
  cards: ReviewCard[];
  /** Total cards matching the filter, before the 200-card page limit. */
  dueCount: number;
}

export interface ReviewResult {
  card: Card;
  review: Review;
}

export interface StudySession {
  id: string;
  userId: string;
  deckId: string | null;
  startedAt: string;
  durationSeconds: number;
  mode: 'focus' | 'short_break' | 'long_break';
  createdAt: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
