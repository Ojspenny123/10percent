import { recordEvent } from "@/lib/trail";
import { livingCatalog } from "@/engine/careers";
import {
  acceptOffer,
  counterOffer,
  createGame,
  declineOffer,
  fundCampaign,
  hireOrUpgrade,
  releaseClient,
  renewContract,
  approveProposal,
  declineProposal,
  setFocus,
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
  abandonShow,
  acceptBid,
  addShowCast,
  castShow,
  chooseShowConcept,
  developShow,
  dropShowCast,
  sellLibraryRights,
  shootPilot,
  uncastShow,
  setShootDates,
  sendScout,
  pitchRole,
  packageOffer,
  setGoal,
  startBreak,
  endBreak,
  signWriter,
  releaseWriter,
  financeProduction,
  sellLibrary,
  sellAftermarket,
  type AftermarketKind,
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
import { getCatalog } from "@/lib/local/catalog";
import { weeksUntilNextEvent, markInformationalRead } from "@/engine";
import { number, oneOf, optionalNumber, safePath } from "@/lib/forms";
import { toggleShortlist } from "@/lib/shortlist";
import { redirect, nav, Redirect } from "@/lib/local/nav";
import { commitSlot, copySlot, deleteSlot, getActive, openSlot, readBackup, refreshActive, restoreFile, writeNewGame } from "@/lib/local/store";
import { describeFailure } from "@/lib/failure";
import { closeNight } from "@/engine/awards";
import { SaveConflictError } from "@/lib/save-diff";
import { readShortlist, writeShortlist } from "@/lib/local/shortlist";
import { advanceAndSave } from "@/lib/save-weeks";


function withParams(path: string, params: Record<string, string>) {
  const url = new URL(path, "http://tenpercent.local");
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return `${url.pathname}${url.search}`;
}

function rethrowNavigation(error: unknown): void {
  if (error instanceof Redirect) throw error;
}

/** The open save, as a copy: an action that fails halfway leaves the real one untouched. */
function requireSlot() {
  const loaded = getActive();
  if (!loaded) redirect("/");
  return { ...loaded, state: structuredClone(loaded.state) };
}

function saveFailurePath(path: string, error: unknown) {
  if (error instanceof SaveConflictError) return withParams(path, { error: error.message, saveError: error.message, saveKind: "conflict" });
  const message = describeFailure(error);
  return withParams(path, { error: message, saveError: message, saveKind: "failed" });
}

type Outcome = { state: GameState; ok: boolean; message: string; warning?: string; href?: string };

async function withSave(path: string, formData: FormData, run: (state: GameState) => Promise<Outcome> | Outcome) {
  void formData;
  path = safePath(path, "/dashboard");
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const loaded = requireSlot();
    let result: Outcome;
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
      recordEvent("save_succeeded", undefined, `save:${loaded.id}:${loaded.saveVersion + 1}`);
      if (!result.message) redirect(dest);
      const key = result.ok ? "notice" : "error";
      redirect(withParams(dest, { [key]: result.message }));
    } catch (error) {
      rethrowNavigation(error);
      recordEvent("save_failed", error instanceof Error ? error.name : "unknown");
      lastError = error;
      if (error instanceof SaveConflictError && attempt === 0) {
        await refreshActive();
        continue;
      }
      redirect(saveFailurePath(dest, error));
    }
  }
  redirect(saveFailurePath(path, lastError ?? new Error("Save failed. The unfinished change was rolled back.")));
}

export const createGameAction = nav(async (formData: FormData) => {
  const name = String(formData.get("name") || "").trim();
  const era = String(formData.get("era") || "today") as Era;
  const slot = Number(formData.get("slot") || 1);
  if (!["1990s", "2000s", "today"].includes(era)) redirect("/?error=Pick%20a%20start%20era.");
  if (slot < 1 || slot > 5) redirect("/?error=Pick%20a%20save%20slot.");
  let catalog;
  try {
    catalog = await getCatalog();
  } catch (error) {
    redirect(`/?error=${encodeURIComponent(describeFailure(error))}`);
  }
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
    await openSlot(saved.id);
  } catch (error) {
    redirect(`/?error=${encodeURIComponent(describeFailure(error))}`);
  }
  recordEvent("career_started", undefined, `career:${saved.id}`);
  redirect("/dashboard");
});

export const loadSlotAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  try {
    await openSlot(id);
  } catch {
    redirect("/?error=That%20save%20is%20gone.");
  }
  redirect("/dashboard");
});

export const advanceAction = nav(async (formData: FormData) => {
  const mode = String(formData.get("mode") || "week");
  let catalog;
  try {
    catalog = await getCatalog();
  } catch (error) {
    redirect(saveFailurePath("/dashboard", error));
  }
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const loaded = requireSlot();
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
      recordEvent("week_committed", `${weeks} wk`);
      recordEvent("save_succeeded", undefined, `save:${loaded.id}:${loaded.saveVersion + 1}`);
      redirect(withParams("/dashboard", { notice: result.message }));
    } catch (error) {
      rethrowNavigation(error);
      recordEvent("save_failed", error instanceof Error ? error.name : "unknown");
      lastError = error;
      // Another tab saved first: run it again on the fresh save.
      if (error instanceof SaveConflictError) {
        if (attempt === 0) {
          await refreshActive();
          continue;
        }
      }
      redirect(saveFailurePath("/dashboard", error));
    }
  }
  redirect(saveFailurePath("/dashboard", lastError ?? new Error("The week could not be saved. Nothing was kept from that attempt.")));
});

/** Puts a backup into a free slot and opens it. Existing saves are never written over. */
async function restoreInto(back: string, read: () => Promise<Uint8Array>): Promise<never> {
  let saved: { id: string; slot: number };
  try {
    saved = await restoreFile(await read());
    await openSlot(saved.id);
  } catch (error) {
    redirect(withParams(back, { error: describeFailure(error) }));
  }
  redirect(withParams("/dashboard", { notice: `Backup restored into slot ${saved.slot}.` }));
}

export const restoreBackupAction = nav(async (formData: FormData) => {
  const back = formData.get("back") === "/game" ? "/game" : "/";
  const file = formData.get("backup");
  if (!(file instanceof File) || !file.size) redirect(withParams(back, { error: "Pick a backup file first." }));
  await restoreInto(back, async () => new Uint8Array(await file.arrayBuffer()));
});

export const restoreAutoBackupAction = nav(async (formData: FormData) => {
  const back = formData.get("back") === "/game" ? "/game" : "/";
  const id = String(formData.get("id") || "");
  await restoreInto(back, async () => {
    const backup = await readBackup(id);
    if (!backup) throw new Error("That backup is gone.");
    return backup.data;
  });
});

export const saveAsAction = nav(async (formData: FormData) => {
  void formData;
  const loaded = requireSlot();
  let copy: { id: string; slot: number };
  try {
    copy = await copySlot(loaded.id, loaded.saveVersion);
    await openSlot(copy.id);
  } catch (error) {
    if (error instanceof SaveConflictError) redirect(saveFailurePath("/game", error));
    const message = describeFailure(error);
    redirect(withParams("/game", { saveError: message, saveKind: "failed" }));
  }
  redirect(withParams("/dashboard", { notice: `Saved as slot ${copy.slot}. Autosave will use that slot.` }));
});

export const deleteSlotAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const wasOpen = getActive()?.id === id;
  try {
    await deleteSlot(id);
  } catch (error) {
    const message = describeFailure(error);
    redirect(withParams("/game", { saveError: message, saveKind: "failed" }));
  }
  if (wasOpen) redirect("/?notice=Slot%20deleted.");
  redirect("/game?notice=Slot%20deleted.");
});

/** The shortlist lives on the device, so starring someone never touches the save. */
export const shortlistAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  const back = String(formData.get("back") || "/talent");
  writeShortlist(toggleShortlist(readShortlist(), personId));
  redirect(safePath(back, "/talent"));
});

export const signAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  const commission = number(formData, "commission", 10, 5, 20);
  const years = Math.round(number(formData, "years", 2, 1, 5));
  const exclusive = formData.get("exclusive") === "on" || formData.get("exclusive") === "yes";
  const exitClause = formData.get("exitClause") === "on" || formData.get("exitClause") === "yes";
  const back = String(formData.get("back") || "/talent");
  const catalog = await getCatalog();
  await withSave(back, formData, (state) => signClient(state, catalog, personId, { commission, years, exclusive, exitClause }));
});

export const renewAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  const commission = number(formData, "commission", 10, 5, 20);
  const years = Math.round(number(formData, "years", 2, 1, 5));
  const exclusive = formData.get("exclusive") === "on" || formData.get("exclusive") === "yes";
  const exitClause = formData.get("exitClause") === "on" || formData.get("exitClause") === "yes";
  await withSave(`/actors/${personId}?tab=contract`, formData, (state) => renewContract(state, personId, { commission, years, exclusive, exitClause }));
});

export const releaseAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  await withSave("/roster", formData, (state) => releaseClient(state, personId));
});

export const meetingAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const intent = String(formData.get("intent") || "decline");
  const action = intent === "accept" || intent === "counter" ? intent : "decline";
  const catalog = await getCatalog();
  const terms = {
    commission: number(formData, "commission", 10, 5, 20),
    termYears: Math.round(number(formData, "years", 2, 1, 5)),
    exclusive: formData.get("exclusive") === "yes",
    exitClause: formData.get("exitClause") === "yes",
  };
  await withSave(`/meetings/${id}`, formData, (state) => respondApproach(state, catalog, id, action, terms));
});

export const acceptOfferAction = nav(async (formData: FormData) => {
  const id = String(formData.get("offerId") || "");
  const confirm = formData.get("confirm") === "yes";
  await withSave(safePath(formData.get("back"), `/offers?offer=${id}`), formData, (state) => acceptOffer(state, id, confirm));
});

export const declineOfferAction = nav(async (formData: FormData) => {
  const id = String(formData.get("offerId") || "");
  await withSave(safePath(formData.get("back"), `/offers?offer=${id}`), formData, (state) => declineOffer(state, id));
});

export const dismissDecisionAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const back = String(formData.get("back") || "/dashboard");
  await withSave(back, formData, (state) => dismissDecision(state, id));
});

export const counterOfferAction = nav(async (formData: FormData) => {
  const id = String(formData.get("offerId") || "");
  const confirm = formData.get("confirm") === "yes";
  const fee = optionalNumber(formData, "fee", 0, 1_000_000_000);
  const billing = optionalNumber(formData, "billing", 1, 12);
  const backend = optionalNumber(formData, "backend", 0, 25);
  const dateShiftWeeks = number(formData, "dateShift", 0, -52, 52);
  const perk = String(formData.get("perk") || "") || null;
  await withSave(`/offers?offer=${id}`, formData, (state) => counterOffer(state, id, { fee, billing, backend, dateShiftWeeks, perk }, confirm));
});

export const eventAction = nav(async (formData: FormData) => {
  const id = String(formData.get("eventId") || "");
  const choice = String(formData.get("choice") || "");
  const catalog = await getCatalog();
  await withSave("/dashboard", formData, (state) => resolveEvent(state, id, choice, catalog));
});

export const staffAction = nav(async (formData: FormData) => {
  const role = oneOf<StaffRole>(formData, "role", ["junior_agent", "scout", "publicist", "lawyer"], "junior_agent");
  await withSave("/agency", formData, (state) => hireOrUpgrade(state, role));
});

export const brandAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const accept = formData.get("accept") === "yes";
  await withSave("/agency", formData, (state) => resolveBrand(state, id, accept));
});

export const campaignAction = nav(async (formData: FormData) => {
  const projectId = String(formData.get("projectId") || "");
  const amount = number(formData, "amount", 0, 0, 1_000_000_000);
  await withSave(`/projects/${projectId}`, formData, (state) => fundCampaign(state, projectId, amount));
});

export const closeNightAction = nav(async (formData: FormData) => {
  const ceremonyId = String(formData.get("ceremonyId") || "");
  const year = Number(formData.get("year"));
  await withSave("/dashboard", formData, (state) => ({ state, ok: true, message: closeNight(state, ceremonyId, year) }));
});

export const festivalAction = nav(async (formData: FormData) => {
  const projectId = String(formData.get("projectId") || "");
  const festivalId = String(formData.get("festivalId") || "");
  const festival = String(formData.get("festival") || "");
  const week = Math.round(number(formData, "week", 1, 1, 52));
  await withSave(`/projects/${projectId}`, formData, (state) => submitFestival(state, projectId, festivalId, festival, week));
});

export const readInboxAction = nav(async (formData: FormData) => {
  await withSave("/dashboard", formData, (state) => {
    markInformationalRead(state);
    return { state, ok: true, message: "Notes marked read." };
  });
});


export const saveNowAction = nav(async (formData: FormData) => {
  const back = String(formData.get("back") || "/dashboard");
  await withSave(back, formData, (state) => {
    state.lastAutosave = { ...state.date };
    return { state, ok: true, message: "" };
  });
});

export const developAction = nav(async (formData: FormData) => {
  const genre = String(formData.get("genre") || "Drama");
  const tier = oneOf(formData, "tier", ["micro-indie", "indie", "mid", "studio", "tentpole"] as const, "micro-indie");
  const shootInWeeks = Math.round(number(formData, "shootInWeeks", 10, 1, 104));
  const shootWeeks = Math.round(number(formData, "shootWeeks", 5, 1, 52));
  await withSave("/productions/new", formData, (state) => developProduction(state, genre, tier, shootInWeeks, shootWeeks));
});

export const conceptAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const index = Number(formData.get("index") || 0);
  await withSave(`/productions/${id}`, formData, (state) => chooseConcept(state, id, index));
});

export const abandonAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  await withSave(`/productions/${id}`, formData, (state) => abandonProduction(state, id));
});

export const directorAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const directorId = Number(formData.get("directorId"));
  const catalog = await getCatalog();
  await withSave(`/productions/${id}`, formData, (state) => attachDirector(state, catalog, id, directorId));
});

export const castAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const personId = Number(formData.get("personId"));
  const role = oneOf(formData, "role", ["Lead", "Co-lead", "Supporting"] as const, "Lead");
  const fee = number(formData, "fee", 0, 0, 1_000_000_000);
  const catalog = await getCatalog();
  await withSave(`/productions/${id}`, formData, (state) => attachCast(state, catalog, id, personId, role, fee));
});

export const rewriteAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") ?? "");
  await withSave(`/productions/${id}`, formData, (state) => rewriteScript(state, id));
});

export const releasePlanAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") ?? "");
  const push = formData.get("push") ? oneOf(formData, "push", ["lean", "standard", "event"] as const, "standard") : undefined;
  const slot = formData.get("slot") ? oneOf(formData, "slot", ["asap", "summer", "halloween", "holidays"] as const, "asap") : undefined;
  await withSave(`/productions/${id}`, formData, (state) => setReleasePlan(state, id, { push, slot }));
});

export const sequelAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") ?? "");
  const tier = oneOf(formData, "tier", ["micro-indie", "indie", "mid", "studio", "tentpole"] as const, "micro-indie");
  const catalog = await getCatalog();
  await withSave(`/productions/${id}`, formData, (state) => startSequel(state, catalog, id, tier));
});

export const fillCastAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") ?? "");
  const catalog = await getCatalog();
  await withSave(`/productions/${id}`, formData, (state) => fillCast(state, catalog, id));
});

export const removeCastAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") ?? "");
  const personId = Number(formData.get("personId"));
  await withSave(`/productions/${id}`, formData, (state) => removeCast(state, id, personId));
});

export const shootDatesAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id"));
  const start = number(formData, "start", 0, 0, 1_000_000);
  const weeks = optionalNumber(formData, "weeks", 3, 18);
  await withSave(`/productions/${id}`, formData, (state) => setShootDates(state, id, start, weeks));
});

export const financeAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const plan = oneOf(formData, "plan", ["cash", "loan", "investors", "studio", "partner"] as const, "cash");
  await withSave(`/productions/${id}`, formData, (state) => financeProduction(state, id, plan));
});

export const marketingAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const amount = number(formData, "amount", 0, 0, 1_000_000_000);
  await withSave(`/productions/${id}`, formData, (state) => setMarketing(state, id, amount));
});

export const distributeAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const mode = String(formData.get("mode") || "theatrical") === "sale" ? "sale" : "theatrical";
  await withSave(`/productions/${id}`, formData, (state) => chooseDistribution(state, id, mode));
});

export const libraryAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  await withSave("/finance", formData, (state) => sellLibrary(state, id));
});

export const emergencyLoanAction = nav(async (formData: FormData) => {
  await withSave("/finance", formData, (state) => takeEmergencyLoan(state));
});

export const upgradeAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const satellite = String(formData.get("satellite") || "");
  await withSave("/office", formData, (state) => ({ state, ...buyUpgrade(state, id, satellite || undefined) }));
});

export const officeTierAction = nav(async (formData: FormData) => {
  await withSave("/office", formData, (state) => ({ state, ...raiseOfficeTier(state) }));
});

export const relocateAction = nav(async (formData: FormData) => {
  const cityId = String(formData.get("cityId") || "");
  await withSave("/office", formData, (state) => ({ state, ...relocateAgency(state, cityId) }));
});

export const satelliteAction = nav(async (formData: FormData) => {
  const cityId = String(formData.get("cityId") || "");
  await withSave("/office", formData, (state) => ({ state, ...openSatellite(state, cityId) }));
});

export const hireAgentAction = nav(async (formData: FormData) => {
  await withSave("/agents", formData, (state) => ({ state, ...hireAgent(state) }));
});

export const agentSettingsAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const autonomy = oneOf<Autonomy | "">(formData, "autonomy", ["full", "threshold", "important"], "");
  const tier = oneOf<AgentTierName | "">(formData, "tier", ["Junior", "Agent", "Senior", "Partner"], "");
  const feeThreshold = number(formData, "feeThreshold", 0, 0, 1_000_000_000);
  const scouting = formData.has("scoutingField") ? formData.get("scouting") === "on" : undefined;
  await withSave("/agents", formData, (state) => ({ state, ...setAgent(state, id, { autonomy: autonomy || undefined, tier: tier || undefined, feeThreshold: feeThreshold || undefined, scouting }) }));
});

export const setGuideAction = nav(async (formData: FormData) => {
  const hidden = formData.get("hidden") === "1";
  await withSave("/dashboard", formData, (state) => {
    state.guideHidden = hidden;
    return { state, ok: true, message: hidden ? "Guide hidden. You can bring it back from the bottom of the Desk." : "Guide is back." };
  });
});

export const approveProposalAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const catalog = await getCatalog();
  await withSave("/agents", formData, (state) => approveProposal(state, livingCatalog(state, catalog), id));
});

export const declineProposalAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  await withSave("/agents", formData, (state) => declineProposal(state, id));
});

export const raiseAgentAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  await withSave("/agents", formData, (state) => ({ state, ...raiseAgent(state, id) }));
});

export const fireAgentAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  await withSave("/agents", formData, (state) => ({ state, ...fireAgent(state, id) }));
});

export const assignAgentAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  const agentId = String(formData.get("agentId") || "");
  const back = String(formData.get("back") || "/agents");
  await withSave(back, formData, (state) => ({ state, ...assignAgent(state, personId, agentId) }));
});

export const hirePublicistAction = nav(async (formData: FormData) => {
  const kind = oneOf<PublicistKind>(formData, "kind", ["General", "Digital", "Social"], "General");
  await withSave("/publicists", formData, (state) => ({ state, ...hirePublicist(state, kind) }));
});

export const assignPublicistAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const personId = Number(formData.get("personId") || 0);
  await withSave("/publicists", formData, (state) => ({ state, ...assignPublicist(state, id, personId || null) }));
});

export const publicityAction = nav(async (formData: FormData) => {
  const kind = oneOf<CampaignKind>(formData, "kind", ["press", "charity", "interviews", "social", "brand", "crisis", "fyc"], "press");
  const personId = Number(formData.get("personId"));
  const projectId = String(formData.get("projectId") || "");
  await withSave("/publicists", formData, (state) => ({ state, ...launchCampaign(state, kind, personId, projectId || undefined) }));
});

export const hireExecAction = nav(async (formData: FormData) => {
  const role = oneOf<ExecRole>(formData, "role", ["CFO", "COO", "CPO", "CCO", "CMO", "GC"], "CFO");
  await withSave("/executives", formData, (state) => ({ state, ...hireExecutive(state, role) }));
});

export const execLimitsAction = nav(async (formData: FormData) => {
  const budget = number(formData, "budget", 0, 0, 1_000_000_000);
  const risk = number(formData, "risk", 40, 0, 100);
  await withSave("/executives", formData, (state) => {
    setExecLimits(state, budget, risk);
    return { state, ok: true, message: "Delegation limits updated." };
  });
});

export const talkPitchAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  const showId = String(formData.get("showId") || "");
  const projectId = String(formData.get("projectId") || "");
  await withSave("/talk", formData, (state) => ({ state, ...pitchTalk(state, personId, showId, projectId || undefined) }));
});

export const talkResolveAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const accept = formData.get("accept") === "yes";
  await withSave("/talk", formData, (state) => ({ state, ...resolveTalk(state, id, accept) }));
});

export const whatsNewAction = nav(async (formData: FormData) => {
  await withSave("/dashboard", formData, (state) => {
    dismissWhatsNew(state);
    return { state, ok: true, message: "" };
  });
});

/** The shortlist lives in a cookie, so starring someone never touches the save. */
export const scoutAction = nav(async (formData: FormData) => {
  const place = String(formData.get("place") || "");
  await withSave("/scouts", formData, (state) => sendScout(state, place));
});

export const pitchAction = nav(async (formData: FormData) => {
  const callId = String(formData.get("callId") || "");
  const personId = Number(formData.get("personId"));
  const catalog = await getCatalog();
  await withSave("/pitch", formData, (state) => pitchRole(state, livingCatalog(state, catalog), callId, personId));
});

export const packageAction = nav(async (formData: FormData) => {
  const offerId = String(formData.get("offerId") || "");
  const directorId = Number(formData.get("directorId"));
  await withSave(`/offers?offer=${offerId}`, formData, (state) => packageOffer(state, offerId, directorId));
});

export const setFocusAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  const focus = Number(formData.get("focus"));
  await withSave(`/actors/${personId}`, formData, (state) => setFocus(state, personId, focus));
});

export const startBreakAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  const weeks = Number(formData.get("weeks"));
  await withSave(`/actors/${personId}`, formData, (state) => startBreak(state, personId, weeks));
});

export const endBreakAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  await withSave(`/actors/${personId}`, formData, (state) => endBreak(state, personId));
});

export const signWriterAction = nav(async (formData: FormData) => {
  const writerId = Number(formData.get("writerId"));
  const commission = number(formData, "commission", 10, 5, 20);
  const years = Math.round(number(formData, "years", 2, 1, 5));
  await withSave(`/writers/${writerId}`, formData, (state) => signWriter(state, writerId, { commission, years }));
});

export const releaseWriterAction = nav(async (formData: FormData) => {
  const writerId = Number(formData.get("writerId"));
  await withSave("/writers", formData, (state) => releaseWriter(state, writerId));
});

export const goalAction = nav(async (formData: FormData) => {
  const personId = Number(formData.get("personId"));
  const kind = oneOf(formData, "kind", ["awards", "box_office", "prestige", "tv", "franchise"] as const, "prestige");
  await withSave(`/actors/${personId}`, formData, (state) => setGoal(state, personId, kind));
});

export const aftermarketAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const kind = oneOf(formData, "kind", ["home_video", "licence", "tv"] as const, "home_video") as AftermarketKind;
  const optionId = String(formData.get("option") || "");
  await withSave(`/productions/${id}`, formData, (state) => sellAftermarket(state, id, kind, optionId));
});

// ---- Your own TV shows ----

const SHOW_FORMATS = ["ongoing_drama", "sitcom", "streaming", "limited"] as const;
const SHOW_TIERS = ["low", "standard", "prestige", "event"] as const;

export const showDevelopAction = nav(async (formData: FormData) => {
  const genre = String(formData.get("genre") || "Drama");
  const format = oneOf(formData, "format", SHOW_FORMATS, "ongoing_drama");
  const tier = oneOf(formData, "tier", SHOW_TIERS, "standard");
  await withSave("/shows", formData, (state) => developShow(state, genre, format, tier));
});

export const showConceptAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const index = Number(formData.get("index") || 0);
  await withSave(`/shows/${id}`, formData, (state) => chooseShowConcept(state, id, index));
});

export const showCastAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const personId = Number(formData.get("personId"));
  const role = oneOf(formData, "role", ["Lead", "Series Regular"] as const, "Series Regular");
  const seasons = Math.round(number(formData, "seasons", 3, 1, 7));
  await withSave(`/shows/${id}`, formData, (state) => castShow(state, id, personId, role, seasons));
});

export const showUncastAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const personId = Number(formData.get("personId"));
  await withSave(`/shows/${id}`, formData, (state) => uncastShow(state, id, personId));
});

export const showPilotAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const weeks = Math.round(number(formData, "weeks", 6, 3, 40));
  await withSave(`/shows/${id}`, formData, (state) => shootPilot(state, id, weeks));
});

export const showAcceptAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const bid = Number(formData.get("bid") || 0);
  const weeks = Math.round(number(formData, "weeks", 8, 6, 40));
  const catalog = await getCatalog();
  await withSave(`/shows/${id}`, formData, (state) => acceptBid(state, catalog, id, bid, weeks));
});

export const showAbandonAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  await withSave("/shows", formData, (state) => abandonShow(state, id));
});

export const showSellAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const offer = String(formData.get("offer") || "");
  await withSave(`/shows/${id}`, formData, (state) => sellLibraryRights(state, id, offer));
});

export const showAddCastAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const personId = Number(formData.get("personId"));
  const role = oneOf(formData, "role", ["Lead", "Series Regular"] as const, "Series Regular");
  const seasons = Math.round(number(formData, "seasons", 3, 1, 7));
  await withSave(`/shows/${id}`, formData, (state) => addShowCast(state, id, personId, role, seasons));
});

export const showDropCastAction = nav(async (formData: FormData) => {
  const id = String(formData.get("id") || "");
  const personId = Number(formData.get("personId"));
  await withSave(`/shows/${id}`, formData, (state) => dropShowCast(state, id, personId));
});
