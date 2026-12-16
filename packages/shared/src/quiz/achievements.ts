export interface QuizAchievement {
  id: string;
  label: string;
  description: string;
}

export interface QuizAchievementInput {
  correctCount: number;
  totalQuestions: number;
  answeredCount: number;
  rank?: number;
  participantCount?: number;
}

export function getQuizAchievements({
  correctCount,
  totalQuestions,
  answeredCount,
  rank,
  participantCount,
}: QuizAchievementInput): QuizAchievement[] {
  const achievements: QuizAchievement[] = [];
  const allAnswered = totalQuestions > 0 && answeredCount === totalQuestions;
  const perfect =
    allAnswered && correctCount === totalQuestions;

  if (perfect) {
    achievements.push({
      id: 'perfect-round',
      label: 'Perfect round',
      description: 'Answered every question correctly.',
    });
  }

  if (rank === 1 && (participantCount ?? 0) > 1) {
    achievements.push({
      id: 'winner',
      label: 'Winner',
      description: 'Finished first in the group.',
    });
  }

  if (
    !perfect &&
    allAnswered &&
    totalQuestions > 0 &&
    correctCount / totalQuestions >= 0.75
  ) {
    achievements.push({
      id: 'cleanup',
      label: 'Cleanup',
      description: 'Answered every question and got at least 75% correct.',
    });
  }

  return achievements;
}