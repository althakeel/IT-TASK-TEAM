"use client";

import type { Membership } from "@shared/types";
import { Avatar } from "@/components/ui";

export type BoardAccessRole = "member" | "manager" | "viewer";

export function BoardAccessList({
  members,
  selectedIds,
  lockedId,
  viewerIds,
  managerIds,
  onToggle,
  onRole,
}: {
  members: Membership[];
  selectedIds: string[];
  lockedId?: string;
  viewerIds?: string[];
  managerIds?: string[];
  onToggle: (userId: string) => void;
  onRole?: (userId: string, role: BoardAccessRole) => void;
}) {
  const people = members.filter((member) => member.status === "active" && member.userId);
  const selected = new Set(selectedIds.map(String));
  const viewers = new Set((viewerIds || []).map(String));
  const managers = new Set((managerIds || []).map(String));
  if (people.length === 0) {
    return <p className="text-sm text-[#5e6c84]">No invited members yet. Invite people first.</p>;
  }
  return (
    <ul className="max-h-72 overflow-y-auto rounded-xl border border-[#dfe1e6] bg-white">
      {people.map((member) => {
        const id = String(member.userId);
        const locked = id === lockedId;
        const checked = locked || selected.has(id);
        const role: BoardAccessRole = viewers.has(id) ? "viewer" : managers.has(id) ? "manager" : "member";
        return (
          <li key={member.id} className="border-b border-[#f1f2f4] last:border-b-0">
            <div className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center">
              <button
                type="button"
                disabled={locked}
                onClick={() => onToggle(id)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
              >
                <span
                  aria-hidden
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border text-sm font-bold ${
                    checked ? "border-[#0c66e4] bg-[#0c66e4] text-white" : "border-[#c1c7d0] bg-white text-transparent"
                  }`}
                >
                  ✓
                </span>
                <Avatar name={member.name || member.email} photo={member.photo} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-[#172b4d]">{member.name || member.email}</span>
                  <span className="block truncate text-xs text-[#5e6c84]">{locked ? "You" : member.email}</span>
                </span>
              </button>
              {checked && onRole && !locked ? (
                <div className="flex shrink-0 rounded-md bg-[#f1f2f4] p-0.5">
                  {(
                    [
                      ["member", "Member"],
                      ["manager", "Manager"],
                      ["viewer", "View only"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => onRole(id, value)}
                      className={`rounded px-2 py-1 text-xs font-medium ${role === value ? "bg-white text-[#172b4d] shadow-sm" : "text-[#5e6c84]"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
