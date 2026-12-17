export interface QuizQuestionInput {
  id: string;
  index: number;
  prompt: string;
  options: string[];
  correctOption: number;
}

export interface QuizAnswerInput {
  questionId: string;
  userId: string;
  userName: string;
  selectedOption: number;
  isCorrect: boolean;
  points: number;
  responseTimeMs: number;
}

export interface QuizQuestionResult {
  id: string;
  index: number;
  prompt: string;
  options: string[];
  correctOption: number;
  answers: number;
  correct: number;
  incorrect: number;
  percentCorrect: number;
  averageResponseMs: number;
  optionCounts: number[];
  incorrectCounts: number[];
  mostMissedOptionIndex: number | null;
  mostMissedOption: string | null;
}

export interface QuizPlayerResult {
  userId: string;
  userName: string;
  answers: number;
  correct: number;
  points: number;
  averageResponseMs: number;
}

export interface QuizTeamInput {
  id: string;
  name: string;
  memberIds: string[];
}

export interface QuizTeamResult {
  id: string;
  name: string;
  memberIds: string[];
  memberNames: string[];
  score: number;
  correctCount: number;
  answeredCount: number;
}

export interface QuizResultsSummary {
  questionCount: number;
  participantCount: number;
  totalPoints: number;
}

export interface QuizResults {
  title: string;
  isHost: boolean;
  summary: QuizResultsSummary;
  questions: QuizQuestionResult[];
  players: QuizPlayerResult[];
  teams: QuizTeamResult[];
}

export function buildQuizResults(input: {
  title: string;
  isHost: boolean;
  questions: QuizQuestionInput[];
  answers: QuizAnswerInput[];
  teams?: QuizTeamInput[];
}): QuizResults {
  const questionsById = new Map(input.questions.map((question) => [question.id, question]));
  const answersByQuestion = new Map<string, QuizAnswerInput[]>();
  const players = new Map<
    string,
    {
      userId: string;
      userName: string;
      answers: number;
      correct: number;
      points: number;
      responseTotalMs: number;
    }
  >();

  for (const answer of input.answers) {
    if (!questionsById.has(answer.questionId)) continue;

    const questionAnswers = answersByQuestion.get(answer.questionId) ?? [];
    questionAnswers.push(answer);
    answersByQuestion.set(answer.questionId, questionAnswers);

    const player = players.get(answer.userId) ?? {
      userId: answer.userId,
      userName: answer.userName,
      answers: 0,
      correct: 0,
      points: 0,
      responseTotalMs: 0,
    };
    player.answers += 1;
    if (answer.isCorrect) player.correct += 1;
    player.points += answer.points;
    player.responseTotalMs += answer.responseTimeMs;
    players.set(answer.userId, player);
  }

  const questions = input.questions.map((question) => {
    const questionAnswers = answersByQuestion.get(question.id) ?? [];
    const optionCounts = question.options.map(
      (_, optionIndex) =>
        questionAnswers.filter((answer) => answer.selectedOption === optionIndex)
          .length,
    );
    const incorrectCounts = question.options.map(
      (_, optionIndex) =>
        questionAnswers.filter(
          (answer) =>
            answer.selectedOption === optionIndex && !answer.isCorrect,
        ).length,
    );

    const hasIncorrect = questionAnswers.some((answer) => !answer.isCorrect);
    const mostMissedOptionIndex = hasIncorrect
      ? incorrectCounts.indexOf(Math.max(...incorrectCounts))
      : null;

    return {
      id: question.id,
      index: question.index,
      prompt: question.prompt,
      options: question.options,
      correctOption: question.correctOption,
      answers: questionAnswers.length,
      correct: questionAnswers.filter((answer) => answer.isCorrect).length,
      incorrect: questionAnswers.filter((answer) => !answer.isCorrect).length,
      percentCorrect:
        questionAnswers.length === 0
          ? 0
          : Math.round(
              (questionAnswers.filter((answer) => answer.isCorrect).length /
                questionAnswers.length) *
                100,
            ),
      averageResponseMs:
        questionAnswers.length === 0
          ? 0
          : Math.round(
              questionAnswers.reduce(
                (total, answer) => total + answer.responseTimeMs,
                0,
              ) / questionAnswers.length,
            ),
      optionCounts,
      incorrectCounts,
      mostMissedOptionIndex,
      mostMissedOption:
        mostMissedOptionIndex === null
          ? null
          : question.options[mostMissedOptionIndex] ?? null,
    };
  });

  const playerResults = [...players.values()]
    .map((player) => ({
      userId: player.userId,
      userName: player.userName,
      answers: player.answers,
      correct: player.correct,
      points: player.points,
      averageResponseMs:
        player.answers === 0
          ? 0
          : Math.round(player.responseTotalMs / player.answers),
    }))
    .sort(
      (a, b) =>
        b.points - a.points || b.correct - a.correct || a.userName.localeCompare(b.userName),
    );

  const teamResults = (input.teams ?? []).map((team) => {
    const members = team.memberIds
      .map((userId) => playerResults.find((player) => player.userId === userId))
      .filter((player): player is QuizPlayerResult => player !== undefined);
    return {
      id: team.id,
      name: team.name,
      memberIds: team.memberIds,
      memberNames: members.map((member) => member.userName),
      score: members.reduce((total, member) => total + member.points, 0),
      correctCount: members.reduce((total, member) => total + member.correct, 0),
      answeredCount: members.reduce((total, member) => total + member.answers, 0),
    };
  });

  return {
    title: input.title,
    isHost: input.isHost,
    summary: {
      questionCount: input.questions.length,
      participantCount: playerResults.length,
      totalPoints: playerResults.reduce(
        (total, player) => total + player.points,
        0,
      ),
    },
    questions,
    players: playerResults,
    teams: teamResults,
  };
}