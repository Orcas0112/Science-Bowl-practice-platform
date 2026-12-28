import type { Reward } from "./rewards";

export type Team = "A" | "B";
export type Kind = "tossup" | "bonus";

export interface Question {
  id: string; subject: string; printedCategory: string; level: string; topic: string; subtopic: string;
  set: number; round: number; number: number; kind: Kind; format: "mc" | "short";
  speech: string; ocrConfidence: number; caution: boolean; skipScoring: boolean;
  answer: string; validatedAnswer: string | null; explanation: string; note: string | null;
  status: string; source: string; pairId: string | null;
  /** Scientific skills it needs, for cross-subject practice: the main one first. Most questions have none. */
  skills?: number[];
}

export interface MatchConfig {
  mode: "quick" | "solo" | "computer" | "regional" | "national" | "tossups" | "bonuses" | "custom" | "review" | "daily";
  subjects?: { name: string; percent: number }[];
  topics?: string[]; subtopics?: string[]; sets?: number[]; rounds?: number[]; formats?: ("mc" | "short")[];
  status?: "any" | "unseen" | "heard" | "missed" | "unanswered";
  /** Review mode: exactly these questions, each on its own. */
  questionIds?: string[];
  /** Custom mode: questions like this one, from its subtopic first and then its topic. New ones, or only ones heard before. */
  similarTo?: {
    questionId: string; heard?: boolean;
    /** Only new questions on the very same concept, from the sets of this session. */
    concept?: boolean;
  };
  /** Started from a suggestion, not from the player's own choice of questions: those with a caution mark are left out. */
  suggested?: boolean;
  /** Custom, toss-up and bonus practice: only questions whose main scientific skill is one of these, from every subject. */
  skills?: number[];
  questionCount?: number;
  presentation: "voice" | "text" | "both";
  answerMethod: "typed" | "spoken" | "judge";
  difficulty?: "rookie" | "varsity" | "champion";
  seats?: { code: string; type: "human" | "computer"; name: string }[];
  teamAName?: string; teamBName?: string; answerSeconds?: number; audioEnabled?: boolean; voice?: string;
}

export interface Seat { code: string; team: Team; type: "human" | "computer"; name: string }

export interface GameEvent {
  n: number; at: string; kind: Kind; qid: string; subject: string; topic: string; subtopic: string;
  format: "mc" | "short"; answer: string; letter: string | null;
  seat: string | null; team: Team | null; correct: boolean; interrupted: boolean; blurt: boolean;
  msAfterRead: number | null; fraction: number | null; remainingMs: number | null;
  half: number; expired: boolean; clockMs: number | null;
  before: Record<Team, number>; after: Record<Team, number>;
  penaltyTo: Team | null; points: number; tossIndex: number;
  otherTeamBuzzed: boolean; tiebreaker: boolean;
  /** What was answered; "" when time ran out first. Null or missing: not recorded (host ruling, blurt, or an older match). */
  given?: string | null;
  /** Seat of the player who ruled this wrong for the other team, and so knows the official answer. They may not buzz on this question any more. */
  sawAnswer?: string;
}

export interface Unlock { id: string; title: string; description: string; tier: string; icon: string; art?: string | null; card?: { element: number; special: boolean } | null; reward?: Reward | null; plate?: string | null }

export interface MatchState {
  id: string; version: number; playerId: string; createdAt: string; config: MatchConfig;
  phase: "ready" | "tossup" | "recognized" | "judging" | "bonus" | "result" | "halftime" | "finished";
  seats: Seat[]; scores: Record<Team, number>; teamNames: Record<Team, string>;
  queue: [string | null, string | null][]; index: number; current: Kind;
  locked: Team[]; recognized: string | null; bonusTeam: Team | null;
  readingStarted: boolean; readingDone: boolean; readingDoneAt?: number | null; restartReading: boolean;
  buzz: { interrupted: boolean; fraction: number | null; msAfterRead: number | null } | null;
  buzzedTeams: Team[];
  /** When the reading of each question first began, also if nobody finished it. Missing in older matches. */
  heard?: Record<string, string>;
  half: number; halfMs: number | null; clockStartedAt: number | null;
  tiebreakStart: number | null;
  bots: Record<string, { willBuzz: boolean; atFraction: number | null; afterReadMs: number | null; knows: boolean }>;
  pending: { answer: string; remainingMs: number | null } | null;
  lastResult: null | {
    questionId: string; kind: Kind; correct: boolean; seat: string | null; points: number; pointsTeam: Team | null;
    message: string; answerGiven: string | null; correctAnswer: string | null; explanation: string | null; note: string | null;
  };
  announcement: string; events: GameEvent[]; log: { at: string; text: string }[];
  newAchievements: Unlock[]; unlockedThisMatch: string[];
  corrections: number; violations: number; winner: Team | "tie" | null; finishedAt: string | null;
  moments: { title: string; detail: string; date: string }[];
}
