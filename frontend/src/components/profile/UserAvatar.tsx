import { useEffect, useState } from "react";

type UserAvatarProps = {
    username: string;
    avatarUrl: string | null;
    size?: string;
}

export function UserAvatar({
    username,
    avatarUrl,
    size = "h-12 w-12",
}: UserAvatarProps) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const [image, setImage] = useState<{
        avatarUrl: string;
        src: string;
    } | null>(null);

    useEffect(() => {
        if (!avatarUrl) return;

        const controller = new AbortController();
        let active = true;
        let objectUrl: string | null = null;

        void fetch(avatarUrl, {
            cache: "no-store",
            credentials: "include",
            signal: controller.signal,
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`Avatar request failed: ${response.status}`);
                }
                return response.blob();
            })
            .then((blob) => {
                const src = URL.createObjectURL(blob);
                if (!active) {
                    URL.revokeObjectURL(src);
                    return;
                }
                objectUrl = src;
                setImage({ avatarUrl, src });
            })
            .catch(() => {
                if (active) setFailedUrl(avatarUrl);
            });

        return () => {
            active = false;
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [avatarUrl]);

    const src = image?.avatarUrl === avatarUrl ? image.src : null;

    return (
        <div
        className={`${size} flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted`}
        >
        {src && avatarUrl !== failedUrl ? (
            <img
            src={src}
            alt={`${username}'s avatar`}
            className="h-full w-full object-cover"
            onError={() => setFailedUrl(avatarUrl)}
            />
        ) : (
            <span className="font-semibold uppercase">
            {username.charAt(0)}
            </span>
        )}
        </div>
    );
}