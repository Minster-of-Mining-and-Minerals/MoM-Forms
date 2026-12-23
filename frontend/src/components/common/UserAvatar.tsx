"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getFileUrl } from "@/utils/fileUrl";
import { cn } from "@/lib/utils";

/** "Abebe Kebede" → "AK" (the first letters of the first two words). */
export const initialsOf = (name?: string | null) =>
  (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

/** A person's profile photo (uploaded on their Profile page), or their initials when there is none. Decorative: the name is always shown next to it. */
export function UserAvatar({ name, photoPath, className, textClassName }: { name?: string | null; photoPath?: string | null; className?: string; textClassName?: string }) {
  return (
    <Avatar className={cn("h-8 w-8", className)}>
      {photoPath && <AvatarImage src={getFileUrl(photoPath)} alt="" className="object-cover" />}
      <AvatarFallback className={cn("bg-primary/10 font-semibold text-primary", textClassName)} aria-hidden>
        {initialsOf(name)}
      </AvatarFallback>
    </Avatar>
  );
}
