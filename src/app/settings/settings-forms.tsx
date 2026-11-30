"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  acceptInvitation,
  addLocation,
  changeMember,
  createInvitation,
  revokeInvitation,
  setSignupsEnabled,
  type SettingsState,
} from "./actions";

const input = "rounded-xl border border-border bg-surface px-3 py-2 text-sm";
const button =
  "rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
function Feedback({ state }: { state: SettingsState }) {
  return state.message ? (
    <div
      aria-live="polite"
      className={`mt-3 text-sm ${state.error ? "text-danger" : "text-success"}`}
    >
      <p>{state.message}</p>
      {state.code ? (
        <code className="mt-2 block select-all break-all rounded-lg bg-accent-soft p-3 text-foreground">
          {state.code}
        </code>
      ) : null}
    </div>
  ) : null;
}
export function InvitationForm() {
  const [state, action, pending] = useActionState(
    createInvitation,
    {} as SettingsState,
  );
  return (
    <form action={action}>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Recipient email"
          className={input}
          name="email"
          placeholder="teammate@example.com"
          required
          type="email"
        />
        <select aria-label="Invitation role" className={input} name="role">
          <option value="bartender">Bartender</option>
          <option value="manager">Manager</option>
        </select>
        <button className={button} disabled={pending}>
          Create invitation
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
export function AcceptInvitationForm() {
  const [state, action, pending] = useActionState(
    acceptInvitation,
    {} as SettingsState,
  );
  return (
    <form action={action}>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Invitation code"
          className={`${input} min-w-64 flex-1`}
          name="code"
          placeholder="Invitation code"
          required
        />
        <button className={button} disabled={pending}>
          Join workspace
        </button>
      </div>
      <Feedback state={state} />
      {state.message && !state.error ? (
        <Link className="mt-2 block text-sm underline" href="/dashboard">
          Open dashboard
        </Link>
      ) : null}
    </form>
  );
}
export function LocationForm() {
  const [state, action, pending] = useActionState(
    addLocation,
    {} as SettingsState,
  );
  return (
    <form action={action}>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Location name"
          className={input}
          name="name"
          placeholder="Uptown Bar"
          required
        />
        <input
          aria-label="Location timezone"
          className={input}
          defaultValue="America/Chicago"
          name="timezone"
          placeholder="America/Chicago"
          required
        />
        <button className={button} disabled={pending}>
          Add location
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
export function MemberForm({ userId, role }: { userId: string; role: string }) {
  const [state, action, pending] = useActionState(
    changeMember,
    {} as SettingsState,
  );
  return (
    <form action={action}>
      <input name="userId" type="hidden" value={userId} />
      <div className="flex gap-2">
        <select
          aria-label="Member role"
          className={input}
          defaultValue={role}
          name="role"
        >
          <option value="owner">Owner</option>
          <option value="manager">Manager</option>
          <option value="bartender">Bartender</option>
          <option value="remove">Remove member</option>
        </select>
        <button className={button} disabled={pending}>
          Save role
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
export function RevokeInvitationForm({ invitationId }: { invitationId: string }) {
  const [state, action, pending] = useActionState(
    revokeInvitation,
    {} as SettingsState,
  );
  return (
    <form action={action}>
      <input name="invitationId" type="hidden" value={invitationId} />
      <button
        className="rounded-xl border border-border px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
        disabled={pending}
      >
        Revoke
      </button>
      <Feedback state={state} />
    </form>
  );
}
export function SignupAccessForm({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState(
    setSignupsEnabled,
    {} as SettingsState,
  );
  return (
    <form action={action}>
      <input name="enabled" type="hidden" value={String(!enabled)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          Sign-ups are{" "}
          <strong>{enabled ? "open to anyone" : "invitation-only"}</strong>
        </p>
        <button
          aria-pressed={enabled}
          className={button}
          disabled={pending}
        >
          {enabled ? "Close sign-ups" : "Open sign-ups"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}
