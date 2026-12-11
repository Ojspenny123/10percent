"use server";

import { livingCatalog } from "@/engine/careers";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  acceptOffer,
  counterOffer,
  createGame,
  declineOffer,
  fundCampaign,
  hireOrUpgrade,
  releaseClient,
  renewContract,
  resolveBrand,
  resolveEvent,
  respondApproach,
  signClient,
  submitFestival,
  abandonProduction,
  attachCast,
  attachDirector,
  fillCast,
  removeCast,
  chooseConcept,
  chooseDistribution,
  developProduction,
  setShootDates,
  sendScout,
  pitchRole,
  packageOffer,
  setGoal,
  financeProduction,
  sellLibrary,
  setMarketing,
  takeEmergencyLoan,
  openDecisions,
  buyUpgrade,
  raiseOfficeTier,
  relocateAgency,
  openSatellite,
  hireAgent,
  setAgent,
  raiseAgent,
  fireAgent,
  assignAgent,
  hirePublicist,
  assignPublicist,
  launchCampaign,
  hireExecutive,
  setExecLimits,
  pitchTalk,
  resolveTalk,
  dismissWhatsNew,
  dismissDecision,
  migrateCareer,
  type Era,
  type GameState,
  type StaffRole,
  type PublicistKind,
  type ExecRole,
  type CampaignKind,
  type Autonomy,
  type AgentTierName,
} from "@/engine";
import { rewriteScript, setReleasePlan, startSequel } from "@/engine/studio-actions";
import { loadCatalog } from "@/lib/catalog";
import { weeksUntilNextEvent, markInformationalRead } from "@/engine";
import { number, oneOf, optionalNumber, safePath } from "@/lib/forms";
import { SLOT_COOKIE, slotCookieOptions } from "@/lib/game";
import { SHORTLIST_COOKIE, parseShortlist, toggleShortlist } from "@/lib/shortlist";
import { decodeBackup } from "@/lib/backup";
import { commitSlot, copySlot, deleteSlot, listSummaries, loadSlot, readBackup, slotExists, writeNewGame } from "@/lib/persist";
import { describeFailure } from "@/lib/failure";
import { closeNight } from "@/engine/awards";
import { SaveConflictError } from "@/lib/save-diff";
import { advanceAndSave } from "@/lib/save-weeks";

function withParams(path: string, params: Record<string, string>) {
  const url = new URL(path, "http://tenpercent.local");
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return `${url.pathname}${url.search}`;
}

function rethrowNavigation(error: unknown): void {
  if (typeof error === "object" && error !== null && "digest" in error) {
    const digest = String((error as { digest?: unknown }).digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK") || digest.startsWith("NEXT_NOT_FOUND")) throw error;
  }
}

async function requireSlot() {
  const jar = await cookies();
  const id = jar.get(SLOT_COOKIE)?.value;
  if (!id) redirect("/");
  const loaded = await loadSlot(id);
  if (!loaded) redirect("/");
  migrateCareer(loaded.state);
  return loaded;
}

function saveFailurePath(path: string, error: unknown) {
  if (error instanceof SaveConflictError) return withParams(path, { error: error.message, saveError: error.message, saveKind: "conflict" });
  const message = describeFailure(error);
  return withParams(path, { error: message, saveError: message, saveKind: "failed" });
}

async function withSave(path: string, formData: FormData, run: (state: GameState) => Promise<{ state: GameState; ok: boolean; message: string; warning?: string; href?: string }> | { state: GameState; ok: boolean; message: string; warning?: string; href?: string }) {
  void formData;
  path = safePath(path, "/dashboard");
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const loaded = await requireSlot();
    let result: { state: GameState; ok: boolean; message: string; warning?: string; href?: string };
    try {
      result = await run(loaded.state);
    } catch (error) {
      rethrowNavigation(error);
      const message = describeFailure(error);
      redirect(withParams(path, { error: message }));
    }
    const dest = result.href || path;
    if (result.warning) redirect(withParams(dest, { warn: result.warning, error: result.message }));
    try {
      await commitSlot(loaded.id, loaded.saveVersion, result.state);
      revalidatePath(dest.split("?")[0] || "/dashboard");
      if (!result.message) redirect(dest);
      const key = result.ok ? "notice" : "error";
      redirect(withParams(dest, { [key]: result.message }));
    } catch (error) {
      rethrowNavigation(error);
      lastError = error;
      if (error instanceof SaveConflictError && attempt === 0) continue;
      redirect(saveFailurePath(dest, error));
    }
  }
  redirect(saveFailurePath(path, lastError ?? new Error("Save failed. The unfinished change was rolled back.")));
}

export async function createGameAction(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  const era = String(formData.get("era") || "today") as Era;
  const slot = Number(formData.get("slot") || 1);
  if (!["1990s", "2000s", "today"].includes(era)) redirect("/?error=Pick%20a%20start%20era.");
  if (slot < 1 || slot > 5) redirect("/?error=Pick%20a%20save%20slot.");
  const catalog = await loadCatalog();
  const picked = String(formData.get("challenge") || "");
  const challenge = picked === "rescue" || picked === "unknowns" ? picked : undefined;
  let state: GameState;
  try {
    state = createGame({ agencyName: name, era, seed: Math.floor(Math.random() * 1_000_000_000) + 1, catalog, cityId: String(formData.get("city") || "los-angeles"), challenge });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start a game.";
    redirect(`/?error=${encodeURIComponent(message)}`);
  }
  let saved: { id: string };
  try {
    saved = await writeNewGame(slot, state);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the new agency.";
    redirect(`/?error=${encodeURIComponent(message)}`);
  }
  const jar = await cookies();
  jar.set(SLOT_COOKIE, saved.id, slotCookieOptions());
  redirect("/dashboard");
}

export async function loadSlotAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  if (!(await slotExists(id))) redirect("/?error=That%20save%20is%20gone.");
  const jar = await cookies();
  jar.set(SLOT_COOKIE, id, slotCookieOptions());
  redirect("/dashboard");
}

export async function advanceAction(formData: FormData) {
  const mode = String(formData.get("mode") || "week");
  const catalog = await loadCatalog();
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const loaded = await requireSlot();
    if (loaded.state.gameOver) redirect(withParams("/finance", { error: "The agency is closed. Cash ran out and the emergency loans could not cover it." }));
    const decisions = openDecisions(loaded.state);
    if (decisions.length > 0) {
      redirect(withParams("/dashboard", { error: `${decisions.length} ${decisions.length === 1 ? "decision" : "decisions"} to make this week. First: ${decisions[0]!.title}. Dismiss it if it cannot be resolved.` }));
    }
    const weeks = mode === "month" ? 4 : mode === "event" ? weeksUntilNextEvent(loaded.state) : 1;
    try {
      const result = await advanceAndSave({
        state: loaded.state,
        version: loaded.saveVersion,
        weeks,
        catalog,
        stopOnEvent: true,
        commit: (version, state) => commitSlot(loaded.id, version, state),
      });
      revalidatePath("/dashboard");
      redirect(withParams("/dashboard", { notice: result.message }));
    } catch (error) {
      rethrowNavigation(error);
      lastError = error;
      // Another tab saved first: run it again on the fresh save.
      if (error instanceof SaveConflictError) {
        if (attempt === 0) continue;
        redirect(saveFailurePath("/dashboard", error));
      }
      redirect(saveFailurePath("/dashboard", error));
    }
  }
  redirect(saveFailurePath("/dashboard", lastError ?? new Error("The week could not be saved. Nothing was kept from that attempt.")));
}

export async function signAction(formData: FormData) {
  const personId = Number(formData.get("personId"));
  const commission = number(formData, "commission", 10, 5, 20);
  const years = Math.round(number(formData, "years", 2, 1, 5));
  const exclusive = formData.get("exclusive") === "on" || formData.get("exclusive") === "yes";
  const exitClause = formData.get("exitClause") === "on" || formData.get("exitClause") === "yes";
  const back = String(formData.get("back") || "/talent");
  const catalog = await loadCatalog();
  await withSave(back, formData, (state) => signClient(state, catalog, personId, { commission, years, exclusive, exitClause }));
}

export async function renewAction(formData: FormData) {
  const personId = Number(formData.get("personId"));
  const commission = number(formData, "commission", 10, 5, 20);
  const years = Math.round(number(formData, "years", 2, 1, 5));
  const exclusive = formData.get("exclusive") === "on" || formData.get("exclusive") === "yes";
  const exitClause = formData.get("exitClause") === "on" || formData.get("exitClause") === "yes";
  await withSave(`/actors/${personId}?tab=contract`, formData, (state) => renewContract(state, personId, { commission, years, exclusive, exitClause }));
}

export async function releaseAction(formData: FormData) {
  const personId = Number(formData.get("personId"));
  await withSave("/roster", formData, (state) => releaseClient(state, personId));
}

export async function meetingAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const intent = String(formData.get("intent") || "decline");
  const action = intent === "accept" || intent === "counter" ? intent : "decline";
  const catalog = await loadCatalog();
  const terms = {
    commission: number(formData, "commission", 10, 5, 20),
    termYears: Math.round(number(formData, "years", 2, 1, 5)),
    exclusive: formData.get("exclusive") === "yes",
    exitClause: formData.get("exitClause") === "yes",
  };
  await withSave(`/meetings/${id}`, formData, (state) => respondApproach(state, catalog, id, action, terms));
}

export async function acceptOfferAction(formData: FormData) {
  const id = String(formData.get("offerId") || "");
  const confirm = formData.get("confirm") === "yes";
  await withSave(safePath(formData.get("back"), `/offers?offer=${id}`), formData, (state) => acceptOffer(state, id, confirm));
}

export async function declineOfferAction(formData: FormData) {
  const id = String(formData.get("offerId") || "");
  await withSave(safePath(formData.get("back"), `/offers?offer=${id}`), formData, (state) => declineOffer(state, id));
}

export async function dismissDecisionAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const back = String(formData.get("back") || "/dashboard");
  await withSave(back, formData, (state) => dismissDecision(state, id));
}

export async function counterOfferAction(formData: FormData) {
  const id = String(formData.get("offerId") || "");
  const confirm = formData.get("confirm") === "yes";
  const fee = optionalNumber(formData, "fee", 0, 1_000_000_000);
  const billing = optionalNumber(formData, "billing", 1, 12);
  const backend = optionalNumber(formData, "backend", 0, 25);
  const dateShiftWeeks = number(formData, "dateShift", 0, -52, 52);
  const perk = String(formData.get("perk") || "") || null;
  await withSave(`/offers?offer=${id}`, formData, (state) => counterOffer(state, id, { fee, billing, backend, dateShiftWeeks, perk }, confirm));
}

export async function eventAction(formData: FormData) {
  const id = String(formData.get("eventId") || "");
  const choice = String(formData.get("choice") || "");
  const catalog = await loadCatalog();
  await withSave("/dashboard", formData, (state) => resolveEvent(state, id, choice, catalog));
}

export async function staffAction(formData: FormData) {
  const role = oneOf<StaffRole>(formData, "role", ["junior_agent", "scout", "publicist", "lawyer"], "junior_agent");
  await withSave("/agency", formData, (state) => hireOrUpgrade(state, role));
}

export async function brandAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const accept = formData.get("accept") === "yes";
  await withSave("/agency", formData, (state) => resolveBrand(state, id, accept));
}

export async function campaignAction(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const amount = number(formData, "amount", 0, 0, 1_000_000_000);
  await withSave(`/projects/${projectId}`, formData, (state) => fundCampaign(state, projectId, amount));
}

export async function closeNightAction(formData: FormData) {
  const ceremonyId = String(formData.get("ceremonyId") || "");
  const year = Number(formData.get("year"));
  await withSave("/dashboard", formData, (state) => ({ state, ok: true, message: closeNight(state, ceremonyId, year) }));
}

export async function festivalAction(formData: FormData) {
  const projectId = String(formData.get("projectId") || "");
  const festivalId = String(formData.get("festivalId") || "");
  const festival = String(formData.get("festival") || "");
  const week = Math.round(number(formData, "week", 1, 1, 52));
  await withSave(`/projects/${projectId}`, formData, (state) => submitFestival(state, projectId, festivalId, festival, week));
}

export async function readInboxAction(formData: FormData) {
  await withSave("/dashboard", formData, (state) => {
    markInformationalRead(state);
    return { state, ok: true, message: "Notes marked read." };
  });
}

/** Puts a backup into a free slot and opens it. Existing saves are never written over. */
async function restoreInto(back: string, read: () => Promise<Buffer>): Promise<never> {
  let saved: { id: string };
  let slot: number | undefined;
  try {
    const state = decodeBackup(await read());
    const used = new Set((await listSummaries()).map((row) => row.slot));
    slot = [1, 2, 3, 4, 5].find((number) => !used.has(number));
    if (!slot) throw new Error("All five slots are full. Delete one from the Game menu first.");
    saved = await writeNewGame(slot, state);
  } catch (error) {
    redirect(withParams(back, { error: describeFailure(error) }));
  }
  const jar = await cookies();
  jar.set(SLOT_COOKIE, saved.id, slotCookieOptions());
  revalidatePath("/", "layout");
  redirect(withParams("/dashboard", { notice: `Backup restored into slot ${slot}.` }));
}

export async function restoreBackupAction(formData: FormData) {
  const back = formData.get("back") === "/game" ? "/game" : "/";
  const file = formData.get("backup");
  if (!(file instanceof File) || !file.size) redirect(withParams(back, { error: "Pick a backup file first." }));
  await restoreInto(back, async () => Buffer.from(await file.arrayBuffer()));
}

export async function restoreAutoBackupAction(formData: FormData) {
  const back = formData.get("back") === "/game" ? "/game" : "/";
  const id = String(formData.get("id") || "");
  await restoreInto(back, async () => {
    const backup = await readBackup(id);
    if (!backup) throw new Error("That backup is gone.");
    return backup.data;
  });
}

export async function saveNowAction(formData: FormData) {
  const back = String(formData.get("back") || "/dashboard");
  await withSave(back, formData, (state) => {
    state.lastAutosave = { ...state.date };
    return { state, ok: true, message: "" };
  });
}

export async function saveAsAction(formData: FormData) {
  void formData;
  const loaded = await requireSlot();
  let copy: { id: string; slot: number };
  try {
    copy = await copySlot(loaded.id, loaded.saveVersion);
  } catch (error) {
    if (error instanceof SaveConflictError) redirect(saveFailurePath("/game", error));
    const message = describeFailure(error);
    redirect(withParams("/game", { saveError: message, saveKind: "failed" }));
  }
  const jar = await cookies();
  jar.set(SLOT_COOKIE, copy.id, slotCookieOptions());
  revalidatePath("/", "layout");
  redirect(withParams("/dashboard", { notice: `Saved as slot ${copy.slot}. Autosave will use that slot.` }));
}

export async function deleteSlotAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const jar = await cookies();
  const active = jar.get(SLOT_COOKIE)?.value;
  try {
    await deleteSlot(id);
  } catch (error) {
    const message = describeFailure(error);
    redirect(withParams("/game", { saveError: message, saveKind: "failed" }));
  }
  revalidatePath("/", "layout");
  if (active === id) {
    jar.delete(SLOT_COOKIE);
    redirect("/?notice=Slot%20deleted.");
  }
  redirect("/game?notice=Slot%20deleted.");
}

export async function developAction(formData: FormData) {
  const genre = String(formData.get("genre") || "Drama");
  const tier = oneOf(formData, "tier", ["micro-indie", "indie", "mid", "studio", "tentpole"] as const, "micro-indie");
  const shootInWeeks = Math.round(number(formData, "shootInWeeks", 10, 1, 104));
  const shootWeeks = Math.round(number(formData, "shootWeeks", 5, 1, 52));
  await withSave("/productions/new", formData, (state) => developProduction(state, genre, tier, shootInWeeks, shootWeeks));
}

export async function conceptAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const index = Number(formData.get("index") || 0);
  await withSave(`/productions/${id}`, formData, (state) => chooseConcept(state, id, index));
}

export async function abandonAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  await withSave(`/productions/${id}`, formData, (state) => abandonProduction(state, id));
}

export async function directorAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const directorId = Number(formData.get("directorId"));
  const catalog = await loadCatalog();
  await withSave(`/productions/${id}`, formData, (state) => attachDirector(state, catalog, id, directorId));
}

export async function castAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const personId = Number(formData.get("personId"));
  const role = oneOf(formData, "role", ["Lead", "Co-lead", "Supporting"] as const, "Lead");
  const fee = number(formData, "fee", 0, 0, 1_000_000_000);
  const catalog = await loadCatalog();
  await withSave(`/productions/${id}`, formData, (state) => attachCast(state, catalog, id, personId, role, fee));
}

export async function rewriteAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  await withSave(`/productions/${id}`, formData, (state) => rewriteScript(state, id));
}

export async function releasePlanAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const push = formData.get("push") ? oneOf(formData, "push", ["lean", "standard", "event"] as const, "standard") : undefined;
  const slot = formData.get("slot") ? oneOf(formData, "slot", ["asap", "summer", "halloween", "holidays"] as const, "asap") : undefined;
  await withSave(`/productions/${id}`, formData, (state) => setReleasePlan(state, id, { push, slot }));
}

export async function sequelAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const tier = oneOf(formData, "tier", ["micro-indie", "indie", "mid", "studio", "tentpole"] as const, "micro-indie");
  const catalog = await loadCatalog();
  await withSave(`/productions/${id}`, formData, (state) => startSequel(state, catalog, id, tier));
}

export async function fillCastAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const catalog = await loadCatalog();
  await withSave(`/productions/${id}`, formData, (state) => fillCast(state, catalog, id));
}

export async function removeCastAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const personId = Number(formData.get("personId"));
  await withSave(`/productions/${id}`, formData, (state) => removeCast(state, id, personId));
}

export async function shootDatesAction(formData: FormData) {
  const id = String(formData.get("id"));
  const start = number(formData, "start", 0, 0, 1_000_000);
  const weeks = optionalNumber(formData, "weeks", 3, 18);
  await withSave(`/productions/${id}`, formData, (state) => setShootDates(state, id, start, weeks));
}

export async function financeAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const plan = oneOf(formData, "plan", ["cash", "loan", "investors", "studio", "partner"] as const, "cash");
  await withSave(`/productions/${id}`, formData, (state) => financeProduction(state, id, plan));
}

export async function marketingAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const amount = number(formData, "amount", 0, 0, 1_000_000_000);
  await withSave(`/productions/${id}`, formData, (state) => setMarketing(state, id, amount));
}

export async function distributeAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const mode = String(formData.get("mode") || "theatrical") === "sale" ? "sale" : "theatrical";
  await withSave(`/productions/${id}`, formData, (state) => chooseDistribution(state, id, mode));
}

export async function libraryAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  await withSave("/finance", formData, (state) => sellLibrary(state, id));
}

export async function emergencyLoanAction(formData: FormData) {
  await withSave("/finance", formData, (state) => takeEmergencyLoan(state));
}

export async function upgradeAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const satellite = String(formData.get("satellite") || "");
  await withSave("/office", formData, (state) => ({ state, ...buyUpgrade(state, id, satellite || undefined) }));
}

export async function officeTierAction(formData: FormData) {
  await withSave("/office", formData, (state) => ({ state, ...raiseOfficeTier(state) }));
}

export async function relocateAction(formData: FormData) {
  const cityId = String(formData.get("cityId") || "");
  await withSave("/office", formData, (state) => ({ state, ...relocateAgency(state, cityId) }));
}

export async function satelliteAction(formData: FormData) {
  const cityId = String(formData.get("cityId") || "");
  await withSave("/office", formData, (state) => ({ state, ...openSatellite(state, cityId) }));
}

export async function hireAgentAction(formData: FormData) {
  await withSave("/agents", formData, (state) => ({ state, ...hireAgent(state) }));
}

export async function agentSettingsAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const autonomy = oneOf<Autonomy | "">(formData, "autonomy", ["full", "threshold", "important"], "");
  const tier = oneOf<AgentTierName | "">(formData, "tier", ["Junior", "Agent", "Senior", "Partner"], "");
  const feeThreshold = number(formData, "feeThreshold", 0, 0, 1_000_000_000);
  await withSave("/agents", formData, (state) => ({ state, ...setAgent(state, id, { autonomy: autonomy || undefined, tier: tier || undefined, feeThreshold: feeThreshold || undefined }) }));
}

export async function raiseAgentAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  await withSave("/agents", formData, (state) => ({ state, ...raiseAgent(state, id) }));
}

export async function fireAgentAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  await withSave("/agents", formData, (state) => ({ state, ...fireAgent(state, id) }));
}

export async function assignAgentAction(formData: FormData) {
  const personId = Number(formData.get("personId"));
  const agentId = String(formData.get("agentId") || "");
  const back = String(formData.get("back") || "/agents");
  await withSave(back, formData, (state) => ({ state, ...assignAgent(state, personId, agentId) }));
}

export async function hirePublicistAction(formData: FormData) {
  const kind = oneOf<PublicistKind>(formData, "kind", ["General", "Digital", "Social"], "General");
  await withSave("/publicists", formData, (state) => ({ state, ...hirePublicist(state, kind) }));
}

export async function assignPublicistAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const personId = Number(formData.get("personId") || 0);
  await withSave("/publicists", formData, (state) => ({ state, ...assignPublicist(state, id, personId || null) }));
}

export async function publicityAction(formData: FormData) {
  const kind = oneOf<CampaignKind>(formData, "kind", ["press", "charity", "interviews", "social", "brand", "crisis", "fyc"], "press");
  const personId = Number(formData.get("personId"));
  const projectId = String(formData.get("projectId") || "");
  await withSave("/publicists", formData, (state) => ({ state, ...launchCampaign(state, kind, personId, projectId || undefined) }));
}

export async function hireExecAction(formData: FormData) {
  const role = oneOf<ExecRole>(formData, "role", ["CFO", "COO", "CPO", "CCO", "CMO", "GC"], "CFO");
  await withSave("/executives", formData, (state) => ({ state, ...hireExecutive(state, role) }));
}

export async function execLimitsAction(formData: FormData) {
  const budget = number(formData, "budget", 0, 0, 1_000_000_000);
  const risk = number(formData, "risk", 40, 0, 100);
  await withSave("/executives", formData, (state) => {
    setExecLimits(state, budget, risk);
    return { state, ok: true, message: "Delegation limits updated." };
  });
}

export async function talkPitchAction(formData: FormData) {
  const personId = Number(formData.get("personId"));
  const showId = String(formData.get("showId") || "");
  const projectId = String(formData.get("projectId") || "");
  await withSave("/talk", formData, (state) => ({ state, ...pitchTalk(state, personId, showId, projectId || undefined) }));
}

export async function talkResolveAction(formData: FormData) {
  const id = String(formData.get("id") || "");
  const accept = formData.get("accept") === "yes";
  await withSave("/talk", formData, (state) => ({ state, ...resolveTalk(state, id, accept) }));
}

export async function whatsNewAction(formData: FormData) {
  await withSave("/dashboard", formData, (state) => {
    dismissWhatsNew(state);
    return { state, ok: true, message: "" };
  });
}

/** The shortlist lives in a cookie, so starring someone never touches the save. */
export async function shortlistAction(formData: FormData) {
  const personId = Number(formData.get("personId"));
  const back = String(formData.get("back") || "/talent");
  const jar = await cookies();
  const next = toggleShortlist(parseShortlist(jar.get(SHORTLIST_COOKIE)?.value), personId);
  jar.set(SHORTLIST_COOKIE, next.join("."), slotCookieOptions());
  redirect(safePath(back, "/talent"));
}

export async function scoutAction(formData: FormData) {
  const place = String(formData.get("place") || "");
  await withSave("/scouts", formData, (state) => sendScout(state, place));
}

export async function pitchAction(formData: FormData) {
  const callId = String(formData.get("callId") || "");
  const personId = Number(formData.get("personId"));
  const catalog = await loadCatalog();
  await withSave("/pitch", formData, (state) => pitchRole(state, livingCatalog(state, catalog), callId, personId));
}

export async function packageAction(formData: FormData) {
  const offerId = String(formData.get("offerId") || "");
  const directorId = Number(formData.get("directorId"));
  await withSave(`/offers?offer=${offerId}`, formData, (state) => packageOffer(state, offerId, directorId));
}

export async function goalAction(formData: FormData) {
  const personId = Number(formData.get("personId"));
  const kind = oneOf(formData, "kind", ["awards", "box_office", "prestige", "tv", "franchise"] as const, "prestige");
  await withSave(`/actors/${personId}`, formData, (state) => setGoal(state, personId, kind));
}
