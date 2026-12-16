export interface QuizTeamMember {
  userId: string;
  userName: string;
}

export interface QuizTeamScore {
  userId: string;
  score: number;
  correctCount: number;
  answeredCount: number;
}

export interface QuizTeam {
  id: string;
  name: string;
  memberIds: string[];
  memberNames: string[];
  score: number;
  correctCount: number;
  answeredCount: number;
}

export function buildQuizTeams(
  members: QuizTeamMember[],
  scores: QuizTeamScore[],
  teamSize: number,
): QuizTeam[] {
  const safeTeamSize = Math.max(1, Math.floor(teamSize) || 1);
  const scoresByUser = new Map(scores.map((score) => [score.userId, score]));

  return Array.from({ length: Math.ceil(members.length / safeTeamSize) })
    .map((_, index) => {
      const teamMembers = members.slice(
        index * safeTeamSize,
        index * safeTeamSize + safeTeamSize,
      );
      const teamScores = teamMembers
        .map((member) => scoresByUser.get(member.userId))
        .filter((score): score is QuizTeamScore => score !== undefined);

      return {
        id: `team-${index + 1}`,
        name: `Team ${index + 1}`,
        memberIds: teamMembers.map((member) => member.userId),
        memberNames: teamMembers.map((member) => member.userName),
        score: teamScores.reduce((total, score) => total + score.score, 0),
        correctCount: teamScores.reduce(
          (total, score) => total + score.correctCount,
          0,
        ),
        answeredCount: teamScores.reduce(
          (total, score) => total + score.answeredCount,
          0,
        ),
      };
    })
    .filter((team) => team.memberIds.length > 0);
}