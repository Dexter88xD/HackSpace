import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { getMe } from "@/api/auth";
import { getPublicProfile } from "@/api/users";
import FriendshipButton from "@/components/friends/FriendshipButton";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { UserRoundX, AlertCircle } from "lucide-react";

import axios from "axios";
import { getFriends } from "@/api/friends";
import PresenceIndicator from "@/components/profile/PresenceIndicator";
import PageState from "@/components/PageState";
import type { PresenceStatus } from "@/types/profile";

function ProfileNotFound({
  invalidId = false,
  returnTo = "/friends",
}: {
  invalidId?: boolean;
  returnTo?: string;
}) {
  return (
    <PageState
      icon={UserRoundX}
      title={invalidId ? "Invalid profile link" : "User not found"}
      description={
        invalidId
          ? "The profile link contains an invalid user ID."
          : "We couldn't find this user. The account may not exist, or the link may be incorrect."
      }
      backTo={returnTo}
      backLabel={
        returnTo === "/friends" ? "Back to Friends" : "Back to Hackathon"
      }
    />
  );
}

export default function UserProfile() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const from = searchParams.get("returnTo");
  const returnTo =
    from &&
    /^\/hackathons\/\d+(?:\/team)?(?:\?directory=(?:participants|teams))?$/.test(
      from,
    )
      ? from
      : "/friends";
  const userId = Number(id);

  const validId = Number.isSafeInteger(userId) && userId > 0;

  const userQuery = useQuery({
    queryKey: ["users", "public", userId],
    queryFn: () => getPublicProfile(userId),
    enabled: validId,
    retry: false,
  });

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    enabled: validId,
    retry: false,
  });

  const friendsQuery = useQuery({
    queryKey: ["friends", "list"],
    queryFn: getFriends,
    enabled: validId,
  });

  if (!validId) {
    return <ProfileNotFound invalidId returnTo={returnTo} />;
  }

  if (userQuery.isPending || meQuery.isPending) {
    return <p className="p-6">Loading profile...</p>;
  }

  if (
    userQuery.isError &&
    axios.isAxiosError(userQuery.error) &&
    userQuery.error.response?.status === 404
  ) {
    return <ProfileNotFound returnTo={returnTo} />;
  }

  if (userQuery.isError) {
    return (
      <PageState
        icon={AlertCircle}
        title="Unable to load profile"
        description="Something went wrong while loading this user's profile. Please try again."
        backTo={returnTo}
        backLabel={
          returnTo === "/friends" ? "Back to Friends" : "Back to Hackathon"
        }
        onRetry={() => void userQuery.refetch()}
      />
    );
  }

  if (meQuery.isError) {
    return (
      <PageState
        icon={AlertCircle}
        title="Unable to load your account"
        description="Something went wrong while loading your account. Please try again."
        backTo="/"
        backLabel="Back to Home"
        onRetry={() => void meQuery.refetch()}
      />
    );
  }

  const user = userQuery.data;
  const isOwnProfile = meQuery.data.id === user.id;

  const friend = friendsQuery.data?.find((f) => f.user.id === user.id);

  const status: PresenceStatus =
    typeof friend?.isOnline !== "boolean"
      ? "unknown"
      : friend.isOnline
        ? "online"
        : "offline";
  return (
    <div className="mx-auto max-w-2xl p-6">
      <Link
        to={returnTo}
        className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:underline"
      >
        {returnTo === "/friends" ? "← Back to Friends" : "← Back to Hackathon"}
      </Link>

      <div className="space-y-6 rounded-xl border p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <UserAvatar
              username={user.username}
              avatarUrl={user.avatarUrl}
              size="h-20 w-20"
            />

            <div>
              <h1 className="text-2xl font-bold">{user.fullName}</h1>

              <p className="text-muted-foreground">@{user.username}</p>
              {/* Presence indicator placement, if public profile presence is reintroduced. */}
              <PresenceIndicator status={status} />
            </div>
          </div>

          {isOwnProfile ? (
            <Link
              to="/profile"
              className="inline-flex h-9 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
            >
              My Profile
            </Link>
          ) : (
            <FriendshipButton userId={user.id} />
          )}
        </div>

        <div className="space-y-2">
          <h2 className="font-semibold">About</h2>
          <p className="text-sm text-muted-foreground">
            {user.bio || "No bio provided."}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h2 className="font-semibold">Major</h2>
            <p className="text-sm text-muted-foreground">
              {user.major || "Not specified"}
            </p>
          </div>

          <div>
            <h2 className="font-semibold">Organization</h2>
            <p className="text-sm text-muted-foreground">
              {user.organizationName || "Not specified"}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="font-semibold">Skills</h2>

          {user.skills.length > 0 ? (
            <ul aria-label="Profile skills" className="flex flex-wrap gap-2">
              {user.skills.map((skill) => (
                <li
                  key={skill}
                  className="max-w-full break-words rounded-lg bg-secondary px-2.5 py-1 text-sm text-secondary-foreground"
                >
                  {skill}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No skills added yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
