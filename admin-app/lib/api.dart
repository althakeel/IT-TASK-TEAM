import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;
import 'package:uuid/uuid.dart';

import 'config.dart';
import 'models.dart';

class ApiException implements Exception {
  ApiException(this.message, [this.status = 0]);
  final String message;
  final int status;
  @override
  String toString() => message;
}

class ApiClient {
  ApiClient();

  final _uuid = const Uuid();
  String mutationId() => _uuid.v4();

  Future<String> _token() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) throw ApiException('Sign in required.', 401);
    final token = await user.getIdToken();
    if (token == null || token.isEmpty) throw ApiException('Sign in required.', 401);
    return token;
  }

  Future<dynamic> request(String path, {String method = 'GET', Object? body}) async {
    final base = await AppConfig.apiUrl();
    final token = await _token();
    final uri = Uri.parse('$base$path');
    final headers = {
      'Authorization': 'Bearer $token',
      if (body != null) 'Content-Type': 'application/json',
    };
    late http.Response response;
    try {
      switch (method) {
        case 'POST':
          response = await http.post(uri, headers: headers, body: body == null ? null : jsonEncode(body));
          break;
        case 'PATCH':
          response = await http.patch(uri, headers: headers, body: body == null ? null : jsonEncode(body));
          break;
        case 'DELETE':
          response = await http.delete(uri, headers: headers, body: body == null ? null : jsonEncode(body));
          break;
        default:
          response = await http.get(uri, headers: headers);
      }
    } catch (_) {
      throw ApiException('Cannot reach the API. Check the API address in Settings.');
    }
    final decoded = response.body.isEmpty ? <String, dynamic>{} : jsonDecode(response.body);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = decoded is Map && decoded['error'] is String ? decoded['error'] as String : 'Request failed.';
      throw ApiException(message, response.statusCode);
    }
    return decoded;
  }

  Future<AppUser> session() async {
    final data = await request('/api/auth/session', method: 'POST', body: {});
    return AppUser.fromJson(Map<String, dynamic>.from(data['user'] as Map));
  }

  Future<AppUser> updateProfile(String name) async {
    final data = await request('/api/me', method: 'PATCH', body: {'name': name});
    return AppUser.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<List<WorkspaceSummary>> workspaces() async {
    final data = await request('/api/workspaces') as List;
    return data.map((item) => WorkspaceSummary.fromJson(Map<String, dynamic>.from(item as Map))).toList();
  }

  Future<WorkspaceSummary> createWorkspace(String name) async {
    final data = await request('/api/workspaces', method: 'POST', body: {'name': name});
    return WorkspaceSummary.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<WorkspaceDetail> workspace(String id) async {
    final data = await request('/api/workspaces/$id');
    return WorkspaceDetail.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<void> renameWorkspace(String id, String name) async {
    await request('/api/workspaces/$id', method: 'PATCH', body: {'name': name});
  }

  Future<void> deleteWorkspace(String id) async {
    await request('/api/workspaces/$id', method: 'DELETE');
  }

  Future<void> invite(String workspaceId, String email, {String? boardId}) async {
    await request('/api/workspaces/$workspaceId/invites', method: 'POST', body: {
      'email': email,
      'role': 'member',
      if (boardId != null) 'boardId': boardId,
    });
  }

  Future<void> setRole(String workspaceId, String membershipId, String role) async {
    await request('/api/workspaces/$workspaceId/members/$membershipId', method: 'PATCH', body: {'role': role});
  }

  Future<void> removeMember(String workspaceId, String membershipId) async {
    await request('/api/workspaces/$workspaceId/members/$membershipId', method: 'DELETE');
  }

  Future<BoardSummary> createBoard(
    String workspaceId,
    String title, {
    List<String> memberIds = const [],
    List<String> viewerIds = const [],
    List<String> managerIds = const [],
  }) async {
    final data = await request('/api/workspaces/$workspaceId/boards', method: 'POST', body: {
      'title': title,
      'background': '#0079bf',
      'memberIds': memberIds,
      'viewerIds': viewerIds,
      'managerIds': managerIds,
    });
    return BoardSummary.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<BoardDetail> board(String id) async {
    final data = await request('/api/boards/$id');
    return BoardDetail.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<BoardSummary> updateBoard(String id, Map<String, dynamic> patch) async {
    final data = await request('/api/boards/$id', method: 'PATCH', body: patch);
    return BoardSummary.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<void> deleteBoard(String id) async {
    await request('/api/boards/$id', method: 'DELETE');
  }

  Future<BoardList> createList(String boardId, String title) async {
    final data = await request('/api/boards/$boardId/lists', method: 'POST', body: {
      'title': title,
      'clientMutationId': mutationId(),
    });
    return BoardList.fromJson({...Map<String, dynamic>.from(data as Map), 'cards': []});
  }

  Future<void> renameList(String listId, String title) async {
    await request('/api/lists/$listId', method: 'PATCH', body: {'title': title, 'clientMutationId': mutationId()});
  }

  Future<void> deleteList(String listId) async {
    await request('/api/lists/$listId', method: 'DELETE', body: {'clientMutationId': mutationId()});
  }

  Future<TaskCard> createCard(String listId, String title, {List<String> assigneeIds = const []}) async {
    final data = await request('/api/lists/$listId/cards', method: 'POST', body: {
      'title': title,
      'clientMutationId': mutationId(),
      'assigneeIds': assigneeIds,
    });
    return TaskCard.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<TaskCard> giveTask(String listId, Map<String, dynamic> body) async {
    final data = await request('/api/lists/$listId/give-task', method: 'POST', body: body);
    return TaskCard.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<TaskCard> updateCard(String cardId, Map<String, dynamic> patch) async {
    final data = await request('/api/cards/$cardId', method: 'PATCH', body: {
      ...patch,
      'clientMutationId': mutationId(),
    });
    return TaskCard.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<TaskCard> reviewCard(String cardId, String decision) async {
    final data = await request('/api/cards/$cardId/approval', method: 'POST', body: {'decision': decision});
    return TaskCard.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<TaskCard> handoff(String cardId, Map<String, dynamic> body) async {
    final data = await request('/api/cards/$cardId/handoff', method: 'POST', body: body);
    return TaskCard.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<TaskCard> reviewChange(String cardId, String decision) async {
    final data = await request('/api/cards/$cardId/change-request/review', method: 'POST', body: {'decision': decision});
    return TaskCard.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<TaskCard> addTime(String cardId, int minutes, String note) async {
    final data = await request('/api/cards/$cardId/time', method: 'POST', body: {'minutes': minutes, 'note': note});
    return TaskCard.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<void> deleteCard(String cardId) async {
    await request('/api/cards/$cardId', method: 'DELETE', body: {'clientMutationId': mutationId()});
  }

  Future<List<CommentItem>> comments(String cardId) async {
    final data = await request('/api/cards/$cardId/comments') as List;
    return data.map((item) => CommentItem.fromJson(Map<String, dynamic>.from(item as Map))).toList();
  }

  Future<CommentItem> addComment(String cardId, String text, {String channel = 'comment'}) async {
    final data = await request('/api/cards/$cardId/comments', method: 'POST', body: {
      'text': text,
      'channel': channel,
      'clientMutationId': mutationId(),
    });
    return CommentItem.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<List<AppNotification>> notifications() async {
    final data = await request('/api/notifications') as List;
    return data.map((item) => AppNotification.fromJson(Map<String, dynamic>.from(item as Map))).toList();
  }

  Future<void> readNotification(String id) async {
    await request('/api/notifications/$id/read', method: 'POST', body: {});
  }

  Future<void> readAllNotifications() async {
    await request('/api/notifications/read-all', method: 'POST', body: {});
  }

  Future<List<MemberKpis>> kpis() async {
    final data = await request('/api/kpis');
    final members = data is Map ? data['members'] : data;
    return (members as List).map((item) => MemberKpis.fromJson(Map<String, dynamic>.from(item as Map))).toList();
  }

  Future<List<TrashItem>> trash() async {
    final data = await request('/api/trash') as List;
    return data.map((item) => TrashItem.fromJson(Map<String, dynamic>.from(item as Map))).toList();
  }

  Future<void> restoreTrash(String kind, String id) async {
    await request('/api/trash/$kind/$id/restore', method: 'POST', body: {});
  }

  Future<ImageKitAuth> imageKitAuth() async {
    final data = await request('/api/imagekit/auth');
    return ImageKitAuth.fromJson(Map<String, dynamic>.from(data as Map));
  }

  Future<TaskCard> addAttachment(String cardId, Map<String, dynamic> body) async {
    final data = await request('/api/cards/$cardId/attachments', method: 'POST', body: {
      ...body,
      'clientMutationId': mutationId(),
    });
    return TaskCard.fromJson(Map<String, dynamic>.from(data as Map));
  }
}

final api = ApiClient();
