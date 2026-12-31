class AppUser {
  AppUser({
    required this.id,
    required this.email,
    required this.name,
    required this.photo,
    required this.isAdmin,
  });

  final String id;
  final String email;
  final String name;
  final String photo;
  final bool isAdmin;

  factory AppUser.fromJson(Map<String, dynamic> json) => AppUser(
        id: '${json['id'] ?? ''}',
        email: '${json['email'] ?? ''}',
        name: '${json['name'] ?? ''}',
        photo: '${json['photo'] ?? ''}',
        isAdmin: json['isAdmin'] == true,
      );
}

class Membership {
  Membership({
    required this.id,
    required this.workspaceId,
    required this.userId,
    required this.email,
    required this.name,
    required this.photo,
    required this.role,
    required this.status,
  });

  final String id;
  final String workspaceId;
  final String? userId;
  final String email;
  final String name;
  final String photo;
  final String role;
  final String status;

  factory Membership.fromJson(Map<String, dynamic> json) => Membership(
        id: '${json['id'] ?? ''}',
        workspaceId: '${json['workspaceId'] ?? ''}',
        userId: json['userId'] == null ? null : '${json['userId']}',
        email: '${json['email'] ?? ''}',
        name: '${json['name'] ?? ''}',
        photo: '${json['photo'] ?? ''}',
        role: '${json['role'] ?? 'member'}',
        status: '${json['status'] ?? 'pending'}',
      );
}

class BoardSummary {
  BoardSummary({
    required this.id,
    required this.workspaceId,
    required this.title,
    required this.background,
    required this.backgroundImage,
    required this.description,
    required this.closed,
    required this.memberIds,
    required this.viewerIds,
    required this.managerIds,
  });

  final String id;
  final String workspaceId;
  final String title;
  final String background;
  final String backgroundImage;
  final String description;
  final bool closed;
  final List<String> memberIds;
  final List<String> viewerIds;
  final List<String> managerIds;

  factory BoardSummary.fromJson(Map<String, dynamic> json) => BoardSummary(
        id: '${json['id'] ?? ''}',
        workspaceId: '${json['workspaceId'] ?? ''}',
        title: '${json['title'] ?? ''}',
        background: '${json['background'] ?? '#0079bf'}',
        backgroundImage: '${json['backgroundImage'] ?? ''}',
        description: '${json['description'] ?? ''}',
        closed: json['closed'] == true,
        memberIds: _ids(json['memberIds']),
        viewerIds: _ids(json['viewerIds']),
        managerIds: _ids(json['managerIds']),
      );
}

class WorkspaceSummary {
  WorkspaceSummary({
    required this.id,
    required this.name,
    required this.role,
    required this.memberCount,
    required this.boards,
  });

  final String id;
  final String name;
  final String role;
  final int memberCount;
  final List<BoardSummary> boards;

  factory WorkspaceSummary.fromJson(Map<String, dynamic> json) => WorkspaceSummary(
        id: '${json['id'] ?? ''}',
        name: '${json['name'] ?? ''}',
        role: '${json['role'] ?? 'member'}',
        memberCount: (json['memberCount'] as num?)?.toInt() ?? 0,
        boards: _maps(json['boards']).map(BoardSummary.fromJson).toList(),
      );
}

class WorkspaceDetail {
  WorkspaceDetail({
    required this.id,
    required this.name,
    required this.role,
    required this.members,
    required this.boards,
  });

  final String id;
  final String name;
  final String role;
  final List<Membership> members;
  final List<BoardSummary> boards;

  factory WorkspaceDetail.fromJson(Map<String, dynamic> json) => WorkspaceDetail(
        id: '${json['id'] ?? ''}',
        name: '${json['name'] ?? ''}',
        role: '${json['role'] ?? 'member'}',
        members: _maps(json['members']).map(Membership.fromJson).toList(),
        boards: _maps(json['boards']).map(BoardSummary.fromJson).toList(),
      );
}

class ChecklistItem {
  ChecklistItem({required this.id, required this.text, required this.done});
  final String id;
  final String text;
  final bool done;

  factory ChecklistItem.fromJson(Map<String, dynamic> json) => ChecklistItem(
        id: '${json['id'] ?? ''}',
        text: '${json['text'] ?? ''}',
        done: json['done'] == true,
      );

  Map<String, dynamic> toJson() => {'id': id, 'text': text, 'done': done};
}

class CardLink {
  CardLink({required this.id, required this.title, required this.url});
  final String id;
  final String title;
  final String url;
  factory CardLink.fromJson(Map<String, dynamic> json) => CardLink(
        id: '${json['id'] ?? ''}',
        title: '${json['title'] ?? ''}',
        url: '${json['url'] ?? ''}',
      );
}

class Attachment {
  Attachment({
    required this.id,
    required this.name,
    required this.url,
    required this.fileId,
    required this.type,
    required this.thumbnailUrl,
  });
  final String id;
  final String name;
  final String url;
  final String fileId;
  final String type;
  final String thumbnailUrl;
  factory Attachment.fromJson(Map<String, dynamic> json) => Attachment(
        id: '${json['id'] ?? ''}',
        name: '${json['name'] ?? ''}',
        url: '${json['url'] ?? ''}',
        fileId: '${json['fileId'] ?? ''}',
        type: '${json['type'] ?? 'image'}',
        thumbnailUrl: '${json['thumbnailUrl'] ?? json['url'] ?? ''}',
      );
}

class TimeLog {
  TimeLog({
    required this.id,
    required this.minutes,
    required this.note,
    required this.userName,
    required this.createdAt,
  });
  final String id;
  final int minutes;
  final String note;
  final String userName;
  final String createdAt;
  factory TimeLog.fromJson(Map<String, dynamic> json) => TimeLog(
        id: '${json['id'] ?? ''}',
        minutes: (json['minutes'] as num?)?.toInt() ?? 0,
        note: '${json['note'] ?? ''}',
        userName: '${json['userName'] ?? ''}',
        createdAt: '${json['createdAt'] ?? ''}',
      );
}

class HistoryEvent {
  HistoryEvent({
    required this.id,
    required this.action,
    required this.actorName,
    required this.detail,
    required this.createdAt,
  });
  final String id;
  final String action;
  final String actorName;
  final String detail;
  final String createdAt;
  factory HistoryEvent.fromJson(Map<String, dynamic> json) => HistoryEvent(
        id: '${json['id'] ?? ''}',
        action: '${json['action'] ?? ''}',
        actorName: '${json['actorName'] ?? ''}',
        detail: '${json['detail'] ?? ''}',
        createdAt: '${json['createdAt'] ?? ''}',
      );
}

class TimelineAppeal {
  TimelineAppeal({
    required this.requestedDueDate,
    required this.reason,
    required this.status,
  });
  final String requestedDueDate;
  final String reason;
  final String status;
  factory TimelineAppeal.fromJson(Map<String, dynamic> json) => TimelineAppeal(
        requestedDueDate: '${json['requestedDueDate'] ?? ''}',
        reason: '${json['reason'] ?? ''}',
        status: '${json['status'] ?? 'pending'}',
      );
}

class TaskHandoff {
  TaskHandoff({
    required this.fromUserId,
    required this.fromUserName,
    required this.status,
    required this.appeal,
  });
  final String fromUserId;
  final String fromUserName;
  final String status;
  final TimelineAppeal? appeal;
  factory TaskHandoff.fromJson(Map<String, dynamic> json) => TaskHandoff(
        fromUserId: '${json['fromUserId'] ?? ''}',
        fromUserName: '${json['fromUserName'] ?? ''}',
        status: '${json['status'] ?? ''}',
        appeal: json['appeal'] is Map ? TimelineAppeal.fromJson(Map<String, dynamic>.from(json['appeal'] as Map)) : null,
      );
}

class CardChangeRequest {
  CardChangeRequest({
    required this.note,
    required this.status,
    required this.requestedByName,
  });
  final String note;
  final String status;
  final String requestedByName;
  factory CardChangeRequest.fromJson(Map<String, dynamic> json) => CardChangeRequest(
        note: '${json['note'] ?? ''}',
        status: '${json['status'] ?? 'pending'}',
        requestedByName: '${json['requestedByName'] ?? 'Member'}',
      );
}

class TaskCard {
  TaskCard({
    required this.id,
    required this.listId,
    required this.boardId,
    required this.title,
    required this.description,
    required this.suggestions,
    required this.dueDate,
    required this.assigneeIds,
    required this.checklist,
    required this.attachments,
    required this.links,
    required this.timeLogs,
    required this.history,
    required this.approval,
    required this.handoff,
    required this.changeRequest,
  });

  final String id;
  final String listId;
  final String boardId;
  final String title;
  final String description;
  final String suggestions;
  final String? dueDate;
  final List<String> assigneeIds;
  final List<ChecklistItem> checklist;
  final List<Attachment> attachments;
  final List<CardLink> links;
  final List<TimeLog> timeLogs;
  final List<HistoryEvent> history;
  final String? approval;
  final TaskHandoff? handoff;
  final CardChangeRequest? changeRequest;

  factory TaskCard.fromJson(Map<String, dynamic> json) => TaskCard(
        id: '${json['id'] ?? ''}',
        listId: '${json['listId'] ?? ''}',
        boardId: '${json['boardId'] ?? ''}',
        title: '${json['title'] ?? ''}',
        description: '${json['description'] ?? ''}',
        suggestions: '${json['suggestions'] ?? ''}',
        dueDate: json['dueDate'] == null || '${json['dueDate']}'.isEmpty ? null : '${json['dueDate']}',
        assigneeIds: _ids(json['assigneeIds']),
        checklist: _maps(json['checklist']).map(ChecklistItem.fromJson).toList(),
        attachments: _maps(json['attachments']).map(Attachment.fromJson).toList(),
        links: _maps(json['links']).map(CardLink.fromJson).toList(),
        timeLogs: _maps(json['timeLogs']).map(TimeLog.fromJson).toList(),
        history: _maps(json['history']).map(HistoryEvent.fromJson).toList(),
        approval: json['approval'] == null ? null : '${json['approval']}',
        handoff: json['handoff'] is Map ? TaskHandoff.fromJson(Map<String, dynamic>.from(json['handoff'] as Map)) : null,
        changeRequest: json['changeRequest'] is Map
            ? CardChangeRequest.fromJson(Map<String, dynamic>.from(json['changeRequest'] as Map))
            : null,
      );
}

class BoardList {
  BoardList({
    required this.id,
    required this.boardId,
    required this.title,
    required this.cards,
  });
  final String id;
  final String boardId;
  final String title;
  final List<TaskCard> cards;
  factory BoardList.fromJson(Map<String, dynamic> json) => BoardList(
        id: '${json['id'] ?? ''}',
        boardId: '${json['boardId'] ?? ''}',
        title: '${json['title'] ?? ''}',
        cards: _maps(json['cards']).map(TaskCard.fromJson).toList(),
      );
}

class EmergencyShift {
  EmergencyShift({
    required this.cardId,
    required this.title,
    required this.fromDue,
    required this.toDue,
  });
  final String cardId;
  final String title;
  final String fromDue;
  final String toDue;
  factory EmergencyShift.fromJson(Map<String, dynamic> json) => EmergencyShift(
        cardId: '${json['cardId'] ?? ''}',
        title: '${json['title'] ?? ''}',
        fromDue: '${json['fromDue'] ?? ''}',
        toDue: '${json['toDue'] ?? ''}',
      );
}

class EmergencyLog {
  EmergencyLog({
    required this.id,
    required this.userName,
    required this.fromWhom,
    required this.note,
    required this.startedAt,
    required this.minutes,
    required this.shifted,
  });
  final String id;
  final String userName;
  final String fromWhom;
  final String note;
  final String startedAt;
  final int minutes;
  final List<EmergencyShift> shifted;
  factory EmergencyLog.fromJson(Map<String, dynamic> json) => EmergencyLog(
        id: '${json['id'] ?? ''}',
        userName: '${json['userName'] ?? 'Member'}',
        fromWhom: '${json['fromWhom'] ?? ''}',
        note: '${json['note'] ?? ''}',
        startedAt: '${json['startedAt'] ?? ''}',
        minutes: (json['minutes'] as num?)?.toInt() ?? 0,
        shifted: _maps(json['shifted']).map(EmergencyShift.fromJson).toList(),
      );
}

class BoardDetail {
  BoardDetail({
    required this.board,
    required this.lists,
    required this.members,
    required this.emergencyLogs,
  });
  final BoardSummary board;
  final List<BoardList> lists;
  final List<Membership> members;
  final List<EmergencyLog> emergencyLogs;
  factory BoardDetail.fromJson(Map<String, dynamic> json) => BoardDetail(
        board: BoardSummary.fromJson(Map<String, dynamic>.from(json['board'] as Map)),
        lists: _maps(json['lists']).map(BoardList.fromJson).toList(),
        members: _maps(json['members']).map(Membership.fromJson).toList(),
        emergencyLogs: _maps(json['emergencyLogs']).map(EmergencyLog.fromJson).toList(),
      );

  List<TaskCard> get allCards => lists.expand((list) => list.cards).toList();
}

class CommentItem {
  CommentItem({
    required this.id,
    required this.authorName,
    required this.text,
    required this.channel,
    required this.createdAt,
  });
  final String id;
  final String authorName;
  final String text;
  final String channel;
  final String createdAt;
  factory CommentItem.fromJson(Map<String, dynamic> json) => CommentItem(
        id: '${json['id'] ?? ''}',
        authorName: '${json['authorName'] ?? ''}',
        text: '${json['text'] ?? ''}',
        channel: '${json['channel'] ?? 'comment'}',
        createdAt: '${json['createdAt'] ?? ''}',
      );
}

class AppNotification {
  AppNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.boardId,
    required this.cardId,
    required this.read,
    required this.createdAt,
  });
  final String id;
  final String title;
  final String body;
  final String? boardId;
  final String? cardId;
  final bool read;
  final String createdAt;
  factory AppNotification.fromJson(Map<String, dynamic> json) => AppNotification(
        id: '${json['id'] ?? ''}',
        title: '${json['title'] ?? ''}',
        body: '${json['body'] ?? ''}',
        boardId: json['boardId'] == null ? null : '${json['boardId']}',
        cardId: json['cardId'] == null ? null : '${json['cardId']}',
        read: json['read'] == true,
        createdAt: '${json['createdAt'] ?? ''}',
      );
}

class TrashItem {
  TrashItem({
    required this.id,
    required this.kind,
    required this.title,
    required this.detail,
    required this.daysLeft,
  });
  final String id;
  final String kind;
  final String title;
  final String detail;
  final int daysLeft;
  factory TrashItem.fromJson(Map<String, dynamic> json) => TrashItem(
        id: '${json['id'] ?? ''}',
        kind: '${json['kind'] ?? ''}',
        title: '${json['title'] ?? ''}',
        detail: '${json['detail'] ?? ''}',
        daysLeft: (json['daysLeft'] as num?)?.toInt() ?? 0,
      );
}

class MemberKpis {
  MemberKpis({
    required this.userId,
    required this.name,
    required this.email,
    required this.tasks,
    required this.onTime,
    required this.late,
    required this.overdue,
    required this.open,
  });
  final String userId;
  final String name;
  final String email;
  final int tasks;
  final int onTime;
  final int late;
  final int overdue;
  final int open;
  factory MemberKpis.fromJson(Map<String, dynamic> json) => MemberKpis(
        userId: '${json['userId'] ?? ''}',
        name: '${json['name'] ?? ''}',
        email: '${json['email'] ?? ''}',
        tasks: (json['tasks'] as num?)?.toInt() ?? 0,
        onTime: (json['onTime'] as num?)?.toInt() ?? 0,
        late: (json['late'] as num?)?.toInt() ?? 0,
        overdue: (json['overdue'] as num?)?.toInt() ?? 0,
        open: (json['open'] as num?)?.toInt() ?? 0,
      );
}

class ImageKitAuth {
  ImageKitAuth({
    required this.token,
    required this.expire,
    required this.signature,
    required this.publicKey,
  });
  final String token;
  final int expire;
  final String signature;
  final String publicKey;
  factory ImageKitAuth.fromJson(Map<String, dynamic> json) => ImageKitAuth(
        token: '${json['token'] ?? ''}',
        expire: (json['expire'] as num?)?.toInt() ?? 0,
        signature: '${json['signature'] ?? ''}',
        publicKey: '${json['publicKey'] ?? ''}',
      );
}

List<String> _ids(dynamic value) =>
    value is List ? value.map((item) => '$item').where((item) => item.isNotEmpty).toList() : <String>[];

List<Map<String, dynamic>> _maps(dynamic value) => value is List
    ? value.whereType<Map>().map((item) => Map<String, dynamic>.from(item)).toList()
    : <Map<String, dynamic>>[];
