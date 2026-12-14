import type { RngState } from "./rng";

export type Era = "1990s" | "2000s" | "today";

export type FameTier = "Unknown" | "Working" | "Known" | "A-list" | "Icon";
export type Medium = "Film" | "TV" | "Both";
export type SeriesDealStyle = "single" | "guaranteed" | "option";
export type PilotStatus = "shooting" | "awaiting" | "picked_up" | "passed" | "retooled";
export type LedgerBucket = "film" | "series" | "pilot" | "bonus" | "backend" | "production" | "overhead" | "other";
export type BackendStyle = "none" | "box_office" | "first_dollar" | "net";
export type FinancePlan = "cash" | "loan" | "investors" | "studio" | "partner";
export type MarketingPush = "lean" | "standard" | "event";
export type ReleaseSlot = "asap" | "summer" | "halloween" | "holidays";
export type DistributionChoice = "undecided" | "sale" | "theatrical";
export type ProductionStage = "development" | "packaging" | "financed" | "released" | "abandoned";
export type CareerStage = "Newcomer" | "Rising" | "Peak" | "Established" | "Declining" | "Comeback";
export type Mood = "Thrilled" | "Content" | "Uneasy" | "Unhappy" | "Furious";
export type WorkStatus = "AVAILABLE" | "IN_PREP" | "SHOOTING" | "POST_PRODUCTION" | "AIRING";
export type AgencySide = "player" | "rival" | "unsigned";
export type BudgetTier = "micro-indie" | "indie" | "mid" | "studio" | "tentpole";
export type RoleType =
  | "Lead"
  | "Co-lead"
  | "Supporting"
  | "Cameo"
  | "Series Regular"
  | "Recurring"
  | "Guest Star";
export type SeriesFormat =
  | "limited"
  | "ongoing_drama"
  | "sitcom"
  | "streaming"
  | "miniseries"
  | "anthology";
export type ReleaseSchedule = "weekly" | "binge";
export type ProfitLabel = "blockbuster" | "hit" | "modest" | "disappointment" | "flop" | "bomb";
export type StaffRole = "junior_agent" | "scout" | "publicist" | "lawyer";
export type AgencyTier = "Boutique" | "Rising" | "Established" | "Major" | "Powerhouse";
export type Preference = "prestige" | "commercial" | "none";
export type VerdictLabel = "Loved" | "Liked" | "Mixed" | "Disliked" | "Regretted";
export type RenewalOutcome = "renewed" | "renewed_short" | "cancelled" | "finale" | "pending";

export type GameDate = { year: number; week: number };

export type RealCredit = {
  title: string;
  year: string;
  character: string;
  rating: number;
  mediaType: string;
};

export type CreditSide = {
  count: number;
  avgRating: number;
  recent: number;
  titles: { title: string; year: string; rating: number }[];
};

export type CatalogPerson = {
  /** Added per save by engine/careers: what years and fortune have changed. */
  drift?: { talent: number; range: number; starPower: number; marketability: number; reputation: number; buzz: number };
  /** Invented actors only: the year they arrived, and how much raw promise they have. */
  joined?: number;
  gift?: number;
  /** Set from engine/marquee when the catalog is loaded. Absent in tests and old fixtures. */
  standing?: "icon" | "star" | "known" | "unlisted";
  id: number;
  name: string;
  department: "Acting" | "Directing";
  profilePath: string | null;
  birthday: string | null;
  deathday: string | null;
  gender: number;
  popularity: number;
  nationality: string | null;
  placeOfBirth: string | null;
  creditCount: number;
  avgRating: number;
  genreMix: Record<string, number>;
  knownFor: RealCredit[];
  movieCredits?: CreditSide;
  tvCredits?: CreditSide;
};

export type Catalog = {
  actors: CatalogPerson[];
  directors: CatalogPerson[];
};

export type HiddenTraits = {
  ambition: number;
  loyalty: number;
  greed: number;
  prestigeVsMoney: number;
  riskAppetite: number;
};

export type ActorStats = {
  talent: number;
  starPower: number;
  marketability: number;
  range: number;
  buzz: number;
  reputation: number;
};

export type Contract = {
  commission: number;
  start: GameDate;
  termYears: number;
  exclusive: boolean;
  exitClause: boolean;
};

/** An invented screenwriter. Writers shape the script on every film, and you can sign them. */
export type Writer = {
  id: number;
  name: string;
  gender: number;
  birthday: string;
  nationality: string;
  /** How good the pages are, 1 to 99. Lifts script quality on every film they write. */
  craft: number;
  /** How much their name sells a film, 1 to 99. */
  pull: number;
  genres: string[];
  agency: "player" | "unsigned";
  contract: Contract | null;
  loyalty: number;
  joined: number;
  credits: { projectId: string; title: string; year: number; critic?: number; gross?: number }[];
};

export type Verdict = {
  id: string;
  projectId: string;
  projectTitle: string;
  when: GameDate;
  phase: "wrap" | "release" | "season";
  stars: number;
  label: VerdictLabel;
  text: string;
};

export type Client = {
  personId: number;
  name: string;
  profilePath: string | null;
  gender: number;
  nationality: string | null;
  birthday: string | null;
  deathday: string | null;
  preferredGenres: string[];
  stats: ActorStats;
  statWhy: Record<keyof ActorStats, string>;
  traits: HiddenTraits;
  revealedHints: string[];
  fame: FameTier;
  careerStage: CareerStage;
  mood: Mood;
  loyalty: number;
  agency: AgencySide;
  rivalId: string | null;
  contract: Contract | null;
  history: { year: number; week: number; score: number }[];
  awards: {
    ceremony: string;
    category: string;
    result: "nominated" | "won";
    year: number;
    projectTitle: string;
    level?: "top" | "major" | "small";
  }[];
  verdicts: Verdict[];
  nextPreference: Preference;
  realCredits: RealCredit[];
  studioHeat: Record<string, number>;
  overrides: number;
  unhappyStreak: number;
  medium: Medium;
  filmStar: number;
  tvStar: number;
  tvPrestige: number;
  filmPrestige: number;
  franchises: FranchiseLock[];
  primaryFocus?: "Actor" | "Director" | "Both";
  /** 0 (all acting) to 100 (all directing). Drives primaryFocus. */
  focus?: number;
  directingAptitude?: number;
  directorAcclaim?: number;
  directorPull?: number;
  directorReliability?: number;
  directingCredits?: { title: string; year: number; result: "strong" | "mixed" | "flop"; fee: number }[];
  agentId?: string | null;
  socialReach?: number;
  retired?: boolean;
  /** Times you told them to push through exhaustion. Two and they break. */
  strain?: number;
  /** When a burnout, breakdown or comeback last came up, so it is not weekly. */
  lifeEventAt?: number;
  /** The career plan agreed with them. */
  goal?: { kind: GoalKind; since: GameDate; done?: GameDate };
  /** Older and newer half-yearly snapshots of the player-card numbers. */
  marks?: { at: number; v: Record<string, number> }[];
};

export type Review = {
  outlet: string;
  score: number;
  text: string;
  actorId?: number;
  actorName?: string;
};

export type CastMember = {
  /** Loyalty gained or lost on the fee, so taking them off a picture undoes it. */
  loyaltyDelta?: number;
  /** The commission agreed when the job was signed. Backend uses it even if the client later leaves. */
  commissionRate?: number;
  personId: number;
  name: string;
  profilePath: string | null;
  gender: number;
  role: RoleType;
  character: string;
  fee: number;
  billing: number;
  backend: number;
  starPower: number;
  talent: number;
  buzz: number;
  marketability: number;
  genres: string[];
  traits: HiddenTraits;
  isPlayerClient: boolean;
  satisfaction?: number;
  writtenOut: boolean;
  active: boolean;
  awardTrack: "actor" | "actress" | "open";
  episodeFee?: number;
  episodes?: number;
  blocks?: WorkBlock[];
  seriesDeal?: SeriesDeal;
  seasonNumber?: number;
  /** Seasons done on earlier deals, kept when a renewal replaces the terms. */
  prior?: { from: number; episodes: number; earnings: number };
  /** Why they left a series. */
  exit?: string;
  /** The last season they appeared in, once written out. */
  lastSeason?: number;
  /** Seasons that went by without them, when they were later brought back. */
  missed?: number[];
  bonuses?: BoxBonus[];
  backendStyle?: BackendStyle;
  /** Episodes already commissioned, so weekly series pay does not double-count. */
  episodesPaid?: number;
};

export type Season = {
  number: number;
  episodes: number;
  episodeMinutes: number;
  schedule: ReleaseSchedule;
  prepStart: GameDate;
  shootStart: GameDate;
  shootWeeks: number;
  premiere: GameDate;
  episodesAired: number;
  viewership: number[];
  criticScore?: number;
  audienceScore?: number;
  renewal: RenewalOutcome;
  reviews: Review[];
  producedYear?: number;
  releasedYear?: number;
};

export type Project = {
  id: string;
  kind: "film" | "series";
  title: string;
  logline: string;
  genres: string[];
  budgetTier: BudgetTier;
  budget: number;
  marketing: number;
  directorId: number | null;
  directorName: string;
  directorPull: number;
  directorAcclaim: number;
  studio: string;
  prepStart: GameDate;
  shootStart: GameDate;
  shootWeeks: number;
  postWeeks: number;
  release: GameDate;
  format: SeriesFormat | null;
  network: string | null;
  episodeMinutes: number | null;
  seasons: Season[];
  phase: string;
  scriptQuality: number;
  scriptNote: string;
  prestige: number;
  risk: number;
  cast: CastMember[];
  openRole: {
    role: RoleType;
    character: string;
    billing: number;
    forPersonId: number | null;
  } | null;
  criticScore?: number;
  audienceScore?: number;
  reviews: Review[];
  openingWeekend?: number;
  weeklyGross: number[];
  domesticTotal?: number;
  internationalTotal?: number;
  totalGross?: number;
  profitLabel?: ProfitLabel;
  resultWhy?: { opening: string; critic: string; audience: string; profit: string };
  franchiseId?: string;
  /** First film of a franchise: a hit locks the lead in for sequels. */
  franchiseStarter?: boolean;
  /** One of your clients is directing it. */
  clientDirector?: { personId: number; fee: number; paid: boolean; points?: number; /** They also wrote it: the fee and points include the script. */ writes?: boolean };
  /** The screenwriter. A director who writes their own film has writtenByDirector and no writerId. */
  writerId?: number | null;
  writerName?: string;
  writerCraft?: number;
  writtenByDirector?: boolean;
  /** One of your signed writers wrote it. */
  clientWriter?: { personId: number; fee: number; paid: boolean; points: number };
  /** The agency put its own money into a small film or series for a client. */
  backed?: { personId: number; amount: number; settled: boolean };
  /** Own films: what the release window and the series name do to the opening. */
  releaseBoost?: number;
  /** Own films: the usual marketing spend, past which each extra dollar does less. */
  marketingNorm?: number;
  /** Your director was sold in alongside your actor. */
  packaged?: { directorId: number; fee: number; paid: boolean };
  packageTried?: boolean;
  sequelNumber: number;
  historical: boolean;
  playerInvolved: boolean;
  fycSpend: number;
  festival: string | null;
  commissionsPaid: number[];
  competitionNote?: string;
  ended: boolean;
  cancelled: boolean;
  origin?: "pilot" | "straight" | "limited";
  pilot?: PilotHold;
  /** The agency owns this show. */
  ownShowId?: string;
  /** Rare micro or low-budget film whose gross grew week to week. */
  sleeper?: boolean;
  streamingTotal?: number;
};

export type Offer = {
  id: string;
  projectId: string;
  personId: number;
  role: RoleType;
  character: string;
  fee: number;
  billing: number;
  backend: number;
  prestige: number;
  risk: number;
  feeWhy: string;
  prestigeWhy: string;
  riskWhy: string;
  scriptNote: string;
  expires: GameDate;
  status: "pending" | "accepted" | "declined" | "expired" | "killed" | "actor_refused";
  walkAwayFee: number;
  walkAwayBackend: number;
  minBilling: number;
  dateFlexible: boolean;
  perkAvailable: boolean;
  perk: string | null;
  dateShiftWeeks: number;
  studio: string;
  created: GameDate;
  /** Another agency is pitching its own client for the part. Answer by this date or it goes. */
  rivalBid?: { rivalId: string; name: string; until: GameDate };
  pay?: "flat" | "episode" | "pilot";
  episodeFee?: number;
  episodes?: number;
  seasonNumber?: number;
  deal?: { style: SeriesDealStyle; seasons: number; annualBump: number };
  blocks?: WorkBlock[];
  bonuses?: BoxBonus[];
  willingness?: string;
  renewal?: boolean;
  backendStyle?: BackendStyle;
  /** Guaranteed upfront through a strong-gross estimate, before commission. */
  earningsLow?: number;
  earningsHigh?: number;
};

export type ApproachAsk = {
  commission: number;
  termYears: number;
  exclusive: boolean;
  exitClause: boolean;
};

export type Approach = {
  id: string;
  personId: number;
  name: string;
  profilePath: string | null;
  fame: FameTier;
  pitch: string;
  line: string;
  opening: ApproachAsk;
  ask: ApproachAsk;
  desiredCommission: number;
  walkAwayCommission: number;
  expires: GameDate;
  status: "pending" | "signed" | "passed" | "expired" | "walked";
  lastReply?: { outcome: "accepted" | "counter" | "walked" | "passed"; reason: string };
};

export type GameEvent = {
  id: string;
  type: string;
  title: string;
  body: string;
  personId?: number;
  projectId?: string;
  date: GameDate;
  choices: { id: string; label: string; hint: string }[];
  resolved?: string;
  expires: GameDate;
};

export type InboxItem = {
  id: string;
  date: GameDate;
  kind: "offer" | "approach" | "news" | "verdict" | "award" | "event" | "money" | "system" | "proposal";
  title: string;
  body: string;
  href?: string;
  read: boolean;
  resolved?: boolean;
  refId?: string;
  /** Action needed. Informational notes stay on `read`. */
  decision?: boolean;
};

export type NewsItem = {
  id: string;
  date: GameDate;
  headline: string;
  body: string;
};

export type AwardNominee = {
  projectId: string;
  personId?: number;
  name: string;
  title: string;
};

export type AwardRecord = {
  id: string;
  ceremonyId: string;
  ceremony: string;
  year: number;
  category: string;
  nominees: AwardNominee[];
  winnerIndex: number;
  level?: "top" | "major" | "small";
  /** Film and television are judged apart. Older results carry none. */
  medium?: "film" | "tv";
};

/** Nominations announced and not yet decided. */
export type AwardRound = {
  ceremonyId: string;
  name: string;
  year: number;
  categories: { category: string; level: "top" | "major" | "small"; medium?: "film" | "tv"; nominees: (AwardNominee & { score: number })[] }[];
};

/** A ceremony that has happened and that you have neither watched nor skipped. */
export type AwardNight = { ceremonyId: string; name: string; year: number; week: number; yours: boolean };

export type FestivalSubmission = {
  id: string;
  projectId: string;
  festival: string;
  festivalId: string;
  year: number;
  week: number;
  status: "submitted" | "accepted" | "declined" | "premiered";
  prize?: string;
};

export type BrandDeal = {
  id: string;
  personId: number;
  personName: string;
  brand: string;
  fee: number;
  start: GameDate;
  end: GameDate;
  status: "offered" | "active" | "done" | "declined";
};

export type Hold = {
  id: string;
  personId: number;
  start: GameDate;
  end: GameDate;
  reason: string;
  kind?: "personal" | "pilot" | "franchise" | "series" | "break";
  /** Break holds: set once the break has actually started. */
  began?: boolean;
  projectId?: string;
  /** Pilot holds show a status through this date without blocking the gaps. */
  until?: GameDate;
};

export type WorkBlock = {
  start: GameDate;
  weeks: number;
  episodes: number;
};

export type SeriesDeal = {
  style: SeriesDealStyle;
  seasons: number;
  seasonsServed: number;
  annualBump: number;
  episodeFee: number;
  role: RoleType;
};

export type PilotHold = {
  status: PilotStatus;
  decision: GameDate;
  optionSeasons: number;
  optionRole: RoleType;
  optionFee: number;
  optionEpisodes: number;
};

export type BoxBonus = {
  /** 2 or 3 means a multiple of budget plus marketing. 0 is an awards bonus. */
  multiple: number;
  amount: number;
  paid?: boolean;
  kind?: "gross" | "awards";
};

export type FranchiseFilm = {
  number: number;
  prep: GameDate;
  shootWeeks: number;
  fee: number;
  status: "held" | "offered" | "shot" | "dropped";
};

export type FranchiseLock = {
  id: string;
  title: string;
  films: FranchiseFilm[];
};

export type ConceptOption = {
  title: string;
  logline: string;
  hook: number;
  scriptQuality: number;
};

export type ProductionEvent = {
  date: GameDate;
  title: string;
  body: string;
};

export type WaterfallLine = {
  label: string;
  amount: number;
  note: string;
};

export type Production = {
  id: string;
  projectId: string | null;
  stage: ProductionStage;
  genre: string;
  tier: BudgetTier;
  concepts: ConceptOption[];
  conceptIndex: number | null;
  hookRevealed: boolean;
  directorId: number | null;
  directorName: string;
  directorFee: number;
  directorPull: number;
  directorAcclaim: number;
  cast: CastMember[];
  shootInWeeks: number;
  shootWeeks: number;
  /** The planned first day of the shoot. */
  shootStart?: GameDate;
  plan: FinancePlan | null;
  investorShare: number;
  distributorFee: number;
  distribution: DistributionChoice;
  salePrice: number;
  /** Put up by investors or a studio. */
  funded?: number;
  settlement?: { spent: number; back: number; loanRepaid: number; loanLeft: number; net: number };
  marketing: number;
  budget: number;
  events: ProductionEvent[];
  waterfall?: { lines: WaterfallLine[]; agencyProfit: number };
  sleeper: boolean;
  librarySold: boolean;
  push?: MarketingPush;
  slot?: ReleaseSlot;
  rewrites?: number;
  /** The first film of the series this one follows. */
  franchiseId?: string;
  sequelNumber?: number;
  /** Merchandise and licensing earned on top of the film. */
  merch?: number;
  /** Home video, streaming and TV sales made after the cinema run. */
  aftermarket?: { kind: "home_video" | "licence" | "tv"; optionId: string; name: string; gross: number; price: number; cost: number; date: GameDate }[];
};

export type ShowStage = "development" | "pilot" | "pitch" | "passed" | "running" | "ended";
export type ShowTier = "low" | "standard" | "prestige" | "event";
export type ShowCastSlot = { personId: number; name: string; role: RoleType; episodeFee: number; seasons: number };
export type NetworkBid = { network: string; episodes: number; licenceRatio: number; expires: GameDate };
export type LibraryOffer = { id: string; kind: "streaming" | "syndication"; buyer: string; amount: number; throughSeason: number; expires: GameDate };

/** A TV show the agency makes itself: pilot, pitch to networks, then seasons. */
export type OwnShow = {
  id: string;
  stage: ShowStage;
  genre: string;
  format: SeriesFormat;
  tier: ShowTier;
  concepts: ConceptOption[];
  conceptIndex: number | null;
  cast: ShowCastSlot[];
  pilotStart?: GameDate;
  pilotWeeks?: number;
  pilotCost?: number;
  pilotQuality?: number;
  decision?: GameDate;
  retooled?: boolean;
  bids: NetworkBid[];
  projectId: string | null;
  /** Share of each episode's cost the network pays. */
  licenceRatio?: number;
  /** Seasons already paid for week by week, and episodes already counted for advertising. */
  paidWeeks?: Record<number, number>;
  adsCounted?: Record<number, number>;
  settled?: number;
  soldThrough?: number;
  syndicated?: boolean;
  offers: LibraryOffer[];
  totals: { spent: number; licence: number; ads: number; sales: number };
  created: GameDate;
};

export type Loan = {
  id: string;
  productionId: string | null;
  label: string;
  principal: number;
  balance: number;
  annualRate: number;
  emergency: boolean;
};

export type TalentPayout = {
  id: string;
  projectId: string;
  personId: number;
  name: string;
  kind: "backend" | "bonus" | "profit";
  /** Names the money in the ledger when it is not the film's takings. */
  label?: string;
  /** Talent receipt, or agency profit when kind is profit. */
  amount: number;
  commissionRate: number;
  due: GameDate;
  paid: boolean;
};

export type LedgerEntry = {
  date: GameDate;
  label: string;
  amount: number;
  balance: number;
  bucket?: LedgerBucket;
};

export type StaffMember = { role: StaffRole; level: number };

export type OfficeTier = "Starter" | "Standard" | "Premium" | "Flagship";

export type SatelliteOffice = {
  cityId: string;
  tier: OfficeTier;
  upgrades: string[];
  rent: number;
};

export type Agency = {
  name: string;
  cash: number;
  reputation: number;
  tier: AgencyTier;
  staff: StaffMember[];
  rent: number;
  cityId?: string;
  officeTier?: OfficeTier;
  upgrades?: string[];
  satellites?: SatelliteOffice[];
  relocating?: { cityId: string; arrives: GameDate } | null;
};

export type RivalSize = "boutique" | "mid" | "mega";

export type Rival = {
  id: string;
  name: string;
  reputation: number;
  blurb: string;
  cityId?: string;
  founded?: number;
  size?: RivalSize;
  specialty?: string;
  strategy?: string;
  cash?: number;
  health?: number;
  relationship?: number;
  rosterCount?: number;
  notableIds?: number[];
  revenue?: number;
  awards?: number;
  boxOffice?: number;
  monogram?: string;
  nemesis?: boolean;
};

export type AgentTierName = "Junior" | "Agent" | "Senior" | "Partner";
export type Autonomy = "full" | "threshold" | "important";

export type FirmAgent = {
  id: string;
  name: string;
  specialty: Medium;
  genre: string;
  negotiation: number;
  network: number;
  judgement: number;
  capacity: number;
  loyalty: number;
  salary: number;
  tier: AgentTierName;
  autonomy: Autonomy;
  feeThreshold: number;
  satisfaction: number;
  earnings: number;
  /** Partners only: false switches off scouting and renewal proposals. */
  scouting?: boolean;
};

export type DecisionRecord = {
  id: string;
  date: GameDate;
  kind: "offer" | "decline" | "expired" | "sign" | "renew";
  title: string;
  choice: string;
  /** Things the player had a hand in. */
  controllable: string[];
  /** Things that were down to luck. */
  chance: string[];
  outcome?: string;
};

export type PartnerProposal = {
  id: string;
  kind: "sign" | "renew";
  agentId: string;
  agentName: string;
  personId: number;
  name: string;
  commission: number;
  years: number;
  date: GameDate;
  note: string;
};

export type PublicistKind = "General" | "Digital" | "Social";

export type Publicist = {
  id: string;
  name: string;
  kind: PublicistKind;
  level: number;
  salary: number;
  personId: number | null;
  autonomy: Autonomy;
};

export type CampaignKind = "press" | "charity" | "interviews" | "social" | "brand" | "crisis" | "fyc";

export type Campaign = {
  id: string;
  publicistId: string;
  personId: number | null;
  projectId?: string;
  kind: CampaignKind;
  cost: number;
  weeksLeft: number;
  note?: string;
};

export type ExecRole = "CFO" | "COO" | "CPO" | "CCO" | "CMO" | "GC";

export type Executive = {
  id: string;
  role: ExecRole;
  name: string;
  skill: number;
  loyalty: number;
  greed: number;
  salary: number;
  bonusRate: number;
  retentionBonus: number;
  years: number;
  kpi: boolean;
  risk: number;
  started: GameDate;
};

export type TalkInvite = {
  id: string;
  personId: number;
  showId: string;
  date: GameDate;
  projectId?: string;
  status: "pending" | "booked" | "declined";
};

export type TalkBooking = {
  id: string;
  personId: number;
  showId: string;
  date: GameDate;
  projectId?: string;
  result?: "great" | "fine" | "gaffe";
  note?: string;
};

export type YearProfit = { year: number; profit: number; bonus: number };

export type OfficeNote = { date: GameDate; text: string };

export type ChallengeId = "rescue" | "unknowns";

export type GameState = {
  version: 1;
  seed: number;
  rng: RngState;
  seq: number;
  era: Era;
  date: GameDate;
  agency: Agency;
  rivals: Rival[];
  clients: Client[];
  projects: Project[];
  offers: Offer[];
  approaches: Approach[];
  events: GameEvent[];
  inbox: InboxItem[];
  news: NewsItem[];
  awards: AwardRecord[];
  festivals: FestivalSubmission[];
  holds: Hold[];
  brandDeals: BrandDeal[];
  ledger: LedgerEntry[];
  genreTallies: Record<string, number>;
  genreTrends: Record<string, number>;
  /** Fashions that run for a few years: a genre the buyers keep wanting, or one they have had enough of. */
  fashions?: { genre: string; dir: 1 | -1; from: number; until: number }[];
  usedTitles: string[];
  lastTurn: string[];
  insolventWeeks: number;
  ceremoniesRun: string[];
  nominations?: AwardRound[];
  nights?: AwardNight[];
  achievements?: { id: string; date: GameDate }[];
  challenge?: { id: ChallengeId; started: GameDate; done?: GameDate; failed?: GameDate };
  /** In-game date of the last weekly autosave or manual save. Action writes do not move it. */
  lastAutosave?: GameDate;
  productions?: Production[];
  ownShows?: OwnShow[];
  loans?: Loan[];
  payouts?: TalentPayout[];
  /** 2 = weekly backend that follows the box office. Older saves are migrated once on load. */
  backendModel?: number;
  productionModel?: number;
  franchiseModel?: number;
  /** Franchise meetings waiting on a studio answer. */
  franchiseMeetings?: { personId: number; due: GameDate }[];
  /** Set when emergency financing cannot cover a long cash hole. */
  gameOver?: boolean;
  agents?: FirmAgent[];
  publicists?: Publicist[];
  campaigns?: Campaign[];
  executives?: Executive[];
  execBudget?: number;
  execRisk?: number;
  talkInvites?: TalkInvite[];
  talkBookings?: TalkBooking[];
  profitYears?: YearProfit[];
  whatsNewSeen?: boolean;
  agentNotes?: OfficeNote[];
  execNotes?: OfficeNote[];
  rivalNotes?: OfficeNote[];
  /** Unsigned actors who have risen or fallen, and this year's names. */
  world?: { year: number; movers: Record<number, { starPower: number; buzz: number; year: number }>; up: number[]; down: number[] };
  /** Money by year, and each client's share of it by year. */
  books?: { years: Record<number, { income: number; costs: number }>; clients: Record<number, Record<number, number>> };
  /** What each office room has done since you built it. */
  roomLog?: Record<string, { since: GameDate; n: number }>;
  /** What changed in the last advance, for the weekly summary. */
  recap?: Recap;
  newcomers?: CatalogPerson[];
  writers?: Writer[];
  writersInvented?: number;
  /** The last January new writers arrived. */
  writersYear?: number;
  invented?: number;
  scouts?: { place: string; due: GameDate; by?: string }[];
  scoutFinds?: { personId: number; place: string; date: GameDate; by?: string }[];
  partnerProposals?: PartnerProposal[];
  decisionLog?: DecisionRecord[];
  guideHidden?: boolean;
  /** Week until which a partner will not raise this person again. */
  partnerDeclined?: Record<number, number>;
  castingCalls?: CastingCall[];
  /** The week each client was last pitched. */
  pitched?: Record<number, number>;
  bonds?: { a: number; b: number; aName: string; bName: string; kind: "friends" | "rivals" | "couple"; since: GameDate }[];
  /** People who have stopped working in this save. */
  retired?: number[];
};

export type ActionResult = {
  state: GameState;
  ok: boolean;
  message: string;
  warning?: string;
  href?: string;
};

export type Recap = {
  from: GameDate;
  to: GameDate;
  money: number;
  releases: { projectId: string; title: string; result: string; gross: number }[];
  moods: { personId: number; name: string; from: string; to: string }[];
  newOffers: number;
};

export type CastingCall = { id: string; genre: string; tier: BudgetTier; role: RoleType; closes: GameDate };
export type GoalKind = "awards" | "box_office" | "prestige" | "tv" | "franchise";
