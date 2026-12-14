"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { agentSettingsAction, approveProposalAction, declineProposalAction, assignAgentAction, fireAgentAction, hireAgentAction, raiseAgentAction } from "@/lib/local/actions";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { money } from "@/lib/format";
import { Pill } from "@/components/ui";
import { PARTNER_YEARS, proposalLine } from "@/engine";
import { useQuery, useActive } from "@/lib/local/provider";

export default function AgentsPage() {
  const query = useQuery() as { notice?: string; error?: string };
  const active = useActive();
  if (!active) redirect("/");
  const { state } = active;
  const clients = state.clients.filter((client) => client.agency === "player");
  return (
    <main>
      <PageHeader title="Agents" lede="An agent reads each offer for their clients: takes the ones that suit, turns down the poor ones and pushes film fees up. What they did, and why, is listed under Agent activity.">
        <form action={hireAgentAction}><button className={buttonClass()}>Hire a junior agent · $25K</button></form>
      </PageHeader>
      {query.notice ? <p className="mb-3 bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      {clients.filter((client) => !client.agentId).length > 0 ? (
        <p className="mb-3 border-l-4 border-pop bg-alert px-3 py-2 text-sm">
          <strong>No agent: {clients.filter((client) => !client.agentId).map((client) => client.name).join(", ")}.</strong> Nobody can decide for them, so every offer and every bit of trouble for these clients comes to you. Assign them below.
        </p>
      ) : null}
      {(state.partnerProposals ?? []).length > 0 ? (
        <section className="mb-6">
          <h2 className="mb-2 font-black tracking-tight text-2xl">Waiting for your approval <Pill tone="warn">{(state.partnerProposals ?? []).length}</Pill></h2>
          <ul className="space-y-2">
            {(state.partnerProposals ?? []).map((proposal) => (
              <li key={proposal.id} id={`proposal-${proposal.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-white p-4 text-sm">
                <div>
                  <p className="font-semibold">{proposalLine(proposal)}</p>
                  <p className="text-muted">{proposal.note} Nothing happens until you say yes.</p>
                </div>
                <div className="flex gap-2">
                  <form action={approveProposalAction}><input type="hidden" name="id" value={proposal.id} /><button className={buttonClass()}>{proposal.kind === "sign" ? "Sign them" : "Renew"}, {PARTNER_YEARS} years</button></form>
                  <form action={declineProposalAction}><input type="hidden" name="id" value={proposal.id} /><button className={buttonClass("secondary")}>Pass</button></form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="space-y-4">
        {(state.agents ?? []).map((agent) => {
          const roster = clients.filter((client) => client.agentId === agent.id);
          return (
            <Card key={agent.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-black tracking-tight text-2xl">{agent.name}</h2>
                <span className="text-sm text-muted">{agent.tier} · {agent.specialty} · {agent.genre}</span>
              </div>
              <p className="mt-1 text-sm">Negotiation {agent.negotiation} · network {agent.network} · judgement {agent.judgement} · loyalty {agent.loyalty}</p>
              <p className="text-sm text-muted">Salary {money(agent.salary)} a week · workload {roster.length}/{agent.capacity} · commission tracked {money(agent.earnings)}</p>
              <p className="mt-2 text-xs text-muted">On &ldquo;Asks me about big or close calls&rdquo;, pilots, renewals, franchises, long deals and unhappy clients also come to you. A promotion raises judgement and negotiation.</p>
              <form action={agentSettingsAction} className="mt-3 flex flex-wrap gap-2 text-sm">
                <input type="hidden" name="id" value={agent.id} />
                <select name="autonomy" defaultValue={agent.autonomy} className="border border-line px-2 py-1" aria-label="Autonomy">
                  <option value="full">Decides everything</option>
                  <option value="threshold">Asks me about big or close calls</option>
                  <option value="important">Asks me about every offer</option>
                </select>
                <select name="tier" defaultValue={agent.tier} className="border border-line px-2 py-1" aria-label="Tier">
                  <option>Junior</option>
                  <option>Agent</option>
                  <option>Senior</option>
                  <option>Partner</option>
                </select>
                <label className="flex items-center gap-1">Big means a fee of $<input name="feeThreshold" type="number" defaultValue={agent.feeThreshold} className="w-32 border border-line px-2 py-1" /> or more</label>
                {agent.tier === "Partner" ? (
                  <label className="flex items-center gap-1">
                    <input type="hidden" name="scoutingField" value="1" />
                    <input name="scouting" type="checkbox" defaultChecked={agent.scouting !== false} />
                    Sends scouts, proposes signings and renewals ({PARTNER_YEARS}-year deals, your approval needed)
                  </label>
                ) : null}
                <button className={buttonClass("secondary")}>Save settings</button>
              </form>
              <div className="mt-3 flex gap-2">
                <form action={raiseAgentAction}><input type="hidden" name="id" value={agent.id} /><button className={buttonClass("secondary")}>Give a raise</button></form>
                <form action={fireAgentAction}><input type="hidden" name="id" value={agent.id} /><button className={buttonClass("danger")}>Fire</button></form>
              </div>
              <ul className="mt-3 text-sm">
                {roster.map((client) => <li key={client.personId}><Link href={`/actors/${client.personId}`} className="hover:text-accent">{client.name}</Link></li>)}
                {roster.length === 0 ? <li className="text-muted">No clients assigned.</li> : null}
              </ul>
            </Card>
          );
        })}
        {(state.agents ?? []).length === 0 ? <p className="text-sm text-muted">No agents yet. Unassigned clients stay with you.</p> : null}
      </div>
      <h2 className="mb-3 mt-8 font-black tracking-tight text-2xl">Assign the roster</h2>
      <div className="space-y-2">
        {clients.map((client) => (
          <form key={client.personId} action={assignAgentAction} className="flex flex-wrap items-center gap-2 bg-white px-3 py-2 text-sm">
            <input type="hidden" name="personId" value={client.personId} />
            <input type="hidden" name="back" value="/agents" />
            <span className="min-w-40">{client.name}</span>
            <select name="agentId" defaultValue={client.agentId ?? ""} className="border border-line px-2 py-1" aria-label={`Agent for ${client.name}`}>
              <option value="">You</option>
              {(state.agents ?? []).map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
            </select>
            <button className={buttonClass("secondary")}>Assign</button>
          </form>
        ))}
      </div>
      <h2 className="mb-3 mt-8 font-black tracking-tight text-2xl">Agent activity</h2>
      <ul className="space-y-1 text-sm">
        {(state.agentNotes ?? []).slice(0, 12).map((note, index) => <li key={index}>{note.text}</li>)}
        {(state.agentNotes ?? []).length === 0 ? <li className="text-muted">Nothing yet. Notes appear once an agent is working for you.</li> : null}
      </ul>
    </main>
  );
}
