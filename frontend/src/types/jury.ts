export type HackathonJudge = {
  id: number;
  userId: number;
  username: string;
};

export type AssignJudgePayload = {
  userId: number;
};

export type AssignJudgeResponse = {
  id: number;
  userId: number;
  hackathonId: number;
  role: "JURY";
};

export type ScoringCriterion = {
  id: number;
  hackathonId: number;
  title: string;
  description: string | null;
};

export type CreateScoringCriterionPayload = {
  title: string;
  description?: string | null;
};

export type UpdateScoringCriterionPayload = {
  title?: string;
  description?: string | null;
};

export type EligibleTeam = {
  teamId: number;
  teamName: string;
  submittedAt: string;
  scoredCount: number;
  totalCriteria: number;
  isComplete: boolean;
};

export type CriterionScore = {
  criterionId: number;
  title: string;
  score: number | null;
  comment: string | null;
};

export type TeamEvaluation = {
  hackathonId: number;
  teamId: number;
  judgeId: number;
  isComplete: boolean;
  scoredCount: number;
  totalCriteria: number;
  scores: CriterionScore[];
};

export type CriterionScorePayload = {
  criterionId: number;
  score: number;
  comment?: string | null;
};

export type UpsertTeamScoresPayload = {
  scores: CriterionScorePayload[];
};

export type RankingStatus = "EVALUATED" | "NOT_EVALUATED";

export type TeamRanking = {
  rank: number | null;
  teamId: number;
  teamName: string;
  averageScore: number | null;
  completedEvaluations: number;
  status: RankingStatus;
};

export type HackathonRankingsProps = {
  hackathonId: number;
  userId: number;
  isPublished: boolean;
};

export type JudgeManagementProps = {
  hackathonId: number;
  canManage: boolean;
};

export type JuryEvaluationProps = {
  hackathonId: number;
  userId: number;
};

export type JurySubmissionViewerProps = {
  teamId: number;
  userId: number;
};

export type ScoringCriteriaManagementProps = {
  hackathonId: number;
  canManage: boolean;
};

export type TeamEvaluationFormProps = {
  hackathonId: number;
  teamId: number;
  userId: number;
  onStatusChange: (status: EvaluationStatus) => void;
};

export type EvaluationStatus = {
  isDirty: boolean;
  isSaving: boolean;
};

export type ScoreDraft = {
  criterionId: number;
  score: string;
  comment: string;
};
