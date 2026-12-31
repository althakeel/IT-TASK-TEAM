"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ImageKit from "imagekit-javascript";
import { BOARD_BACKGROUNDS, BOARD_GRADIENTS, LABEL_PRESETS, type Card, type EmergencyLog, type List, type Membership } from "@shared/types";
import { Board } from "@/components/Board";
import { BoardAccessList } from "@/components/BoardAccessList";
import { BoardScorecard } from "@/components/BoardScorecard";
import { CardDialog } from "@/components/CardDialog";
import { NotificationBell } from "@/components/Notifications";
import { Avatar, Button, FullScreenSpinner, Logo, Modal, TextArea, TextInput, Toast } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fileKind, upsertCard } from "@/lib/board-state";
import { boardSurface } from "@/lib/board-style";
import { addMinutesToDue, dueWithinDays, errorMessage, formatDue, formatMinutes, isOverdue, nowDueInput } from "@/lib/format";
import { useLiveBoard } from "@/lib/use-live-board";

export function BoardScreen({ boardId }: { boardId: string }) {
  const auth = useAuth();
  const router = useRouter();
  const live = useLiveBoard(boardId, Boolean(auth.user), auth.user?.id || "", Boolean(auth.user?.isAdmin));
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [descriptionDraft, setDescriptionDraft] = useState<string | null>(null);
  const [uploadingBackground, setUploadingBackground] = useState(false);
  const backgroundFile = useRef<HTMLInputElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [accessDraft, setAccessDraft] = useState<string[]>([]);
  const [viewerDraft, setViewerDraft] = useState<string[]>([]);
  const [managerDraft, setManagerDraft] = useState<string[]>([]);
  const [accessBusy, setAccessBusy] = useState(false);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [scoreMember, setScoreMember] = useState("all");
  const [shareOpen, setShareOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [shareBusy, setShareBusy] = useState(false);
  const [extraMembers, setExtraMembers] = useState<Membership[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [deleteName, setDeleteName] = useState("");
  const [dangerOpen, setDangerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [personId, setPersonId] = useState("all");
  const [labelColor, setLabelColor] = useState("all");
  const [dueFilter, setDueFilter] = useState<"all" | "overdue" | "week" | "none">("all");
  const [view, setView] = useState<"approval" | "approved" | "finalized" | "normal">("normal");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addTitle, setAddTitle] = useState("");
  const [addListId, setAddListId] = useState("");
  const [addAssignees, setAddAssignees] = useState<string[]>([]);
  const [addBusy, setAddBusy] = useState(false);
  const [addDesc, setAddDesc] = useState("");
  const [addPoints, setAddPoints] = useState<string[]>([]);
  const [addPointInput, setAddPointInput] = useState("");
  const [addTicks, setAddTicks] = useState<string[]>([]);
  const [addTickInput, setAddTickInput] = useState("");
  const [addDue, setAddDue] = useState("");
  const [addRef, setAddRef] = useState("");
  const [addRefUrl, setAddRefUrl] = useState("");
  const [addImage, setAddImage] = useState<File | null>(null);
  const [addImagePreview, setAddImagePreview] = useState("");
  const addImageInput = useRef<HTMLInputElement>(null);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [emergencyFrom, setEmergencyFrom] = useState("");
  const [emergencyNote, setEmergencyNote] = useState("");
  const [emergencyAt, setEmergencyAt] = useState("");
  const [emergencyMinutes, setEmergencyMinutes] = useState("30");
  const [emergencyBusy, setEmergencyBusy] = useState(false);
  useEffect(() => {
    if (!auth.loading && !auth.signedIn) router.replace(`/login?next=/b/${boardId}`);
  }, [auth.loading, auth.signedIn, boardId, router]);

  if (!auth.loading && auth.signedIn && !auth.user) {
    return <div className="flex min-h-screen items-center justify-center p-6 text-center text-sm text-[#ae2e24]">{auth.error || "You are still signed in. Refresh the page."}</div>;
  }

  if (auth.loading || live.loading) {
    return (
      <div className="min-h-screen" style={boardSurface(live.detail?.board || { background: "#0079bf" })}>
        <FullScreenSpinner light />
      </div>
    );
  }

  if (live.error || !live.detail || !auth.user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f4f5f7] p-6 text-center">
        <p className="text-sm text-[#ae2e24]">{live.error || "Board not found."}</p>
        <Link href="/home" className="text-sm font-medium text-[#0c66e4]">
          Back to workspaces
        </Link>
      </div>
    );
  }

  const { board, role, members } = live.detail;
  const openCard = live.lists.flatMap((list) => list.cards).find((card) => card.id === live.openCardId);
  const userId = auth.user.id;
  const isAdmin = auth.user.isAdmin;
  const canReview = isAdmin;
  const viewOnly = !isAdmin && Boolean(board.viewerIds?.includes(userId));
  const canGive =
    !viewOnly &&
    (isAdmin || role === "manager" || role === "admin" || role === "owner" || Boolean(board.managerIds?.includes(userId)));
  const locked = Boolean(board.closed) || viewOnly;
  const taskCount = live.lists.reduce((sum, list) => sum + list.cards.length, 0);

  const title = titleDraft ?? board.title;
  const needle = query.trim().toLowerCase();
  const searchFiltering = Boolean(needle) || personId !== "all" || labelColor !== "all" || dueFilter !== "all";
  const allCards = live.lists.flatMap((list) => list.cards);
  const approvalCount = allCards.filter((card) => card.approval === "pending" || card.approval === "rejected").length;
  const approvedCount = allCards.filter((card) => card.approval === "approved").length;
  const finalizedCount = allCards.filter((card) => card.approval === "finalized").length;
  // Given tasks are finalised only by the person who gave them, so bulk finalise skips them.
  const finaliseIds = (ids: string[]) => ids.filter((id) => allCards.some((card) => card.id === id && !card.handoff));
  function matchesView(card: Card) {
    if (!canReview) return true;
    if (view === "approval") return card.approval === "pending" || card.approval === "rejected";
    if (view === "approved") return card.approval === "approved";
    if (view === "finalized") return card.approval === "finalized";
    return card.approval !== "pending" && card.approval !== "rejected";
  }
  const totalCards = allCards.filter(matchesView).length;
  const shownLists = live.lists
    .map((list) => ({
      ...list,
      cards: list.cards.filter((card) => {
        if (!matchesView(card)) return false;
        if (needle && !`${card.title} ${card.description}`.toLowerCase().includes(needle)) return false;
        if (personId !== "all" && !card.assigneeIds.includes(personId)) return false;
        if (labelColor !== "all" && !card.labels.some((label) => label.color === labelColor)) return false;
        if (dueFilter === "overdue") return Boolean(card.dueDate && isOverdue(card.dueDate));
        if (dueFilter === "week") return Boolean(card.dueDate && dueWithinDays(card.dueDate, 7));
        if (dueFilter === "none") return !card.dueDate;
        return true;
      }),
    }))
    .filter((list) => (view === "normal" && !searchFiltering) || list.cards.length > 0);
  const shownCount = shownLists.reduce((sum, list) => sum + list.cards.length, 0);
  const boardAccessIds = new Set((board.memberIds || []).map(String));
  const viewerIds = new Set((board.viewerIds || []).map(String));
  const boardPeople = members.filter((member) => {
    if (member.status !== "active" || !member.userId) return false;
    if (boardAccessIds.size === 0) return member.role === "owner" || String(member.userId) === userId;
    return boardAccessIds.has(String(member.userId));
  });
  const tagPeople = boardPeople.filter((member) => !viewerIds.has(String(member.userId)));

  async function saveTitle() {
    const next = title.trim();
    setTitleDraft(null);
    if (!isAdmin || locked || !next || next === board.title) return;
    try {
      const saved = await api.updateBoard(board.id, { title: next });
      live.updateBoard(saved);
    } catch (error) {
      setToast(errorMessage(error));
    }
  }

  return (
    <div className="relative flex h-screen flex-col pb-14" style={boardSurface(board)}>
      <Suspense fallback={null}>
        <CardQueryOpener lists={live.lists} loading={live.loading} setOpenCardId={live.setOpenCardId} />
      </Suspense>
      <header className="flex h-14 shrink-0 items-center gap-2 bg-black/25 px-3 text-white">
        <Link href={`/w/${board.workspaceId}`} className="rounded-md px-2 py-1 hover:bg-white/15">
          <Logo light />
        </Link>
        <input
          value={title}
          onChange={(event) => setTitleDraft(event.target.value)}
          onBlur={() => void saveTitle()}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          aria-label="Board title"
          readOnly={!isAdmin || locked}
          className="w-56 rounded-md bg-white/15 px-2 py-1 text-lg font-semibold outline-none hover:bg-white/25 focus:bg-white focus:text-[#172b4d] read-only:hover:bg-white/15"
        />
        {board.description ? <span className="hidden max-w-xs truncate text-sm text-white/80 sm:inline">{board.description}</span> : null}
        {board.closed ? <span className="rounded-md bg-white/20 px-2 py-1 text-xs font-semibold">Closed</span> : null}
        <span className="ml-1 inline-flex items-center gap-1 text-xs text-white/80">
          <span className={`h-2 w-2 rounded-full ${live.connected ? "bg-[#61bd4f]" : "bg-white/50"}`} />
          {live.connected ? "Live" : "Connecting"}
        </span>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => {
            setRefreshing(true);
            void live
              .refresh()
              .then(() => setToast("Board refreshed."))
              .catch((error) => setToast(errorMessage(error)))
              .finally(() => setRefreshing(false));
          }}
          className="rounded-md bg-white/15 px-2 py-1 text-sm hover:bg-white/25 disabled:opacity-50"
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex -space-x-1">
            {boardPeople.slice(0, 6).map((member) => (
                <Avatar key={member.id} name={member.name || member.email} photo={member.photo} size={28} />
              ))}
          </div>
          {!isAdmin && !viewOnly && !locked ? (
            <button
              type="button"
              className="rounded-md bg-white px-3 py-1 text-sm font-medium text-[#172b4d]"
              onClick={() => {
                setEmergencyFrom("");
                setEmergencyNote("");
                setEmergencyAt(nowDueInput());
                setEmergencyMinutes("30");
                setEmergencyOpen(true);
              }}
            >
              Emergency work
            </button>
          ) : null}
          {isAdmin ? (
            <button
              type="button"
              className="rounded-md bg-white px-3 py-1 text-sm font-medium text-[#172b4d]"
              onClick={() => {
                void live.refresh().finally(() => setEmergencyOpen(true));
              }}
            >
              Emergency
            </button>
          ) : null}
          {canGive && !locked ? (
            <button
              type="button"
              className="rounded-md bg-white px-3 py-1 text-sm font-medium text-[#172b4d]"
              onClick={() => {
                setAddTitle("");
                setAddListId(live.lists[0]?.id || "");
                setAddAssignees([]);
                setAddDesc("");
                setAddPoints([]);
                setAddPointInput("");
                setAddTicks([]);
                setAddTickInput("");
                setAddDue("");
                setAddRef("");
                setAddRefUrl("");
                setAddImage(null);
                setAddImagePreview((current) => {
                  if (current) URL.revokeObjectURL(current);
                  return "";
                });
                setAddOpen(true);
              }}
            >
              Add task
            </button>
          ) : null}
          {isAdmin ? (
            <button type="button" className="rounded-md bg-white px-3 py-1 text-sm font-medium text-[#172b4d]" onClick={() => setScoreOpen(true)}>
              Scorecard
            </button>
          ) : null}
          {isAdmin ? (
            <button type="button" className="rounded-md bg-white px-3 py-1 text-sm font-medium text-[#172b4d]" onClick={() => setShareOpen(true)}>
              Invite
            </button>
          ) : null}
          {isAdmin ? (
            <button
              type="button"
              className="rounded-md bg-white px-3 py-1 text-sm font-medium text-[#172b4d]"
              onClick={() => {
                const ids = board.memberIds?.length ? board.memberIds.map(String) : [];
                if (userId && !ids.includes(userId)) ids.push(userId);
                setAccessDraft(ids);
                setViewerDraft((board.viewerIds || []).map(String).filter((id) => ids.includes(id)));
                setManagerDraft((board.managerIds || []).map(String).filter((id) => ids.includes(id)));
                setAccessOpen(true);
              }}
            >
              Access
            </button>
          ) : null}
          {isAdmin ? (
            <button type="button" className="rounded-md bg-white/15 px-2 py-1 text-sm hover:bg-white/25" onClick={() => setSettingsOpen(true)}>
              Settings
            </button>
          ) : null}
          <Link href="/profile" className="rounded-md px-2 py-1 text-sm hover:bg-white/15">
            Profile
          </Link>
          <NotificationBell light />
          <button type="button" className="rounded-md px-2 py-1 text-sm hover:bg-white/15" onClick={() => void auth.signOut()}>
            Sign out
          </button>
        </div>
      </header>
      <div className="flex shrink-0 items-center gap-2 overflow-x-auto bg-black/20 px-3 py-2 text-sm text-white">
        {canReview ? (
          <div className="flex shrink-0 rounded-md bg-black/20 p-0.5">
            {(
              [
                ["normal", "Board", null],
                ["approval", "Review", approvalCount],
                ["approved", "Approved", approvedCount],
                ["finalized", "Done", finalizedCount],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setView(id);
                  setSelectedIds([]);
                }}
                className={`rounded px-2.5 py-1 text-sm font-medium ${view === id ? "bg-white text-[#172b4d]" : "text-white hover:bg-white/15"}`}
              >
                {label}
                {count ? <span className="ml-1.5 rounded-full bg-[#e2b203] px-1.5 text-xs font-semibold text-[#172b4d]">{count}</span> : null}
              </button>
            ))}
          </div>
        ) : null}
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search cards"
          aria-label="Search cards"
          className="w-44 shrink-0 rounded-md bg-white px-2 py-1 text-sm text-[#172b4d] outline-none placeholder:text-[#5e6c84]"
        />
        <select
          value={personId}
          onChange={(event) => setPersonId(event.target.value)}
          aria-label="Filter by person"
          className="rounded-md bg-white px-2 py-1 text-sm text-[#172b4d]"
        >
          <option value="all">Everyone</option>
          {tagPeople.map((member) => (
            <option key={member.userId} value={member.userId || ""}>
              {member.name || member.email}
            </option>
          ))}
        </select>
        <select
          value={labelColor}
          onChange={(event) => setLabelColor(event.target.value)}
          aria-label="Filter by label"
          className="rounded-md bg-white px-2 py-1 text-sm text-[#172b4d]"
        >
          <option value="all">All labels</option>
          {LABEL_PRESETS.map((preset) => (
            <option key={preset.color} value={preset.color}>
              {preset.name}
            </option>
          ))}
        </select>
        <select
          value={dueFilter}
          onChange={(event) => setDueFilter(event.target.value as "all" | "overdue" | "week" | "none")}
          aria-label="Filter by due date"
          className="rounded-md bg-white px-2 py-1 text-sm text-[#172b4d]"
        >
          <option value="all">Any due date</option>
          <option value="overdue">Overdue</option>
          <option value="week">Due this week</option>
          <option value="none">No due date</option>
        </select>
        {searchFiltering ? (
          <>
            <span className="text-xs text-white/80">
              {shownCount} of {totalCards}
            </span>
            <button
              type="button"
              className="rounded-md px-2 py-1 text-xs font-medium hover:bg-white/15"
              onClick={() => {
                setQuery("");
                setPersonId("all");
                setLabelColor("all");
                setDueFilter("all");
              }}
            >
              Clear
            </button>
          </>
        ) : null}
      </div>
      {board.closed ? (
        <p className="mx-3 mt-3 rounded-lg bg-white/95 px-3 py-2 text-sm text-[#172b4d]">
          This board is closed. Tasks stay visible, and changes are paused until it is reopened.
        </p>
      ) : viewOnly ? (
        <p className="mx-3 mt-3 rounded-lg bg-white/95 px-3 py-2 text-sm text-[#172b4d]">
          You can view this board. Changes are turned off for you.
        </p>
      ) : null}
      {view === "approval" ? (
        <p className="px-4 pt-2 text-xs text-white/85">Approve manager tasks first. Then open the task and choose who will do it.</p>
      ) : view === "approved" ? (
        <p className="px-4 pt-2 text-xs text-white/85">Select cards to mark Done.</p>
      ) : view === "finalized" ? (
        <p className="px-4 pt-2 text-xs text-white/85">Finished cards. They also stay on the Board.</p>
      ) : !canReview && !viewOnly ? (
        <p className="px-4 pt-2 text-xs text-white/85">You only see tasks you are tagged on. Use Emergency work at the top if you got extra work.</p>
      ) : null}
      {!isAdmin && !viewOnly && taskCount === 0 ? (
        <div className="mx-3 mt-3 rounded-xl bg-white/95 px-4 py-6 text-sm text-[#44546f]">
          No tasks are tagged for you on this board yet. They show up here, with a notification, when the admin tags you.
        </div>
      ) : null}
      {isAdmin && scoreOpen ? (
        <BoardScorecard
          lists={live.lists}
          members={members}
          selectedId={scoreMember}
          onSelect={setScoreMember}
          onOpen={(cardId) => live.setOpenCardId(cardId)}
          onClose={() => setScoreOpen(false)}
        />
      ) : null}
      <div className="min-h-0 flex-1">
        {shownCount === 0 && (searchFiltering || view !== "normal") ? (
          <div className="m-3 rounded-xl bg-white/95 px-4 py-6 text-sm text-[#44546f]">
            {searchFiltering
              ? "No cards match this search."
              : view === "approval"
                ? "Nothing to review."
                : view === "finalized"
                  ? "Nothing marked Done yet."
                  : "Nothing approved yet."}
          </div>
        ) : (
          <Board
            boardId={board.id}
            lists={shownLists}
            members={boardPeople}
            setLists={live.setLists}
            getLists={live.getLists}
            trackMutation={live.trackMutation}
            forgetMutation={live.forgetMutation}
            setDragging={live.setDragging}
            onOpenCard={live.setOpenCardId}
            onError={setToast}
            onAdded={(card) => {
              if (canReview && card.approval === "pending") setView("approval");
            }}
            canDelete={isAdmin}
            locked={locked || !canGive}
            arrangeLocked={searchFiltering}
            selectable={canReview && (view === "approval" || view === "approved")}
            selectedIds={new Set(selectedIds)}
            onToggleSelect={(cardId) => {
              setSelectedIds((current) => (current.includes(cardId) ? current.filter((id) => id !== cardId) : [...current, cardId]));
            }}
          />
        )}
      </div>
      {canReview && view === "approval" && selectedIds.length > 0 ? (
        <div className="fixed inset-x-0 bottom-14 z-20 flex justify-center px-3 pb-2">
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#172b4d] px-3 py-2 text-sm text-white shadow-xl">
            <span>{selectedIds.length} selected</span>
            <button
              type="button"
              disabled={bulkBusy || locked}
              onClick={() => {
                setBulkBusy(true);
                void Promise.all(
                  selectedIds.map((id) =>
                    api.reviewCard(id, "approved").then((card) => {
                      live.setLists((current) => upsertCard(current, card));
                      return card;
                    }),
                  ),
                )
                  .then(() => {
                    setSelectedIds([]);
                    setToast("Selected tasks approved. Open each task and choose who will do it.");
                  })
                  .catch((error) => setToast(errorMessage(error)))
                  .finally(() => setBulkBusy(false));
              }}
              className="rounded-md bg-[#1f845a] px-3 py-1.5 font-medium disabled:opacity-40"
            >
              Approve selected
            </button>
            <button
              type="button"
              disabled={bulkBusy || locked}
              onClick={() => {
                setBulkBusy(true);
                void Promise.all(
                  selectedIds.map((id) =>
                    api.reviewCard(id, "rejected").then((card) => {
                      live.setLists((current) => upsertCard(current, card));
                      return card;
                    }),
                  ),
                )
                  .then(() => {
                    setSelectedIds([]);
                    setToast("Selected tasks rejected.");
                  })
                  .catch((error) => setToast(errorMessage(error)))
                  .finally(() => setBulkBusy(false));
              }}
              className="rounded-md bg-[#c9372c] px-3 py-1.5 font-medium disabled:opacity-40"
            >
              Reject selected
            </button>
            <button type="button" disabled={bulkBusy} onClick={() => setSelectedIds([])} className="rounded-md px-2 py-1.5 hover:bg-white/10">
              Clear
            </button>
          </div>
        </div>
      ) : null}
      {canReview && view === "approved" && selectedIds.length > 0 ? (
        <div className="fixed inset-x-0 bottom-14 z-20 flex justify-center px-3 pb-2">
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#172b4d] px-3 py-2 text-sm text-white shadow-xl">
            <span>{selectedIds.length} selected</span>
            <button
              type="button"
              disabled={bulkBusy || locked}
              onClick={() => {
                const ids = finaliseIds(selectedIds);
                if (ids.length === 0) {
                  setToast("Given tasks can only be finalised by the person who gave them.");
                  return;
                }
                setBulkBusy(true);
                void Promise.all(
                  ids.map((id) =>
                    api.reviewCard(id, "finalized").then((card) => {
                      live.setLists((current) => upsertCard(current, card));
                      return card;
                    }),
                  ),
                )
                  .then(() => {
                    setSelectedIds([]);
                    setView("finalized");
                    setToast("Selected tasks finalised.");
                  })
                  .catch((error) => setToast(errorMessage(error)))
                  .finally(() => setBulkBusy(false));
              }}
              className="rounded-md bg-[#0c66e4] px-3 py-1.5 font-medium disabled:opacity-40"
            >
              Mark Done
            </button>
            <button type="button" disabled={bulkBusy} onClick={() => setSelectedIds([])} className="rounded-md px-2 py-1.5 hover:bg-white/10">
              Clear
            </button>
          </div>
        </div>
      ) : null}
      {emergencyOpen ? (
        <Modal title={isAdmin ? "Emergency work" : "Emergency work"} wide onClose={() => setEmergencyOpen(false)}>
          {isAdmin ? (
            <EmergencyAdminList logs={live.detail.emergencyLogs || []} />
          ) : (
            <EmergencyMemberForm
              fromWhom={emergencyFrom}
              note={emergencyNote}
              startedAt={emergencyAt}
              minutes={emergencyMinutes}
              busy={emergencyBusy}
              tasks={live.lists
                .flatMap((list) => list.cards)
                .filter((card) => card.assigneeIds.map(String).includes(userId) && card.dueDate && card.approval !== "finalized" && card.handoff?.status !== "approved")}
              onFromWhom={setEmergencyFrom}
              onNote={setEmergencyNote}
              onStartedAt={setEmergencyAt}
              onMinutes={setEmergencyMinutes}
              onSubmit={() => {
                const minutes = Number(emergencyMinutes);
                if (!emergencyFrom.trim() || !emergencyNote.trim() || !emergencyAt || !Number.isFinite(minutes) || minutes < 1) return;
                setEmergencyBusy(true);
                void api
                  .logEmergency(board.id, {
                    fromWhom: emergencyFrom.trim(),
                    note: emergencyNote.trim(),
                    startedAt: emergencyAt,
                    minutes,
                  })
                  .then((result) => {
                    for (const card of result.cards) live.setLists((current) => upsertCard(current, card));
                    setEmergencyOpen(false);
                    setToast(
                      result.shifted.length > 0
                        ? `Sent to the super admin. Your task time moved by ${formatMinutes(minutes)}.`
                        : "Sent to the super admin.",
                    );
                  })
                  .catch((error) => setToast(errorMessage(error)))
                  .finally(() => setEmergencyBusy(false));
              }}
            />
          )}
        </Modal>
      ) : null}
      {addOpen ? (
        <Modal title="Add task" wide onClose={() => setAddOpen(false)}>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const title = addTitle.trim();
              if (!title) return;
              const pendingPoint = addPointInput.trim();
              const points = pendingPoint ? [...addPoints, pendingPoint] : addPoints;
              const pendingTick = addTickInput.trim();
              const ticks = pendingTick ? [...addTicks, pendingTick] : addTicks;
              const pointsText = points.map((point, index) => `${index + 1}. ${point}`).join("\n");
              const description = [addDesc.trim(), pointsText].filter(Boolean).join("\n\n");
              setAddBusy(true);
              const mutationId = live.trackMutation();
              const ensureList = addListId
                ? Promise.resolve(addListId)
                : api.createList(board.id, "To do", mutationId).then((list) => {
                    live.setLists((current) => (current.some((item) => item.id === list.id) ? current : [...current, { ...list, cards: [] }]));
                    return list.id;
                  });
              void ensureList
                .then(async (listId) => {
                  if (isAdmin && addAssignees.length > 0) {
                    return api.giveTask(listId, {
                      title,
                      description,
                      reference: addRef.trim(),
                      referenceUrl: addRefUrl.trim(),
                      assigneeIds: addAssignees,
                      checklist: ticks,
                      dueDate: addDue || null,
                    });
                  }
                  return api.createCard(listId, title, live.trackMutation(), isAdmin ? addAssignees : []);
                })
                .then(async (card) => {
                  let saved = card;
                  const links = addRefUrl.trim()
                    ? [{ title: "Reference", url: addRefUrl.trim().startsWith("http") ? addRefUrl.trim() : `https://${addRefUrl.trim()}` }]
                    : [];
                  if (!(isAdmin && addAssignees.length > 0) && (description || ticks.length > 0 || addDue || links.length > 0 || addRef.trim())) {
                    saved = await api.updateCard(card.id, {
                      description,
                      suggestions: addRef.trim(),
                      checklist: ticks.map((text) => ({ text, done: false })),
                      dueDate: addDue || null,
                      links,
                      clientMutationId: live.trackMutation(),
                    });
                  }
                  if (addImage) {
                    const authParams = await api.imageKitAuth();
                    const imagekit = new ImageKit({ publicKey: authParams.publicKey, urlEndpoint: authParams.urlEndpoint });
                    const uploaded = await imagekit.upload({
                      file: addImage,
                      fileName: addImage.name || "image",
                      signature: authParams.signature,
                      token: authParams.token,
                      expire: authParams.expire,
                      folder: `/boards/${board.id}`,
                      useUniqueFileName: true,
                    });
                    saved = await api.addAttachment(card.id, {
                      name: addImage.name || "image",
                      url: uploaded.url,
                      fileId: uploaded.fileId,
                      type: "image",
                      thumbnailUrl: uploaded.thumbnailUrl || uploaded.url,
                      clientMutationId: live.trackMutation(),
                    });
                  }
                  live.setLists((current) => upsertCard(current, saved));
                  setAddOpen(false);
                  live.setOpenCardId(saved.id);
                  setToast(
                    isAdmin && addAssignees.length > 0
                      ? "Task added and email sent."
                      : isAdmin
                        ? "Task added."
                        : "Task added. Super admin will approve it, then choose who does it.",
                  );
                })
                .catch((error: unknown) => setToast(errorMessage(error)))
                .finally(() => setAddBusy(false));
            }}
          >
            <label className="text-xs font-semibold text-[#44546f]">
              Task title
              <TextInput className="mt-1" value={addTitle} onChange={(event) => setAddTitle(event.target.value)} placeholder="What needs to be done?" autoFocus required />
            </label>
            {live.lists.length > 0 ? (
              <label className="text-xs font-semibold text-[#44546f]">
                List
                <select
                  value={addListId}
                  onChange={(event) => setAddListId(event.target.value)}
                  className="mt-1 w-full rounded-md border border-[#dfe1e6] px-2 py-2 text-sm font-normal"
                >
                  {live.lists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-sm text-[#5e6c84]">A To do list will be created for this task.</p>
            )}
            <label className="text-xs font-semibold text-[#44546f]">
              Description
              <textarea
                value={addDesc}
                onChange={(event) => setAddDesc(event.target.value)}
                rows={3}
                placeholder="Explain the task..."
                className="mt-1 w-full rounded-md border border-[#dfe1e6] px-2.5 py-2 text-sm font-normal text-[#172b4d] outline-none focus:border-[#0c66e4]"
              />
            </label>
            <div>
              <p className="text-xs font-semibold text-[#44546f]">Points</p>
              {addPoints.length > 0 ? (
                <ul className="mt-1 space-y-1">
                  {addPoints.map((point, index) => (
                    <li key={`${index}-${point}`} className="flex items-center gap-2 rounded bg-[#f7f8f9] px-2.5 py-1.5 text-sm">
                      <span className="font-semibold text-[#0c66e4]">{index + 1}.</span>
                      <span className="flex-1">{point}</span>
                      <button type="button" className="text-xs text-[#ae2e24]" onClick={() => setAddPoints((current) => current.filter((_, i) => i !== index))}>
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="mt-1 flex gap-2">
                <TextInput
                  className="min-w-0 flex-1"
                  value={addPointInput}
                  onChange={(event) => setAddPointInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      const next = addPointInput.trim();
                      if (!next) return;
                      setAddPoints((current) => [...current, next]);
                      setAddPointInput("");
                    }
                  }}
                  placeholder="Add a point and press Enter"
                />
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => {
                    const next = addPointInput.trim();
                    if (!next) return;
                    setAddPoints((current) => [...current, next]);
                    setAddPointInput("");
                  }}
                >
                  Add
                </Button>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#44546f]">Checklist</p>
              {addTicks.length > 0 ? (
                <ul className="mt-1 space-y-1">
                  {addTicks.map((tick, index) => (
                    <li key={`${index}-${tick}`} className="flex items-center gap-2 rounded bg-[#f7f8f9] px-2.5 py-1.5 text-sm">
                      <span className="flex-1">{tick}</span>
                      <button type="button" className="text-xs text-[#ae2e24]" onClick={() => setAddTicks((current) => current.filter((_, i) => i !== index))}>
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="mt-1 flex gap-2">
                <TextInput
                  className="min-w-0 flex-1"
                  value={addTickInput}
                  onChange={(event) => setAddTickInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      const next = addTickInput.trim();
                      if (!next) return;
                      setAddTicks((current) => [...current, next]);
                      setAddTickInput("");
                    }
                  }}
                  placeholder="Add a checklist item"
                />
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => {
                    const next = addTickInput.trim();
                    if (!next) return;
                    setAddTicks((current) => [...current, next]);
                    setAddTickInput("");
                  }}
                >
                  Add
                </Button>
              </div>
            </div>
            <label className="text-xs font-semibold text-[#44546f]">
              Reference notes
              <textarea
                value={addRef}
                onChange={(event) => setAddRef(event.target.value)}
                rows={2}
                placeholder="Any references, examples, or instructions..."
                className="mt-1 w-full rounded-md border border-[#dfe1e6] px-2.5 py-2 text-sm font-normal text-[#172b4d] outline-none focus:border-[#0c66e4]"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#44546f]">
                Due date and time
                <input
                  type="datetime-local"
                  value={addDue}
                  onChange={(event) => setAddDue(event.target.value)}
                  className="mt-1 w-full rounded-md border border-[#dfe1e6] px-2 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-semibold text-[#44546f]">
                Reference link
                <TextInput className="mt-1" value={addRefUrl} onChange={(event) => setAddRefUrl(event.target.value)} placeholder="https://" />
              </label>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#44546f]">Image</p>
              <input
                ref={addImageInput}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (fileKind(file) !== "image") {
                    setToast("Choose an image.");
                    return;
                  }
                  if (file.size > 15 * 1024 * 1024) {
                    setToast("Images need to be under 15 MB.");
                    return;
                  }
                  setAddImage(file);
                  setAddImagePreview((current) => {
                    if (current) URL.revokeObjectURL(current);
                    return URL.createObjectURL(file);
                  });
                }}
              />
              <div className="mt-1 flex items-center gap-3">
                <Button type="button" variant="quiet" onClick={() => addImageInput.current?.click()}>
                  {addImage ? "Change image" : "Upload image"}
                </Button>
                {addImage ? (
                  <button
                    type="button"
                    className="text-sm text-[#ae2e24]"
                    onClick={() => {
                      setAddImage(null);
                      setAddImagePreview((current) => {
                        if (current) URL.revokeObjectURL(current);
                        return "";
                      });
                    }}
                  >
                    Remove
                  </button>
                ) : null}
              </div>
              {addImagePreview ? (
                // Local preview of the chosen file.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={addImagePreview} alt="" className="mt-2 h-28 w-full rounded-lg object-cover" />
              ) : null}
            </div>
            {isAdmin ? (
              <div>
                <p className="mb-1 text-sm font-medium">Who will do this</p>
                <BoardAccessList
                  members={tagPeople.filter((member) => member.role !== "owner")}
                  selectedIds={addAssignees}
                  onToggle={(id) => setAddAssignees((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))}
                />
              </div>
            ) : (
              <p className="text-sm text-[#5e6c84]">The super admin will approve this task, then choose who will do it.</p>
            )}
            <Button type="submit" disabled={addBusy}>
              {addBusy ? "Adding..." : "Add task"}
            </Button>
          </form>
        </Modal>
      ) : null}
      {accessOpen ? (
        <Modal title={`Access for ${board.title}`} onClose={() => setAccessOpen(false)}>
          <p className="text-sm text-[#5e6c84]">
            This list is only for this board. Other boards stay as they are. Tap a person, choose Member, Manager, or View only, then save.
          </p>
          <div className="mt-3">
            <BoardAccessList
              members={members}
              selectedIds={accessDraft}
              viewerIds={viewerDraft}
              managerIds={managerDraft}
              lockedId={auth.user.id}
              onToggle={(id) => {
                setAccessDraft((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
                setViewerDraft((current) => current.filter((item) => item !== id));
                setManagerDraft((current) => current.filter((item) => item !== id));
              }}
              onRole={(id, nextRole) => {
                setViewerDraft((current) => (nextRole === "viewer" ? (current.includes(id) ? current : [...current, id]) : current.filter((item) => item !== id)));
                setManagerDraft((current) => (nextRole === "manager" ? (current.includes(id) ? current : [...current, id]) : current.filter((item) => item !== id)));
              }}
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAccessOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={accessBusy || accessDraft.length === 0}
              onClick={() => {
                setAccessBusy(true);
                api
                  .updateBoard(board.id, { memberIds: accessDraft, viewerIds: viewerDraft, managerIds: managerDraft })
                  .then((saved) => {
                    live.updateBoard(saved);
                    setAccessOpen(false);
                    setToast("Access saved for this board only.");
                  })
                  .catch((error: unknown) => setToast(errorMessage(error)))
                  .finally(() => setAccessBusy(false));
              }}
            >
              {accessBusy ? "Saving..." : "Save access"}
            </Button>
          </div>
        </Modal>
      ) : null}
      {shareOpen ? (
        <Modal title="Share this board" onClose={() => setShareOpen(false)}>
          <p className="text-sm text-[#5e6c84]">
            Invite someone to this board only. Other boards are not shared. After they join, use Access to set Member, Manager, or View only.
          </p>
          <form
            className="mt-4 flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const email = inviteEmail.trim();
              if (!email) return;
              setShareBusy(true);
              api
                .invite(board.workspaceId, email, "member", board.id)
                .then((member) => {
                  setInviteEmail("");
                  setExtraMembers((current) => (current.some((item) => item.id === member.id) ? current.map((item) => (item.id === member.id ? member : item)) : [...current, member]));
                  setToast(member.emailSent ? `Invite emailed to ${member.email}.` : `Invite saved for ${member.email}. The email could not be sent.`);
                })
                .catch((error: unknown) => setToast(errorMessage(error)))
                .finally(() => setShareBusy(false));
            }}
          >
            <TextInput type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="name@althakeel.com" required />
            <Button type="submit" disabled={shareBusy}>
              {shareBusy ? "Sending..." : "Send invite"}
            </Button>
          </form>
          <ul className="mt-4 flex flex-col gap-2 border-t border-[#dfe1e6] pt-3">
            {[...members, ...extraMembers.filter((member) => !members.some((item) => item.id === member.id))].map((member) => (
              <li key={member.id} className="flex items-center gap-2">
                <Avatar name={member.name || member.email} photo={member.photo} size={28} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{member.name || member.email}</p>
                  <p className="truncate text-xs text-[#5e6c84]">{member.status === "pending" ? "Invite sent" : member.email}</p>
                </div>
                {member.status === "pending" && member.inviteToken ? (
                  <button
                    type="button"
                    className="text-xs font-medium text-[#0c66e4]"
                    onClick={() => {
                      const url = `${window.location.origin}/invite/${member.inviteToken}`;
                      void navigator.clipboard.writeText(url).then(
                        () => setToast("Invite link copied."),
                        () => setToast(url),
                      );
                    }}
                  >
                    Copy link
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </Modal>
      ) : null}
      {settingsOpen ? (
        <Modal
          title="Board settings"
          onClose={() => {
            setSettingsOpen(false);
            setDeleteName("");
            setDangerOpen(false);
          }}
        >
          <div className="flex flex-col gap-5">
            <section>
              <h3 className="text-sm font-semibold">Invite to this board</h3>
              <p className="mt-1 text-sm text-[#5e6c84]">They get an email, sign in with that address, and can open this board.</p>
              <form
                className="mt-3 flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const email = inviteEmail.trim();
                  if (!email) return;
                  setShareBusy(true);
                  api
                    .invite(board.workspaceId, email, "member", board.id)
                    .then((member) => {
                      setInviteEmail("");
                      setExtraMembers((current) =>
                        current.some((item) => item.id === member.id) ? current.map((item) => (item.id === member.id ? member : item)) : [...current, member],
                      );
                      setToast(member.emailSent ? `Invite emailed to ${member.email}.` : `Invite saved for ${member.email}. The email could not be sent.`);
                    })
                    .catch((error: unknown) => setToast(errorMessage(error)))
                    .finally(() => setShareBusy(false));
                }}
              >
                <TextInput type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="name@althakeel.com" required />
                <Button type="submit" disabled={shareBusy}>
                  {shareBusy ? "Sending..." : "Send invite"}
                </Button>
              </form>
            </section>
            <section>
              <h3 className="text-sm font-semibold">Who can open this board</h3>
              <p className="mt-1 text-sm text-[#5e6c84]">Use Access to choose Member, Manager, or View only for this board only.</p>
            </section>
            <section>
              <h3 className="text-sm font-semibold">About this board</h3>
              <TextArea
                className="mt-2"
                rows={2}
                value={descriptionDraft ?? board.description}
                placeholder="What is this board for?"
                onChange={(event) => setDescriptionDraft(event.target.value)}
                onBlur={() => {
                  const next = (descriptionDraft ?? board.description).trim();
                  setDescriptionDraft(null);
                  if (next === board.description) return;
                  api
                    .updateBoard(board.id, { description: next })
                    .then((saved) => live.updateBoard(saved))
                    .catch((error: unknown) => setToast(errorMessage(error)));
                }}
              />
            </section>
            <section>
              <h3 className="text-sm font-semibold">Color</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {BOARD_BACKGROUNDS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.name}
                    className="h-8 w-10 rounded"
                    style={{ backgroundColor: item.color, outline: !board.backgroundImage && item.color === board.background ? "2px solid #172b4d" : undefined, outlineOffset: 2 }}
                    onClick={() => {
                      api
                        .updateBoard(board.id, { background: item.color, backgroundImage: "" })
                        .then((saved) => live.updateBoard(saved))
                        .catch((error: unknown) => setToast(errorMessage(error)));
                    }}
                  />
                ))}
              </div>
              <h3 className="mt-4 text-sm font-semibold">Gradient</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {BOARD_GRADIENTS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.name}
                    className="h-8 w-14 rounded"
                    style={{ backgroundImage: item.value, outline: board.backgroundImage === item.value ? "2px solid #172b4d" : undefined, outlineOffset: 2 }}
                    onClick={() => {
                      api
                        .updateBoard(board.id, { backgroundImage: item.value })
                        .then((saved) => live.updateBoard(saved))
                        .catch((error: unknown) => setToast(errorMessage(error)));
                    }}
                  />
                ))}
              </div>
              <h3 className="mt-4 text-sm font-semibold">Image</h3>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button type="button" variant="quiet" disabled={uploadingBackground} onClick={() => backgroundFile.current?.click()}>
                  {uploadingBackground ? "Uploading..." : "Upload image"}
                </Button>
                {board.backgroundImage && !board.backgroundImage.startsWith("linear-gradient(") ? (
                  <button
                    type="button"
                    className="text-sm text-[#ae2e24]"
                    onClick={() => {
                      api
                        .updateBoard(board.id, { backgroundImage: "" })
                        .then((saved) => live.updateBoard(saved))
                        .catch((error: unknown) => setToast(errorMessage(error)));
                    }}
                  >
                    Remove image
                  </button>
                ) : null}
              </div>
              <input
                ref={backgroundFile}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (fileKind(file) !== "image") {
                    setToast("Choose an image.");
                    return;
                  }
                  if (file.size > 15 * 1024 * 1024) {
                    setToast("Images need to be under 15 MB.");
                    return;
                  }
                  setUploadingBackground(true);
                  api
                    .imageKitAuth()
                    .then((authParams) => {
                      const imagekit = new ImageKit({ publicKey: authParams.publicKey, urlEndpoint: authParams.urlEndpoint });
                      return imagekit.upload({
                        file,
                        fileName: file.name || "background",
                        signature: authParams.signature,
                        token: authParams.token,
                        expire: authParams.expire,
                        folder: `/boards/${board.id}/background`,
                        useUniqueFileName: true,
                      });
                    })
                    .then((uploaded) => api.updateBoard(board.id, { backgroundImage: uploaded.url }))
                    .then((saved) => live.updateBoard(saved))
                    .catch((error: unknown) => setToast(errorMessage(error)))
                    .finally(() => setUploadingBackground(false));
                }}
              />
              <p className="mt-2 text-xs text-[#5e6c84]">A photo covers the whole board. Color and gradient stay available if you remove it.</p>
            </section>
            {dangerOpen ? (
              <section className="rounded-lg border border-[#dfe1e6] p-3">
                <h3 className="text-sm font-semibold">{locked ? "Reopen board" : "Close board"}</h3>
                <p className="mt-1 text-sm text-[#5e6c84]">Closing pauses changes. Delete stays unavailable until the board is closed.</p>
                <Button
                  type="button"
                  className="mt-3"
                  variant={locked ? "primary" : "quiet"}
                  onClick={() => {
                    api
                      .updateBoard(board.id, { closed: !locked })
                      .then((saved) => {
                        live.updateBoard(saved);
                        setDeleteName("");
                      })
                      .catch((error: unknown) => setToast(errorMessage(error)));
                  }}
                >
                  {locked ? "Reopen board" : "Close board"}
                </Button>
                {locked ? (
                  <form
                    className="mt-4 flex flex-col gap-2 border-t border-[#dfe1e6] pt-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (deleteName.trim() !== board.title) return;
                      api
                        .deleteBoard(board.id)
                        .then(() => router.push(`/w/${board.workspaceId}`))
                        .catch((error: unknown) => setToast(errorMessage(error)));
                    }}
                  >
                    <p className="text-sm text-[#5e6c84]">Type “{board.title}” to delete this board. The admin can restore it for 7 days from Recently deleted.</p>
                    <TextInput value={deleteName} onChange={(event) => setDeleteName(event.target.value)} placeholder={board.title} />
                    <Button type="submit" variant="danger" disabled={deleteName.trim() !== board.title}>
                      Delete board
                    </Button>
                  </form>
                ) : null}
              </section>
            ) : (
              <button type="button" className="self-start text-xs text-[#5e6c84] underline" onClick={() => setDangerOpen(true)}>
                More options
              </button>
            )}
          </div>
        </Modal>
      ) : null}
      {openCard ? (
        <CardDialog
          key={openCard.id}
          card={openCard}
          lists={live.lists}
          members={tagPeople}
          comments={live.comments}
          role={role}
          currentUserId={auth.user.id}
          trackMutation={live.trackMutation}
          forgetMutation={live.forgetMutation}
          onCard={(card: Card) => live.setLists((current) => upsertCard(current, card))}
          onReviewed={(card) => {
            if (card.approval === "approved" && card.assigneeIds.length > 0) setView("approved");
            if (card.approval === "finalized") setView("finalized");
          }}
          onComments={live.setComments}
          canDelete={isAdmin}
          canReview={canReview}
          canGive={canGive}
          canManage={canGive}
          locked={locked}
          onClose={() => live.setOpenCardId(null)}
          onCopied={(card) => {
            live.setLists((current) => upsertCard(current, card));
            live.setOpenCardId(card.id);
            setToast("Card copied.");
          }}
          onDelete={(cardId) => {
            const clientMutationId = live.trackMutation();
            const snapshot = live.getLists();
            live.setLists((current) => current.map((list) => ({ ...list, cards: list.cards.filter((card) => card.id !== cardId) })));
            live.setOpenCardId(null);
            api.deleteCard(cardId, clientMutationId).then(() => setToast("Card deleted. The admin can restore it for 7 days from Recently deleted.")).catch((error: unknown) => {
              live.forgetMutation(clientMutationId);
              live.setLists(snapshot);
              setToast(errorMessage(error));
            });
          }}
        />
      ) : null}
      {toast || live.channelError ? <Toast message={toast || live.channelError || ""} onClose={() => setToast(null)} /> : null}
    </div>
  );
}

function CardQueryOpener({
  lists,
  loading,
  setOpenCardId,
}: {
  lists: List[];
  loading: boolean;
  setOpenCardId: (id: string | null) => void;
}) {
  const cardQuery = useSearchParams().get("card");
  const openedQuery = useRef("");

  useEffect(() => {
    if (!cardQuery || loading || openedQuery.current === cardQuery) return;
    const visible = lists.some((list) => list.cards.some((card) => card.id === cardQuery));
    if (!visible) return;
    openedQuery.current = cardQuery;
    setOpenCardId(cardQuery);
  }, [cardQuery, lists, loading, setOpenCardId]);

  return null;
}

function EmergencyMemberForm({
  fromWhom,
  note,
  startedAt,
  minutes,
  busy,
  tasks,
  onFromWhom,
  onNote,
  onStartedAt,
  onMinutes,
  onSubmit,
}: {
  fromWhom: string;
  note: string;
  startedAt: string;
  minutes: string;
  busy: boolean;
  tasks: Card[];
  onFromWhom: (value: string) => void;
  onNote: (value: string) => void;
  onStartedAt: (value: string) => void;
  onMinutes: (value: string) => void;
  onSubmit: () => void;
}) {
  const taken = Number(minutes);
  const canPreview = Number.isFinite(taken) && taken > 0;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className="text-sm text-[#44546f]">
        If someone gives you a task or emergency work, write who it was from, when, and how long it took. Only the super admin can see this form.
      </p>
      <label className="text-xs font-semibold text-[#44546f]">
        From whom
        <input
          value={fromWhom}
          onChange={(event) => onFromWhom(event.target.value)}
          placeholder="Name of the person"
          className="mt-1 w-full rounded-md border border-[#dfe1e6] px-2.5 py-1.5 text-sm font-normal"
        />
      </label>
      <label className="text-xs font-semibold text-[#44546f]">
        What work
        <textarea
          value={note}
          onChange={(event) => onNote(event.target.value)}
          rows={3}
          placeholder="What did they ask you to do?"
          className="mt-1 w-full resize-none rounded-md border border-[#dfe1e6] px-2.5 py-1.5 text-sm font-normal"
        />
      </label>
      <label className="text-xs font-semibold text-[#44546f]">
        Date and time
        <input
          type="datetime-local"
          value={startedAt}
          onChange={(event) => onStartedAt(event.target.value)}
          className="mt-1 w-full rounded-md border border-[#dfe1e6] px-2.5 py-1.5 text-sm font-normal"
        />
      </label>
      <label className="text-xs font-semibold text-[#44546f]">
        How many minutes it took
        <input
          value={minutes}
          onChange={(event) => onMinutes(event.target.value.replace(/[^\d]/g, "").slice(0, 4))}
          inputMode="numeric"
          placeholder="30"
          className="mt-1 w-full rounded-md border border-[#dfe1e6] px-2.5 py-1.5 text-sm font-normal"
        />
      </label>
      {tasks.length > 0 && canPreview ? (
        <div className="rounded-md bg-[#f7f8f9] p-2.5 text-sm text-[#172b4d]">
          <p className="text-xs font-semibold text-[#44546f]">Your current task time will move by {formatMinutes(taken)}</p>
          <ul className="mt-1 space-y-1">
            {tasks.map((card) => (
              <li key={card.id}>
                {card.title}: {formatDue(card.dueDate || "")} → {formatDue(addMinutesToDue(card.dueDate || "", taken))}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-xs text-[#5e6c84]">If you already have a timed task, its due time moves by the minutes you enter.</p>
      )}
      <button
        type="submit"
        disabled={busy || !fromWhom.trim() || !note.trim() || !startedAt || !canPreview}
        className="rounded-md bg-[#0c66e4] px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        {busy ? "Sending…" : "Send to super admin"}
      </button>
    </form>
  );
}

function EmergencyAdminList({ logs }: { logs: EmergencyLog[] }) {
  if (logs.length === 0) {
    return <p className="text-sm text-[#44546f]">No emergency work has been sent yet.</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {[...logs].reverse().map((log) => (
        <li key={log.id} className="rounded-md border border-[#dfe1e6] p-2.5 text-sm">
          <p className="font-semibold text-[#172b4d]">
            {log.userName} · {formatMinutes(log.minutes)}
          </p>
          <p className="mt-1 text-[#44546f]">From {log.fromWhom}</p>
          <p className="mt-1 text-[#172b4d]">{log.note}</p>
          <p className="mt-1 text-xs text-[#5e6c84]">{log.startedAt ? formatDue(log.startedAt) : ""}</p>
          {log.shifted.length > 0 ? (
            <ul className="mt-2 space-y-0.5 text-xs text-[#44546f]">
              {log.shifted.map((item) => (
                <li key={item.cardId}>
                  {item.title}: {formatDue(item.fromDue)} → {formatDue(item.toDue)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-[#5e6c84]">No open timed task was moved.</p>
          )}
        </li>
      ))}
    </ul>
  );
}
