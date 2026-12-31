"use client";

import { useEffect, useRef, useState } from "react";
import ImageKit from "imagekit-javascript";
import { LABEL_PRESETS, type Card, type Comment, type List, type Membership, type Role } from "@shared/types";
import { positionBetween } from "@shared/position";
import { api } from "@/lib/api";
import { fileKind } from "@/lib/board-state";
import { dueDay, dueTimestamp, dueToInput, errorMessage, formatDue, formatMinutes, formatWhen, hasDueTime, isOverdue } from "@/lib/format";
import { Avatar, cx } from "@/components/ui";
import { MentionField, MentionText, mentionIdsIn, mentionPeople } from "@/components/MentionField";

type CardDialogProps = {
  card: Card;
  lists: List[];
  members: Membership[];
  comments: Comment[];
  role: Role;
  currentUserId: string;
  trackMutation: () => string;
  forgetMutation: (id: string) => void;
  onCard: (card: Card) => void;
  onReviewed?: (card: Card) => void;
  onComments: (comments: Comment[]) => void;
  onClose: () => void;
  onCopied: (card: Card) => void;
  onDelete: (cardId: string) => void;
  canDelete: boolean;
  canReview: boolean;
  canGive: boolean;
  canManage: boolean;
  locked: boolean;
};

export function CardDialog({
  card,
  lists,
  members,
  comments,
  currentUserId,
  trackMutation,
  forgetMutation,
  onCard,
  onReviewed,
  onComments,
  onClose,
  onCopied,
  onDelete,
  canDelete,
  canReview,
  canGive,
  canManage,
  locked,
}: CardDialogProps) {
  const [doubtText, setDoubtText] = useState("");
  // Given tasks can be finalised only by the person who gave them; other tasks by the admin.
  const giverHandoff = card.handoff;
  const canFinaliseCard = giverHandoff ? giverHandoff.fromUserId === currentUserId : canReview;

  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [descriptionDraft, setDescriptionDraft] = useState<string | null>(null);
  const [suggestionsDraft, setSuggestionsDraft] = useState<string | null>(null);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [customHours, setCustomHours] = useState("");
  const [customMinutes, setCustomMinutes] = useState("");
  const [timeNote, setTimeNote] = useState("");
  const [timeBusy, setTimeBusy] = useState(false);
  const title = titleDraft ?? card.title;
  const description = descriptionDraft ?? card.description;
  const suggestions = suggestionsDraft ?? card.suggestions ?? "";
  const timeTotal = (card.timeLogs || []).reduce((sum, entry) => sum + (entry.minutes || 0), 0);
  const [checkText, setCheckText] = useState("");
  const [copyListId, setCopyListId] = useState(card.listId);
  const [copying, setCopying] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [chatText, setChatText] = useState("");
  const [chatImage, setChatImage] = useState<{ url: string; fileId: string; name: string } | null>(null);
  const [pane, setPane] = useState<"comments" | "chat">("chat");
  const [reviewing, setReviewing] = useState(false);
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [acceptDate, setAcceptDate] = useState(card.dueDate ? dueToInput(card.dueDate) : "");
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealDate, setAppealDate] = useState("");
  const [appealReason, setAppealReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteName, setDeleteName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const chatFileRef = useRef<HTMLInputElement>(null);
  const mentionOpen = useRef(false);
  const people = members.filter((member) => member.status === "active" && member.userId);
  const tagPeople = mentionPeople(members);
  const canEdit = canManage && !locked;
  const acceptedMember =
    !locked &&
    Boolean(card.handoff && card.handoff.status === "accepted" && card.assigneeIds.includes(currentUserId));
  const assignedMember = !locked && card.assigneeIds.map(String).includes(currentUserId);
  const canWork = canEdit || acceptedMember;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !mentionOpen.current) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save(patch: Record<string, unknown>, work = false) {
    const tagging = patch.assigneeIds !== undefined && canReview;
    if (locked || (!canEdit && !work && !tagging)) return null;
    const clientMutationId = trackMutation();
    try {
      const saved = await api.updateCard(card.id, { ...patch, clientMutationId });
      onCard(saved);
      setError(null);
      return saved;
    } catch (err) {
      forgetMutation(clientMutationId);
      setError(errorMessage(err));
      return null;
    }
  }

  const cover = card.attachments[0];

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-black/60 p-4 sm:p-10" onMouseDown={onClose}>
      <div
        className="mx-auto w-full max-w-4xl rounded-xl bg-[#f1f2f4] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={card.title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover.thumbnailUrl || cover.url} alt="" className="h-44 w-full rounded-t-xl object-cover" />
        ) : null}
        <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_220px]">
          <div>
            <input
              value={title}
              readOnly={!canEdit}
              onChange={(event) => setTitleDraft(event.target.value)}
              onBlur={() => {
                const next = title.trim();
                setTitleDraft(null);
                if (canEdit && next && next !== card.title) void save({ title: next });
              }}
              className={cx(
                "w-full rounded-lg bg-white px-3 py-2 text-xl font-semibold text-[#172b4d] outline-none",
                canEdit ? "border border-[#dfe1e6] focus:border-[#0c66e4]" : "border border-transparent",
              )}
            />
            <p className="mt-1 text-sm text-[#5e6c84]">
              in list <span className="font-medium text-[#172b4d]">{lists.find((list) => list.id === card.listId)?.title}</span>
              {card.createdAt ? <time dateTime={card.createdAt}> · {formatWhen(card.createdAt)}</time> : null}
              {canEdit ? (
                <span> · You can edit</span>
              ) : assignedMember && card.handoff?.status === "pending_accept" ? (
                <span> · Accept this task first</span>
              ) : assignedMember ? (
                <span> · You got this task</span>
              ) : acceptedMember ? (
                <span> · You accepted this task</span>
              ) : (
                <span> · View only</span>
              )}
            </p>

            <section className="mt-5">
              <h3 className="mb-2 text-sm font-semibold">Work notes</h3>
              <MentionField
                value={description}
                people={tagPeople}
                menuRef={mentionOpen}
                rows={4}
                readOnly={!canEdit}
                placeholder="What was done, progress, blockers... Type @ to tag a member"
                onChange={(next) => setDescriptionDraft(next)}
                onBlur={() => {
                  const next = descriptionDraft ?? card.description;
                  setDescriptionDraft(null);
                  if (canEdit && next !== card.description) void save({ description: next, mentionIds: mentionIdsIn(next, tagPeople) });
                }}
                className="w-full resize-y rounded-lg border border-[#dfe1e6] bg-white px-3 py-2 text-sm outline-none focus:border-[#0c66e4]"
              />
            </section>

            <section className="mt-5">
              <h3 className="mb-2 text-sm font-semibold">Suggestions</h3>
              <MentionField
                value={suggestions}
                people={tagPeople}
                rows={3}
                readOnly={!canEdit}
                placeholder="Ideas, feedback, or next steps... Type @ to tag a member"
                onChange={(next) => setSuggestionsDraft(next)}
                onBlur={() => {
                  const next = suggestionsDraft ?? card.suggestions ?? "";
                  setSuggestionsDraft(null);
                  if (canEdit && next !== (card.suggestions || "")) void save({ suggestions: next, mentionIds: mentionIdsIn(next, tagPeople) });
                }}
                className="w-full resize-y rounded-lg border border-[#dfe1e6] bg-white px-3 py-2 text-sm outline-none focus:border-[#0c66e4]"
              />
            </section>

            <section className="mt-5">
              <h3 className="mb-2 text-sm font-semibold">Links</h3>
              {(card.links || []).length > 0 ? (
                <ul className="mb-2 flex flex-col gap-1">
                  {(card.links || []).map((link) => (
                    <li key={link.id} className="flex items-center gap-2 rounded-md bg-white px-2 py-1.5">
                      <a href={link.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm font-medium text-[#0c66e4]">
                        {link.title || link.url}
                      </a>
                      {canEdit ? (
                        <button
                          type="button"
                          aria-label="Remove link"
                          className="text-[#5e6c84]"
                          onClick={() => void save({ links: (card.links || []).filter((item) => item.id !== link.id) })}
                        >
                          ✕
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-2 text-sm text-[#5e6c84]">Add Figma, Drive, live page, or any work link.</p>
              )}
              {canEdit ? (
                <form
                  className="flex flex-col gap-2 sm:flex-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const url = linkUrl.trim();
                    if (!url) return;
                    const title = linkTitle.trim() || url;
                    void save({
                      links: [...(card.links || []), { id: crypto.randomUUID(), title, url }],
                    }).then((saved) => {
                      if (saved) {
                        setLinkTitle("");
                        setLinkUrl("");
                      }
                    });
                  }}
                >
                  <input
                    value={linkTitle}
                    onChange={(event) => setLinkTitle(event.target.value)}
                    placeholder="Link name"
                    className="rounded-md border border-[#dfe1e6] bg-white px-3 py-2 text-sm outline-none focus:border-[#0c66e4] sm:w-40"
                  />
                  <input
                    value={linkUrl}
                    onChange={(event) => setLinkUrl(event.target.value)}
                    placeholder="https://..."
                    className="min-w-0 flex-1 rounded-md border border-[#dfe1e6] bg-white px-3 py-2 text-sm outline-none focus:border-[#0c66e4]"
                  />
                  <button type="submit" className="rounded-md bg-[#091e420f] px-3 py-2 text-sm font-medium">
                    Add link
                  </button>
                </form>
              ) : null}
            </section>

            <section className="mt-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Time worked</h3>
                <span className="text-sm font-medium text-[#172b4d]">{formatMinutes(timeTotal)}</span>
              </div>
              {canWork ? (
                <div className="rounded-lg border border-[#dfe1e6] bg-white p-3">
                  <p className="mb-2 text-xs text-[#5e6c84]">Tap a button to add time quickly.</p>
                  <div className="flex flex-wrap gap-2">
                    {[15, 30, 60, 120].map((minutes) => (
                      <button
                        key={minutes}
                        type="button"
                        disabled={timeBusy}
                        onClick={() => void addTime(minutes)}
                        className="rounded-md bg-[#091e420f] px-3 py-1.5 text-sm font-medium hover:bg-[#091e4224] disabled:opacity-40"
                      >
                        +{formatMinutes(minutes)}
                      </button>
                    ))}
                  </div>
                  <form
                    className="mt-3 flex flex-wrap items-end gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const hours = Number(customHours) || 0;
                      const mins = Number(customMinutes) || 0;
                      const total = Math.round(hours * 60 + mins);
                      if (total < 1) return;
                      void addTime(total).then((ok) => {
                        if (ok) {
                          setCustomHours("");
                          setCustomMinutes("");
                          setTimeNote("");
                        }
                      });
                    }}
                  >
                    <label className="text-xs text-[#5e6c84]">
                      Hours
                      <input
                        value={customHours}
                        onChange={(event) => setCustomHours(event.target.value.replace(/[^\d]/g, "").slice(0, 2))}
                        inputMode="numeric"
                        placeholder="0"
                        className="mt-1 block w-16 rounded-md border border-[#dfe1e6] px-2 py-1.5 text-sm outline-none focus:border-[#0c66e4]"
                      />
                    </label>
                    <label className="text-xs text-[#5e6c84]">
                      Minutes
                      <input
                        value={customMinutes}
                        onChange={(event) => setCustomMinutes(event.target.value.replace(/[^\d]/g, "").slice(0, 2))}
                        inputMode="numeric"
                        placeholder="0"
                        className="mt-1 block w-16 rounded-md border border-[#dfe1e6] px-2 py-1.5 text-sm outline-none focus:border-[#0c66e4]"
                      />
                    </label>
                    <input
                      value={timeNote}
                      onChange={(event) => setTimeNote(event.target.value)}
                      placeholder="What did you work on? (optional)"
                      className="min-w-[12rem] flex-1 rounded-md border border-[#dfe1e6] px-2 py-1.5 text-sm outline-none focus:border-[#0c66e4]"
                    />
                    <button type="submit" disabled={timeBusy} className="rounded-md bg-[#0c66e4] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40">
                      Add time
                    </button>
                  </form>
                </div>
              ) : null}
              {(card.timeLogs || []).length > 0 ? (
                <ul className="mt-2 flex flex-col gap-1">
                  {[...(card.timeLogs || [])].reverse().map((entry) => (
                    <li key={entry.id} className="flex items-start gap-2 rounded-md bg-white px-2 py-1.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-[#172b4d]">
                          {formatMinutes(entry.minutes)} · {entry.userName}
                        </p>
                        <p className="text-xs text-[#5e6c84]">
                          {formatWhen(entry.createdAt)}
                          {entry.note ? ` · ${entry.note}` : ""}
                        </p>
                      </div>
                      {canEdit && (entry.userId === currentUserId || canDelete) ? (
                        <button
                          type="button"
                          aria-label="Remove time"
                          className="text-[#5e6c84]"
                          onClick={() => {
                            setTimeBusy(true);
                            api
                              .deleteTime(card.id, entry.id)
                              .then(onCard)
                              .catch((err: unknown) => setError(errorMessage(err)))
                              .finally(() => setTimeBusy(false));
                          }}
                        >
                          ✕
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-[#5e6c84]">No time logged yet.</p>
              )}
            </section>

            {card.attachments.length > 0 ? (
              <section className="mt-5">
                <h3 className="mb-2 text-sm font-semibold">Attachments</h3>
                <div className="flex flex-col gap-2">
                  {card.attachments.map((file) => (
                    <div key={file.id} className="flex gap-3 rounded-lg bg-white p-2">
                      {file.type === "video" ? (
                        <video src={file.url} controls className="h-20 w-32 rounded bg-black object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={file.thumbnailUrl || file.url} alt="" className="h-20 w-32 rounded object-cover" />
                      )}
                      <div className="min-w-0 flex-1">
                        <a href={file.url} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium text-[#0c66e4]">
                          {file.name}
                        </a>
                        <div className="mt-1 flex flex-wrap gap-2 text-xs">
                          {card.attachments[0]?.id !== file.id ? (
                            <button
                              type="button"
                              className="text-[#44546f] hover:underline"
                              onClick={() =>
                                void save({
                                  attachments: [file, ...card.attachments.filter((item) => item.id !== file.id)],
                                })
                              }
                            >
                              Use as cover
                            </button>
                          ) : null}
                          {canDelete && !locked ? (
                          <button
                            type="button"
                            className="text-[#ae2e24] hover:underline"
                            onClick={() => {
                              const clientMutationId = trackMutation();
                              api
                                .deleteAttachment(card.id, file.id, clientMutationId)
                                .then(onCard)
                                .catch((err: unknown) => {
                                  forgetMutation(clientMutationId);
                                  setError(errorMessage(err));
                                });
                            }}
                          >
                            Delete
                          </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="mt-5">
              <h3 className="mb-2 text-sm font-semibold">Checklist</h3>
              {card.checklist.length > 0 ? (
                <ul className="mb-2 flex flex-col gap-1">
                  {card.checklist.map((item) => (
                    <li key={item.id} className="flex items-start gap-2 rounded-md bg-white px-2 py-1.5">
                      <input
                        type="checkbox"
                        checked={item.done}
                        disabled={!canWork}
                        onChange={() =>
                          void save(
                            {
                              checklist: card.checklist.map((entry) => (entry.id === item.id ? { ...entry, done: !entry.done } : entry)),
                            },
                            true,
                          )
                        }
                        className="mt-1"
                      />
                      <span className={cx("flex-1 text-sm", item.done && "text-[#5e6c84] line-through")}>{item.text}</span>
                      {canEdit ? (
                        <button
                          type="button"
                          aria-label="Remove checklist item"
                          className="text-[#5e6c84]"
                          onClick={() => void save({ checklist: card.checklist.filter((entry) => entry.id !== item.id) })}
                        >
                          ✕
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {canEdit ? (
                <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const text = checkText.trim();
                    if (!text) return;
                    void save({ checklist: [...card.checklist, { id: crypto.randomUUID(), text, done: false }] });
                    setCheckText("");
                  }}
                >
                  <input
                    value={checkText}
                    onChange={(event) => setCheckText(event.target.value)}
                    placeholder="Add an item"
                    className="flex-1 rounded-md border border-[#dfe1e6] bg-white px-3 py-2 text-sm outline-none focus:border-[#0c66e4]"
                  />
                  <button type="submit" className="rounded-md bg-[#091e420f] px-3 text-sm font-medium">
                    Add
                  </button>
                </form>
              ) : null}
            </section>

            {card.approval ? (
              <section className="mt-5 rounded-lg border border-[#dfe1e6] bg-white p-3">
                <p className="text-sm font-semibold">
                  {card.approval === "pending"
                    ? "Request for approval"
                    : card.approval === "approved"
                      ? "Approved"
                      : card.approval === "finalized"
                        ? "Finalised"
                        : "Rejected"}
                </p>
                <p className="mt-1 text-sm text-[#5e6c84]">
                  {card.approval === "finalized"
                    ? "The admin checked this work and marked it finalised."
                    : card.approval === "approved"
                      ? card.handoff
                        ? "Approved. Only the person who gave this task can mark it finalised after checking."
                        : "Approved by the admin. Only the admin can mark it finalised after checking."
                      : card.approval === "pending"
                        ? "Waiting for the super admin. Approve this task first, then choose who will do it."
                        : "The admin rejected this. Only tagged members can see it."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {canReview && !locked && card.approval === "pending" ? (
                    <>
                      <button
                        type="button"
                        disabled={reviewing}
                        onClick={() => void review("approved")}
                        className="rounded-md bg-[#1f845a] px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={reviewing}
                        onClick={() => void review("rejected")}
                        className="rounded-md bg-[#c9372c] px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
                      >
                        Reject
                      </button>
                    </>
                  ) : null}
                  {canReview && !locked && card.approval === "rejected" ? (
                    <button
                      type="button"
                      disabled={reviewing}
                      onClick={() => void review("approved")}
                      className="rounded-md bg-[#1f845a] px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
                    >
                      Approve
                    </button>
                  ) : null}
                  {canFinaliseCard && !locked && card.approval === "approved" ? (
                    <button
                      type="button"
                      disabled={reviewing}
                      onClick={() => void review("finalized")}
                      className="rounded-md bg-[#0c66e4] px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
                    >
                      Mark finalised
                    </button>
                  ) : null}
                  <button type="button" onClick={() => setPane("chat")} className="rounded-md bg-[#091e420f] px-3 py-2 text-sm font-medium">
                    Chat
                  </button>
                </div>
              </section>
            ) : null}

            <section className="mt-5 rounded-lg border border-[#dfe1e6] bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">
                  {card.handoff
                    ? `Given task · From ${card.handoff.fromUserName}${
                        card.assigneeIds.length > 0
                          ? ` → To ${card.assigneeIds
                              .map((id) => people.find((m) => m.userId === id)?.name || people.find((m) => m.userId === id)?.email || "Member")
                              .join(", ")}`
                          : ""
                      }`
                    : "Give this task to a member"}
                </p>
                {card.handoff ? (
                  <span className="rounded-full bg-[#f3f0ff] px-2.5 py-0.5 text-xs font-medium text-[#5e4db2]">
                    {card.handoff.status === "pending_accept"
                      ? "Waiting for member to approve"
                      : card.handoff.status === "accepted"
                        ? "In progress"
                        : card.handoff.status === "submitted"
                          ? "Submitted for giver approval"
                          : "Approved by giver"}
                  </span>
                ) : null}
              </div>

              {!card.handoff ? (
                <div className="mt-2">
                  <p className="text-sm text-[#5e6c84]">
                    {canGive
                      ? "Tag member(s) in the sidebar, then click below to formally give them this task. They will get an email to accept it and choose their time."
                      : "Only a manager or the super admin can give this task."}
                  </p>
                  {canGive && !locked ? (
                    <button
                      type="button"
                      disabled={handoffBusy || card.assigneeIds.length === 0}
                      onClick={() => void runHandoff({ action: "give", assigneeIds: card.assigneeIds })}
                      className="mt-2 rounded-md bg-[#0c66e4] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
                    >
                      {card.assigneeIds.length === 0 ? "Tag a member first" : handoffBusy ? "Sending…" : "Give task & send email"}
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="mt-2 space-y-3 text-sm">
                  {(card.handoff.fromUserId === currentUserId || canReview) && !locked ? (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={handoffBusy}
                        onClick={() => {
                          if (window.confirm("Cancel and remove this given task? The member will be removed and notified.")) {
                            void runHandoff({ action: "cancel" });
                          }
                        }}
                        className="rounded-md bg-[#c9372c] px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
                      >
                        Cancel & remove given task
                      </button>
                    </div>
                  ) : null}
                  {card.handoff.status === "pending_accept" ? (
                    card.assigneeIds.includes(currentUserId) || canReview ? (
                      <div className="rounded-md bg-[#f7f8f9] p-2.5">
                        <p className="text-xs font-medium text-[#44546f]">Accept this task and choose your time:</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <input
                            type="datetime-local"
                            value={acceptDate}
                            onChange={(event) => setAcceptDate(event.target.value)}
                            className="rounded-md border border-[#dfe1e6] bg-white px-2.5 py-1.5 text-sm"
                          />
                          <button
                            type="button"
                            disabled={handoffBusy || locked || !acceptDate}
                            onClick={() => {
                              const pickedMs = dueTimestamp(acceptDate);
                              const pickedDay = dueDay(acceptDate);
                              const conflicts = lists
                                .flatMap((list) => list.cards)
                                .filter((other) => {
                                  if (other.id === card.id || !other.dueDate) return false;
                                  if (!other.assigneeIds.includes(currentUserId)) return false;
                                  if (other.approval === "finalized" || other.handoff?.status === "approved") return false;
                                  const otherMs = dueTimestamp(other.dueDate);
                                  return dueDay(other.dueDate) === pickedDay || Math.abs(otherMs - pickedMs) <= 2 * 60 * 60 * 1000;
                                });
                              if (conflicts.length > 0) {
                                const lines = conflicts.map((c) => `• ${c.title} (${formatDue(c.dueDate || "")})`).join("\n");
                                const ok = window.confirm(
                                  `You already have task(s) scheduled around this time:\n\n${lines}\n\nDo you still want to approve with this timeline?`,
                                );
                                if (!ok) return;
                              }
                              void runHandoff({ action: "accept", dueDate: acceptDate });
                            }}
                            className="rounded-md bg-[#1f845a] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
                          >
                            Accept & choose time
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[#5e6c84]">Waiting for the member to accept and choose their time.</p>
                    )
                  ) : null}

                  {card.handoff && card.assigneeIds.includes(currentUserId) && !locked ? (
                    <form
                      className="rounded-md bg-[#fff7d6] p-2.5"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const admin = members.find((member) => member.role === "owner" && member.userId);
                        const text = doubtText.trim();
                        if (!text || !admin?.userId) return;
                        const mention = `@${admin.name || admin.email}`;
                        void sendMessage("chat", `${mention} ${text}`, null, [admin.userId]).then(() => setDoubtText(""));
                      }}
                    >
                      <p className="text-xs font-medium text-[#7f5f01]">Confused or have a doubt? Mention the super admin and write it here.</p>
                      <textarea
                        value={doubtText}
                        onChange={(event) => setDoubtText(event.target.value)}
                        rows={2}
                        placeholder="Write your doubt for the super admin"
                        className="mt-2 w-full resize-none rounded-md border border-[#dfe1e6] bg-white px-2.5 py-1.5 text-sm"
                      />
                      <button type="submit" disabled={!doubtText.trim()} className="mt-2 rounded-md bg-[#0c66e4] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40">
                        Send to super admin
                      </button>
                    </form>
                  ) : null}
                  {card.handoff.status === "accepted" && (card.assigneeIds.includes(currentUserId) || canReview) && !locked ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={handoffBusy}
                        onClick={() => void runHandoff({ action: "submit" })}
                        className="rounded-md bg-[#0c66e4] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
                      >
                        Submit uploaded work for approval
                      </button>
                      <button
                        type="button"
                        disabled={handoffBusy}
                        onClick={() => setAppealOpen((open) => !open)}
                        className="rounded-md bg-[#091e420f] px-3 py-1.5 text-sm font-medium text-[#172b4d]"
                      >
                        Need more time? Appeal
                      </button>
                    </div>
                  ) : null}

                  {appealOpen && card.handoff.status === "accepted" && !locked ? (
                    <div className="rounded-md border border-[#dfe1e6] bg-[#f7f8f9] p-3">
                      <p className="text-xs font-semibold text-[#44546f]">Ask for more time</p>
                      <div className="mt-2 flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="text-xs text-[#5e6c84]">
                            New date & time
                            <input
                              type="datetime-local"
                              value={appealDate}
                              onChange={(event) => setAppealDate(event.target.value)}
                              className="mt-1 block rounded-md border border-[#dfe1e6] bg-white px-2.5 py-1.5 text-sm text-[#172b4d]"
                            />
                          </label>
                        </div>
                        <input
                          type="text"
                          value={appealReason}
                          onChange={(event) => setAppealReason(event.target.value)}
                          placeholder="Reason for extra time (required)"
                          className="w-full rounded-md border border-[#dfe1e6] bg-white px-2.5 py-1.5 text-sm"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={handoffBusy || !appealDate || !appealReason.trim()}
                            onClick={() =>
                              void runHandoff({ action: "appeal", requestedDueDate: appealDate, reason: appealReason.trim() }).then((ok) => {
                                if (ok) {
                                  setAppealOpen(false);
                                  setAppealDate("");
                                  setAppealReason("");
                                }
                              })
                            }
                            className="rounded-md bg-[#0c66e4] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
                          >
                            {handoffBusy ? "Sending…" : "Send appeal"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAppealOpen(false)}
                            className="rounded-md bg-[#091e420f] px-3 py-1.5 text-sm font-medium text-[#172b4d]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {card.handoff.status === "submitted" ? (
                    card.handoff.fromUserId === currentUserId || canReview ? (
                      <div className="rounded-md bg-[#f7f8f9] p-2.5">
                        <p className="text-xs font-semibold text-[#172b4d]">Review & Approve</p>
                        <p className="mt-0.5 text-xs text-[#5e6c84]">
                          Review the uploaded work. Once you approve, the member can move this task to Completed / Deployed.
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={handoffBusy || locked}
                            onClick={() => void runHandoff({ action: "approve" })}
                            className="rounded-md bg-[#1f845a] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
                          >
                            Approve completed task
                          </button>
                          <button
                            type="button"
                            disabled={handoffBusy || locked}
                            onClick={() => void runHandoff({ action: "request_changes" })}
                            className="rounded-md bg-[#c9372c] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
                          >
                            Request changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[#5e6c84]">
                        Submitted for review. Waiting for {card.handoff.fromUserName} to review and approve before you can move it to Completed / Deployed.
                      </p>
                    )
                  ) : null}

                  {card.handoff.status === "approved" ? (
                    <p className="font-medium text-[#216e4e]">
                      Approved by {card.handoff.fromUserName}. You can now move this task to Completed / Deployed.
                    </p>
                  ) : null}

                  {card.handoff.appeal ? (
                    <div className="rounded-md border border-[#dfe1e6] bg-[#fffbeb] p-2.5">
                      <p className="text-xs font-semibold text-[#7f5f01]">
                        Timeline appeal ({card.handoff.appeal.status}) · Requested: {formatDue(card.handoff.appeal.requestedDueDate)}
                      </p>
                      {card.handoff.appeal.reason ? (
                        <p className="mt-1 text-xs text-[#44546f]">
                          <span className="font-semibold">Reason:</span> {card.handoff.appeal.reason}
                        </p>
                      ) : null}
                      {card.handoff.appeal.status === "pending" && (card.handoff.fromUserId === currentUserId || canReview) && !locked ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={handoffBusy}
                            onClick={() => void runHandoff({ action: "approve_appeal" })}
                            className="rounded-md bg-[#1f845a] px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
                          >
                            Approve new timeline
                          </button>
                          <button
                            type="button"
                            disabled={handoffBusy}
                            onClick={() => void runHandoff({ action: "reject_appeal" })}
                            className="rounded-md bg-[#c9372c] px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
                          >
                            Reject appeal
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </section>

            <section className="mt-5 rounded-lg border border-[#dfe1e6] bg-white p-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">History</h3>
                <span className="text-xs text-[#5e6c84]">{(card.history || []).length} event{(card.history || []).length === 1 ? "" : "s"}</span>
              </div>
              {(card.history || []).length === 0 ? (
                <p className="mt-2 text-xs text-[#5e6c84]">Created {card.createdAt ? formatWhen(card.createdAt) : "earlier"}.</p>
              ) : (
                <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto text-xs">
                  {[...(card.history || [])]
                    .filter((entry) => canReview || !/request/i.test(entry.action))
                    .reverse()
                    .map((entry) => (
                    <li key={entry.id} className="rounded bg-[#f7f8f9] px-2.5 py-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#172b4d]">
                          {entry.action} · {entry.actorName}
                        </span>
                        <time className="text-[#5e6c84]">{formatWhen(entry.createdAt)}</time>
                      </div>
                      {entry.detail ? <p className="mt-0.5 text-[#44546f]">{entry.detail}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="mt-5">
              <div className="mb-3 flex gap-1 rounded-lg bg-[#091e420f] p-1">
                <button
                  type="button"
                  onClick={() => setPane("chat")}
                  className={cx("flex-1 rounded-md px-3 py-1.5 text-sm font-semibold", pane === "chat" ? "bg-white text-[#172b4d] shadow-sm" : "text-[#44546f]")}
                >
                  Chat
                </button>
                <button
                  type="button"
                  onClick={() => setPane("comments")}
                  className={cx("flex-1 rounded-md px-3 py-1.5 text-sm font-semibold", pane === "comments" ? "bg-white text-[#172b4d] shadow-sm" : "text-[#44546f]")}
                >
                  Comments
                </button>
              </div>
              {pane === "chat" ? (
                <>
                  <ul className="mb-3 flex max-h-72 flex-col gap-3 overflow-y-auto">
                    {comments.filter((comment) => (comment.channel || "comment") === "chat").length === 0 ? (
                      <li className="text-sm text-[#5e6c84]">No messages yet. Type @ to tag a member, or attach an image.</li>
                    ) : null}
                    {comments
                      .filter((comment) => (comment.channel || "comment") === "chat")
                      .map((comment) => (
                        <Message key={comment.id} comment={comment} people={tagPeople} canDelete={canDelete && !locked} onDelete={() => removeComment(comment.id)} />
                      ))}
                  </ul>
                  <form
                    className="flex flex-col gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void sendMessage("chat", chatText, chatImage);
                    }}
                  >
                    {chatImage ? (
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={chatImage.url} alt="" className="h-16 w-16 rounded object-cover" />
                        <button type="button" className="text-xs text-[#ae2e24]" onClick={() => setChatImage(null)}>
                          Remove image
                        </button>
                      </div>
                    ) : null}
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <MentionField
                          value={chatText}
                          people={tagPeople}
                          menuRef={mentionOpen}
                          rows={2}
                          placeholder="Message the team... Type @ to tag"
                          onChange={setChatText}
                          className="w-full resize-none rounded-lg border border-[#dfe1e6] bg-white px-3 py-2 text-sm outline-none focus:border-[#0c66e4]"
                        />
                      </div>
                      {locked ? null : (
                        <button
                          type="button"
                          aria-label="Attach image"
                          disabled={uploading}
                          onClick={() => chatFileRef.current?.click()}
                          className="rounded-md bg-[#091e420f] px-3 py-2 text-sm font-medium hover:bg-[#091e4224] disabled:opacity-60"
                        >
                          {uploading ? "..." : "Image"}
                        </button>
                      )}
                      <button type="submit" className="rounded-md bg-[#0c66e4] px-3 py-2 text-sm font-medium text-white">
                        Send
                      </button>
                    </div>
                  </form>
                  <input
                    ref={chatFileRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file) return;
                      void uploadChatImage(file);
                    }}
                  />
                </>
              ) : (
                <>
                  <form
                    className="mb-3 flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void sendMessage("comment", commentText, null);
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <MentionField
                        value={commentText}
                        people={tagPeople}
                        menuRef={mentionOpen}
                        rows={2}
                        placeholder="Write a comment... Type @ to tag"
                        onChange={setCommentText}
                        className="w-full resize-none rounded-lg border border-[#dfe1e6] bg-white px-3 py-2 text-sm outline-none focus:border-[#0c66e4]"
                      />
                    </div>
                    <button type="submit" className="h-fit rounded-md bg-[#0c66e4] px-3 py-2 text-sm font-medium text-white">
                      Send
                    </button>
                  </form>
                  <ul className="flex flex-col gap-3">
                    {comments
                      .filter((comment) => (comment.channel || "comment") !== "chat")
                      .map((comment) => (
                        <Message key={comment.id} comment={comment} people={tagPeople} canDelete={canDelete && !locked} onDelete={() => removeComment(comment.id)} />
                      ))}
                  </ul>
                </>
              )}
            </section>
            {error ? <p className="mt-4 text-sm text-[#ae2e24]">{error}</p> : null}
          </div>

          <aside className="flex flex-col gap-4">
            <button type="button" onClick={onClose} className="self-end rounded-md px-2 py-1 text-sm text-[#5e6c84] hover:bg-[#091e420f] md:hidden">
              Close
            </button>
            <SideBlock title="People">
              {canReview && (card.approval === "pending" || card.approval === "rejected") ? (
                <p className="mb-2 text-xs text-[#5e6c84]">Approve this task first. Then choose who will do it.</p>
              ) : canReview && card.assigneeIds.length === 0 ? (
                <p className="mb-2 text-xs text-[#5e6c84]">Choose who will do this task.</p>
              ) : null}
              {people.length === 0 ? (
                <p className="text-xs text-[#5e6c84]">Invite someone and wait until they sign in. Then you can tag them here.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {people.map((member) => {
                    const waitingApproval = card.approval === "pending" || card.approval === "rejected";
                    const canTag = canReview && member.role !== "owner" && !waitingApproval;
                    const selected = card.assigneeIds.map(String).includes(String(member.userId || ""));
                    const givenLocked = !canReview || waitingApproval;
                    const label = member.name || member.email;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        disabled={locked || !canTag || givenLocked}
                        title={waitingApproval ? "Approve this task first, then choose who will do it" : givenLocked ? "Only the super admin can choose who will do this task" : label}
                        onClick={() => {
                          if (!canTag || givenLocked) return;
                          const assigneeIds = selected
                            ? card.assigneeIds.filter((id) => String(id) !== String(member.userId))
                            : [...card.assigneeIds.map(String), String(member.userId)];
                          void save({ assigneeIds });
                        }}
                        className={cx(
                          "flex items-center gap-3 rounded-2xl border px-2 py-2 text-left",
                          selected ? "border-[#0c66e4] bg-[#e9f2ff]" : "border-[#dfe1e6] bg-white",
                          canTag && !locked ? "hover:border-[#0c66e4]" : "cursor-default",
                        )}
                      >
                        <span className={cx("rounded-full", selected && "ring-2 ring-[#0c66e4] ring-offset-2")}>
                          <Avatar name={label} photo={member.photo} size={36} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{label}</span>
                          <span className="block truncate text-xs text-[#5e6c84]">
                            {selected
                              ? givenLocked
                                ? "Given to this card"
                                : "Tagged on this card"
                              : waitingApproval
                                ? "Approve first"
                                : givenLocked
                                ? "Locked · given task"
                                : canTag
                                  ? "Click to tag"
                                  : member.role}
                          </span>
                        </span>
                        {selected ? (
                          <span className="grid h-5 w-5 place-items-center rounded-full bg-[#0c66e4] text-xs text-white">✓</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </SideBlock>
            <SideBlock title="Labels">
              <div className="flex flex-col gap-1">
                {LABEL_PRESETS.map((preset) => {
                  const selected = card.labels.some((label) => label.color === preset.color);
                  return (
                    <button
                      key={preset.color}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        const labels = selected
                          ? card.labels.filter((label) => label.color !== preset.color)
                          : [...card.labels, { id: crypto.randomUUID(), name: preset.name, color: preset.color }];
                        void save({ labels });
                      }}
                      className={cx(
                        "rounded px-2 py-1 text-left text-xs font-semibold text-white disabled:opacity-50",
                        selected && "ring-2 ring-[#172b4d]",
                      )}
                      style={{ backgroundColor: preset.color }}
                    >
                      {preset.name}
                    </button>
                  );
                })}
              </div>
            </SideBlock>
            <SideBlock title="Place">
              <input
                key={`${card.id}:${card.location}`}
                defaultValue={card.location}
                readOnly={!canEdit}
                placeholder="City or address"
                onBlur={(event) => {
                  if (!canEdit) return;
                  const next = event.target.value.trim();
                  if (next !== card.location) void save({ location: next });
                }}
                className="w-full rounded-md border border-[#dfe1e6] bg-white px-2 py-1.5 text-sm outline-none focus:border-[#0c66e4]"
              />
            </SideBlock>
            <SideBlock title="Due date">
              <input
                type="date"
                value={card.dueDate ? dueDay(card.dueDate) : ""}
                disabled={!canEdit}
                onChange={(event) => {
                  const day = event.target.value;
                  const time = card.dueDate && hasDueTime(card.dueDate) ? card.dueDate.slice(10) : "";
                  void save({ dueDate: day ? `${day}${time}` : null });
                }}
                className="w-full rounded-md border border-[#dfe1e6] bg-white px-2 py-1.5 text-sm disabled:opacity-50"
              />
              {card.dueDate ? (
                <p className={cx("mt-1 text-xs", isOverdue(card.dueDate) ? "text-[#ae2e24]" : "text-[#5e6c84]")}>
                  {formatDue(card.dueDate)}
                  {isOverdue(card.dueDate) ? " · overdue" : ""}
                </p>
              ) : null}
            </SideBlock>
            <SideBlock title="List">
              <select
                value={card.listId}
                disabled={!canWork}
                onChange={(event) => {
                  const listId = event.target.value;
                  const dest = lists.find((list) => list.id === listId);
                  const others = dest?.cards.filter((item) => item.id !== card.id) || [];
                  const position = positionBetween(others.at(-1)?.position ?? null, null);
                  void save({ listId, position }, true);
                }}
                className="w-full rounded-md border border-[#dfe1e6] bg-white px-2 py-1.5 text-sm disabled:opacity-50"
              >
                {lists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.title}
                  </option>
                ))}
              </select>
            </SideBlock>
            {canEdit ? (
              <SideBlock title="Copy">
                <select
                  value={copyListId}
                  onChange={(event) => setCopyListId(event.target.value)}
                  className="w-full rounded-md border border-[#dfe1e6] bg-white px-2 py-1.5 text-sm"
                >
                  {lists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={copying}
                  onClick={() => void copyCard()}
                  className="mt-2 w-full rounded-md bg-[#091e420f] px-3 py-2 text-left text-sm font-medium hover:bg-[#091e4224] disabled:opacity-60"
                >
                  {copying ? "Copying..." : "Copy card"}
                </button>
              </SideBlock>
            ) : null}
            {canWork ? (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="rounded-md bg-[#091e420f] px-3 py-2 text-left text-sm font-medium hover:bg-[#091e4224] disabled:opacity-60"
            >
              {uploading ? "Uploading..." : "Attach image or video"}
            </button>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                void uploadFile(file);
              }}
            />
            {canDelete && !locked ? (
              confirmDelete ? (
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (deleteName.trim() !== card.title) return;
                    onDelete(card.id);
                  }}
                >
                  <p className="text-xs text-[#5e6c84]">Type “{card.title}” to delete. The admin can restore it for 7 days.</p>
                  <input
                    value={deleteName}
                    autoFocus
                    onChange={(event) => setDeleteName(event.target.value)}
                    placeholder={card.title}
                    className="w-full rounded-md border border-[#dfe1e6] bg-white px-2 py-1.5 text-sm outline-none focus:border-[#0c66e4]"
                  />
                  <button
                    type="submit"
                    disabled={deleteName.trim() !== card.title}
                    className="rounded-md bg-[#c9372c] px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
                  >
                    Delete card
                  </button>
                </form>
              ) : (
                <button type="button" className="rounded-md px-3 py-2 text-left text-sm text-[#ae2e24] hover:bg-[#ffeceb]" onClick={() => setConfirmDelete(true)}>
                  Delete card
                </button>
              )
            ) : null}
            <button type="button" onClick={onClose} className="hidden rounded-md px-3 py-2 text-left text-sm text-[#44546f] hover:bg-[#091e420f] md:block">
              Close
            </button>
          </aside>
        </div>
      </div>
    </div>
  );

  async function addTime(minutes: number) {
    if (!canWork || timeBusy) return false;
    setTimeBusy(true);
    setError(null);
    try {
      onCard(await api.addTime(card.id, minutes, timeNote.trim()));
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setTimeBusy(false);
    }
  }

  async function review(decision: "approved" | "rejected" | "finalized") {
    setReviewing(true);
    setError(null);
    try {
      const saved = await api.reviewCard(card.id, decision);
      onCard(saved);
      onReviewed?.(saved);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setReviewing(false);
    }
  }

  async function runHandoff(body: Parameters<typeof api.handoffCard>[1]) {
    setHandoffBusy(true);
    setError(null);
    try {
      const saved = await api.handoffCard(card.id, body);
      onCard(saved);
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setHandoffBusy(false);
    }
  }

  async function copyCard() {
    if (!canEdit || copying) return;
    setCopying(true);
    setError(null);
    const clientMutationId = trackMutation();
    try {
      const created = await api.createCard(copyListId, card.title, clientMutationId);
      const memberIds = new Set(
        members.filter((member) => member.role === "member" && member.userId).map((member) => member.userId as string),
      );
      const assigneeIds = card.assigneeIds.filter((id) => memberIds.has(id));
      if (memberIds.has(currentUserId) && !assigneeIds.includes(currentUserId)) assigneeIds.push(currentUserId);
      const saved = await api.updateCard(created.id, {
        description: card.description,
        suggestions: card.suggestions || "",
        links: card.links || [],
        labels: card.labels,
        checklist: card.checklist,
        dueDate: card.dueDate,
        assigneeIds,
        attachments: card.attachments,
        clientMutationId: trackMutation(),
      });
      onCopied(saved);
    } catch (err) {
      forgetMutation(clientMutationId);
      setError(errorMessage(err));
    } finally {
      setCopying(false);
    }
  }

  async function sendMessage(
    channel: "comment" | "chat",
    raw: string,
    image: { url: string; fileId: string; name: string } | null,
    extraMentionIds: string[] = [],
  ) {
    const text = raw.trim();
    if (!text && !image) return;
    const clientMutationId = trackMutation();
    try {
      const comment = await api.addComment(card.id, {
        text,
        clientMutationId,
        channel,
        mentionIds: [...new Set([...mentionIdsIn(text, tagPeople), ...extraMentionIds])],
        imageUrl: image?.url,
        imageFileId: image?.fileId,
        imageName: image?.name,
      });
      onComments(comments.some((item) => item.id === comment.id) ? comments : [...comments, comment]);
      if (channel === "chat") {
        setChatText("");
        setChatImage(null);
      } else {
        setCommentText("");
      }
      setError(null);
    } catch (err) {
      forgetMutation(clientMutationId);
      setError(errorMessage(err));
    }
  }

  function removeComment(commentId: string) {
    const clientMutationId = trackMutation();
    api
      .deleteComment(commentId, clientMutationId)
      .then(() => onComments(comments.filter((item) => item.id !== commentId)))
      .catch((err: unknown) => {
        forgetMutation(clientMutationId);
        setError(errorMessage(err));
      });
  }

  async function uploadChatImage(file: File) {
    if (!file.type.startsWith("image/") && !["png", "jpg", "jpeg", "gif", "webp", "avif", "heic"].includes(file.name.split(".").pop()?.toLowerCase() || "")) {
      setError("Choose an image.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError("Images need to be under 15 MB.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const authParams = await api.imageKitAuth();
      const imagekit = new ImageKit({ publicKey: authParams.publicKey, urlEndpoint: authParams.urlEndpoint });
      const uploaded = await imagekit.upload({
        file,
        fileName: file.name || "image",
        signature: authParams.signature,
        token: authParams.token,
        expire: authParams.expire,
        folder: `/boards/${card.boardId}/chat`,
        useUniqueFileName: true,
      });
      setChatImage({ url: uploaded.url, fileId: uploaded.fileId, name: uploaded.name || file.name });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  }

  async function uploadFile(file: File) {
    const kind = fileKind(file);
    if (!kind) {
      setError("Choose an image or a video.");
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setError("Files need to be under 100 MB.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const authParams = await api.imageKitAuth();
      const imagekit = new ImageKit({ publicKey: authParams.publicKey, urlEndpoint: authParams.urlEndpoint });
      const uploaded = await imagekit.upload({
        file,
        fileName: file.name || "upload",
        signature: authParams.signature,
        token: authParams.token,
        expire: authParams.expire,
        folder: `/boards/${card.boardId}`,
        useUniqueFileName: true,
      });
      const clientMutationId = trackMutation();
      try {
        const saved = await api.addAttachment(card.id, {
          name: uploaded.name || file.name,
          url: uploaded.url,
          fileId: uploaded.fileId,
          type: kind,
          thumbnailUrl: kind === "video" ? `${uploaded.url}/ik-thumbnail.jpg` : uploaded.thumbnailUrl || uploaded.url,
          clientMutationId,
        });
        onCard(saved);
      } catch (err) {
        forgetMutation(clientMutationId);
        throw err;
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  }
}

function Message({
  comment,
  people,
  canDelete,
  onDelete,
}: {
  comment: Comment;
  people: ReturnType<typeof mentionPeople>;
  canDelete: boolean;
  onDelete: () => void;
}) {
  return (
    <li className="flex gap-2">
      <Avatar name={comment.authorName} photo={comment.authorPhoto} />
      <div className="min-w-0 flex-1 rounded-lg bg-white px-3 py-2">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold">{comment.authorName}</span>
          <span className="text-xs text-[#5e6c84]">{formatWhen(comment.createdAt)}</span>
          {canDelete ? (
            <button type="button" className="ml-auto text-xs text-[#5e6c84] hover:text-[#ae2e24]" onClick={onDelete}>
              Delete
            </button>
          ) : null}
        </div>
        {comment.text ? (
          <p className="mt-1 whitespace-pre-wrap text-sm">
            <MentionText text={comment.text} people={people} />
          </p>
        ) : null}
        {comment.imageUrl ? (
          <a href={comment.imageUrl} target="_blank" rel="noreferrer" className="mt-2 block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={comment.imageUrl} alt={comment.imageName || "Image"} className="max-h-48 rounded-md object-cover" />
          </a>
        ) : null}
      </div>
    </li>
  );
}

function SideBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-xs font-semibold tracking-wide text-[#5e6c84] uppercase">{title}</h3>
      {children}
    </section>
  );
}
