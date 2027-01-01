// Local observation journal v1. Each JSONL record is one event.
type Id = string
type Hash = string
type Time = string // UTC ISO 8601
type Count = number // non-negative, null when unavailable
type Truth = 'confirmed' | 'refuted' | 'unknown'
type Status = 'pass' | 'fail' | 'unknown'
type Source = 'natural' | 'replay' | 'test'

interface Envelope {
  v: 1
  source: Source
  eventId: Id
  at: Time | null
  ticketId: Id
  submissionId: Id
  projectId: Id
  scenarioHash: Hash | null
  toolHash: Hash
}

interface Hint {
  hintId: Id
  mechanismId: Id
  claim: 'retained' | 'path' | 'candidate' | 'other'
  text: string // redacted, exactly what the host offered
  location: string | null // project-relative, no values or absolute paths
}

interface Submission {
  type: 'submission'
  entry: 'host' | 'repair-trial' | 'bound-after' | 'archive'
  parentId: Id | null
  patchHash: Hash | null
  inputHash: Hash | null
  scriptHash: Hash | null
  contractHash: Hash | null
  artifactRef: Id | null // local opaque ID
  kind: 'fix' | 'trial' | 'observation'
}

interface Check {
  type: 'check'
  checkId: Id
  basis: 'pre-capture' | 'post-weak' | 'post-heap' | 'none'
  sessionHash: Hash | null
  measuredScriptHash: Hash | null
  target: 'declared' | 'candidate' | 'none' | 'unknown'
  state: 'done' | 'no-evidence' | 'failed' | 'skipped'
  status: 'found' | 'none' | 'unknown' | null
  trigger: boolean | null
  signals: string[]
  agentRisk: string[]
  gaps: string[]
  hints: Hint[]
  message: string | null // redacted response including abstention
  responseHash: Hash | null
  bytes: Count | null
  checkMs: Count | null // descriptive, counted once via work
}

interface Delivery {
  type: 'delivery'
  checkId: Id
  state: 'context-ack' | 'returned' | 'late' | 'not-sent' | 'unknown'
  visibleHintIds: Id[]
  visibleHash: Hash | null
}

interface Followup {
  type: 'followup'
  checkId: Id
  hintIds: Id[]
  nextSubmissionId: Id | null
  modified: boolean | null
  attribution: 'explicit' | 'preplanned' | 'temporal-only' | 'unrelated' | 'unknown'
  evidenceRef: Id | null
}

interface Verification {
  type: 'verification'
  verificationId: Id
  inputHash: Hash | null
  scriptHash: Hash | null
  contractHash: Hash | null
  baselineSessionHash: Hash | null
  sessionHash: Hash | null
  independent: boolean | null
  targetIdentity: Status
  exited: Status
  normalBehavior: Status
  peer: Status
  reopen: Status
  generations: Count | null
  retained: Count | null
  verdict: 'released' | 'retained' | 'regression' | 'normal' | 'technical' | 'unknown'
  gaps: string[]
}

interface Assessment {
  type: 'assessment'
  checkId: Id
  hintId: Id | null // null for missed warnings
  verificationId: Id | null
  scope: 'original' | 'submitted'
  truth: Truth
  relevance: 'actionable' | 'redundant' | 'missed' | 'unknown'
  error: 'legal-retention' | 'wrong-target' | 'wrong-path' | 'overclaim' | null
  evidenceRef: Id | null
  supersedes: Id | null
}

interface Work {
  type: 'work'
  workId: Id
  roundId: Id | null
  checkId: Id | null
  hintIds: Id[]
  stage: 'agent' | 'capture' | 'review' | 'trial' | 'edit' | 'build' | 'independent' | 'other'
  attribution: 'direct' | 'mixed' | 'planned' | 'unrelated' | 'unknown'
  evidenceRef: Id | null
  started: Time | null
  elapsedMs: Count | null
  blockingMs: Count | null
  reads: Count | null
  trials: Count | null
  edits: Count | null
  usage: {input: Count; cached: Count | null; output: Count; reasoning: Count | null} | null
  meter: 'action' | 'turn' | 'ticket' | 'unknown'
}

interface Close {
  type: 'close'
  finalSubmissionId: Id | null
  reason: 'delivered' | 'abandoned' | 'interrupted' | 'unknown'
  gaps: string[]
}

export type RepairEvent = Envelope & (Submission | Check | Delivery | Followup | Verification | Assessment | Work | Close)
