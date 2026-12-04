import {
  Images,
  KeyRound,
  MailPlus,
  MapPin,
  Palette,
  Ruler,
  UserRound,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { WorkspaceNav } from "@/components/workspace-nav";
import { requireWorkspace } from "@/data/workspace";
import { getCurrentTheme } from "@/data/theme";
import { getVolumeUnit } from "@/data/volume-unit";
import { getAllPhotoCredits } from "@/lib/catalog-images";
import { ThemeForm } from "./theme-form";
import {
  AcceptInvitationForm,
  InvitationForm,
  LocationForm,
  MemberForm,
  MemberNameForm,
  ProfileForm,
  RevokeInvitationForm,
  SignupAccessForm,
  VolumeUnitForm,
} from "./settings-forms";

export default async function SettingsPage() {
  const { supabase, membership, locations, userId, email } =
    await requireWorkspace();
  const { data: members, error } = await supabase.rpc("team_members", {
    target_organization_id: membership.organization_id,
  });
  if (error) throw new Error("Unable to load team members.");
  const owner = membership.role === "owner";
  // RLS limits invitations to owners; skip the query for other roles.
  const { data: invitations, error: invitationsError } = owner
    ? await supabase
        .from("organization_invitations")
        .select("id, email, role, expires_at")
        .eq("organization_id", membership.organization_id)
        .is("accepted_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
    : { data: [], error: null };
  if (invitationsError) throw new Error("Unable to load invitations.");
  const currentTheme = await getCurrentTheme();
  const volumeUnit = await getVolumeUnit();
  const [adminResult, signupsResult] = await Promise.all([
    supabase.rpc("is_instance_admin"),
    supabase.rpc("signups_enabled"),
  ]);
  if (adminResult.error || signupsResult.error)
    throw new Error("Unable to load sign-up settings.");
  const instanceAdmin = adminResult.data === true;
  const [{ data: profile }, { data: ownMembership }] = await Promise.all([
    supabase
      .from("user_preferences")
      .select("display_name")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("organization_members")
      .select("display_name")
      .eq("organization_id", membership.organization_id)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  return (
    <main className="min-h-screen bg-background">
      <WorkspaceNav />
      <PageHeader title="Settings" role={membership.role} />
      <div className="mx-auto max-w-5xl space-y-6 px-6 py-8">
        <h1 className="text-3xl font-semibold">Workspace settings</h1>
        <section className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="flex items-center gap-2.5 font-semibold">
            <Ruler className="shrink-0 text-secondary" size={18} />
            Units
          </h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">
            Recipes, stock and every other volume are shown in this unit, with
            the other unit in parentheses. You can also switch from the top bar.
          </p>
          <VolumeUnitForm current={volumeUnit} />
        </section>
        <section className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="flex items-center gap-2.5 font-semibold">
            <UserRound className="shrink-0 text-secondary" size={18} />
            Your profile
          </h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">
            This only changes how you are shown to your team.
          </p>
          <ProfileForm
            displayName={profile?.display_name ?? null}
            email={email ?? null}
            workspaceName={ownMembership?.display_name ?? null}
          />
        </section>
        <section
          className="rounded-2xl border border-border bg-surface p-6"
          aria-labelledby="appearance-heading"
        >
          <h2
            id="appearance-heading"
            className="flex items-center gap-2.5 font-semibold"
          >
            <Palette className="shrink-0 text-secondary" size={18} />
            Appearance
          </h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">
            Your theme follows your account across devices and workspaces.
          </p>
          <ThemeForm currentTheme={currentTheme} />
        </section>
        <section className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="flex items-center gap-2.5 mb-4 font-semibold">
            <Users className="shrink-0 text-secondary" size={18} />
            Team members
          </h2>
          <div className="divide-y divide-border-subtle">
            {members?.map((member) => (
              <div
                className="flex flex-wrap items-center justify-between gap-3 py-4"
                key={member.user_id}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm">
                    {member.display_name ?? member.email}
                  </p>
                  {member.display_name ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {member.email}
                    </p>
                  ) : null}
                </div>
                {owner ? (
                  <div className="flex flex-wrap items-start gap-3">
                    <MemberNameForm
                      name={member.display_name}
                      userId={member.user_id}
                    />
                    <MemberForm role={member.role} userId={member.user_id} />
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">
                    {member.role}
                  </span>
                )}
              </div>
            ))}
          </div>
          {owner ? (
            <div className="mt-6">
              <h3 className="mb-3 text-sm font-semibold">Invite a teammate</h3>
              <InvitationForm />
              {invitations?.length ? (
                <div className="mt-6">
                  <h3 className="mb-3 text-sm font-semibold">
                    Pending invitations
                  </h3>
                  <div className="divide-y divide-border-subtle">
                    {invitations.map((invitation) => (
                      <div
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                        key={invitation.id}
                      >
                        <p className="text-sm">
                          {invitation.email}{" "}
                          <span className="text-muted-foreground">
                            · {invitation.role} · expires{" "}
                            {new Date(
                              invitation.expires_at,
                            ).toLocaleDateString()}
                          </span>
                        </p>
                        <RevokeInvitationForm invitationId={invitation.id} />
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
        {instanceAdmin ? (
          <section className="rounded-2xl border border-border bg-surface p-6">
            <h2 className="flex items-center gap-2.5 font-semibold">
              <KeyRound className="shrink-0 text-secondary" size={18} />
              Account access
            </h2>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">
              When sign-ups are closed, nobody can create an account unless you
              have invited their email address above. Your own account and
              existing members are not affected.
            </p>
            <SignupAccessForm enabled={signupsResult.data === true} />
          </section>
        ) : null}
        <section className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="flex items-center gap-2.5 mb-4 font-semibold">
            <MapPin className="shrink-0 text-secondary" size={18} />
            Locations
          </h2>
          <ul className="mb-5 space-y-2 text-sm">
            {locations.map((location) => (
              <li key={location.id}>
                {location.name}{" "}
                <span className="text-muted-foreground">
                  · {location.timezone}
                </span>
              </li>
            ))}
          </ul>
          {owner ? <LocationForm /> : null}
        </section>
        <section className="rounded-2xl border border-border bg-surface p-6">
          <details>
            <summary className="flex cursor-pointer items-center gap-2.5 font-semibold">
              <Images className="shrink-0 text-secondary" size={18} />
              Photo credits ({getAllPhotoCredits().length})
            </summary>
            <p className="mb-3 mt-2 text-sm text-muted-foreground">
              The bundled cocktail and ingredient photos come from Wikimedia
              Commons and are resized or cropped for display.
            </p>
            <ul className="space-y-1.5 text-sm">
              {getAllPhotoCredits().map((credit) => (
                <li key={credit.name}>
                  <span className="font-medium">{credit.name}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {credit.author} ·{" "}
                  </span>
                  {credit.licenseUrl ? (
                    <a
                      className="underline"
                      href={credit.licenseUrl}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {credit.license}
                    </a>
                  ) : (
                    <span>{credit.license}</span>
                  )}
                  <span className="text-muted-foreground"> · </span>
                  <a
                    className="underline"
                    href={credit.source}
                    rel="noreferrer"
                    target="_blank"
                  >
                    source
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </section>
        <section className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="flex items-center gap-2.5 mb-4 font-semibold">
            <MailPlus className="shrink-0 text-secondary" size={18} />
            Accept a workspace invitation
          </h2>
          <AcceptInvitationForm />
        </section>
      </div>
    </main>
  );
}
