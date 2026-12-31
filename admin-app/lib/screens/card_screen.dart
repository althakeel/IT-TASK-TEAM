import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:http/http.dart' as http;
import 'dart:convert';

import '../api.dart';
import '../models.dart';
import 'home_screen.dart';

class CardScreen extends StatefulWidget {
  const CardScreen({super.key, required this.card, required this.detail});
  final TaskCard card;
  final BoardDetail detail;

  @override
  State<CardScreen> createState() => _CardScreenState();
}

class _CardScreenState extends State<CardScreen> {
  late TaskCard card = widget.card;
  late final title = TextEditingController(text: card.title);
  late final description = TextEditingController(text: card.description);
  late final suggestions = TextEditingController(text: card.suggestions);
  List<CommentItem> comments = [];
  final comment = TextEditingController();
  bool busy = false;

  @override
  void initState() {
    super.initState();
    loadComments();
  }

  Future<void> loadComments() async {
    try {
      final rows = await api.comments(card.id);
      if (mounted) setState(() => comments = rows);
    } catch (_) {}
  }

  Future<void> run(Future<TaskCard> Function() action) async {
    setState(() => busy = true);
    try {
      final saved = await action();
      if (mounted) setState(() => card = saved);
    } catch (err) {
      if (mounted) showError(context, err);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final people = widget.detail.members.where((m) => m.userId != null && m.status == 'active').toList();
    final waitingApproval = card.approval == 'pending' || card.approval == 'rejected';
    return Scaffold(
      appBar: AppBar(
        title: const Text('Task'),
        actions: [
          IconButton(
            onPressed: () async {
              try {
                await api.deleteCard(card.id);
                if (mounted) Navigator.pop(context);
              } catch (err) {
                if (mounted) showError(context, err);
              }
            },
            icon: const Icon(Icons.delete_outline),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: title, decoration: const InputDecoration(labelText: 'Title', border: OutlineInputBorder())),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: busy ? null : () => run(() => api.updateCard(card.id, {'title': title.text.trim()})),
            child: const Text('Save title'),
          ),
          const SizedBox(height: 16),
          if (card.approval != null)
            Text('Status: ${card.approval}', style: const TextStyle(fontWeight: FontWeight.w700)),
          if (waitingApproval)
            const Padding(
              padding: EdgeInsets.only(top: 8),
              child: Text('Approve this task first. Then choose who will do it.'),
            ),
          Wrap(
            spacing: 8,
            children: [
              if (card.approval == 'pending' || card.approval == 'rejected')
                FilledButton(onPressed: () => run(() => api.reviewCard(card.id, 'approved')), child: const Text('Approve')),
              if (card.approval == 'pending')
                OutlinedButton(onPressed: () => run(() => api.reviewCard(card.id, 'rejected')), child: const Text('Reject')),
              if (card.approval == 'approved')
                FilledButton(onPressed: () => run(() => api.reviewCard(card.id, 'finalized')), child: const Text('Mark Done')),
            ],
          ),
          if (card.changeRequest != null) ...[
            const SizedBox(height: 16),
            Text('Member request · ${card.changeRequest!.requestedByName}', style: const TextStyle(fontWeight: FontWeight.w700)),
            Text(card.changeRequest!.note),
            if (card.changeRequest!.status == 'pending')
              Wrap(
                spacing: 8,
                children: [
                  FilledButton(onPressed: () => run(() => api.reviewChange(card.id, 'approved')), child: const Text('Approve request')),
                  OutlinedButton(onPressed: () => run(() => api.reviewChange(card.id, 'rejected')), child: const Text('Reject request')),
                ],
              ),
          ],
          if (card.handoff != null) ...[
            const SizedBox(height: 16),
            Text('Given by ${card.handoff!.fromUserName} · ${card.handoff!.status}'),
            if (card.handoff!.status == 'submitted')
              Wrap(
                spacing: 8,
                children: [
                  FilledButton(onPressed: () => run(() => api.handoff(card.id, {'action': 'approve'})), child: const Text('Approve work')),
                  OutlinedButton(
                    onPressed: () => run(() => api.handoff(card.id, {'action': 'request_changes'})),
                    child: const Text('Request changes'),
                  ),
                ],
              ),
            if (card.handoff!.appeal?.status == 'pending') ...[
              Text('Timeline appeal: ${card.handoff!.appeal!.requestedDueDate}'),
              Text(card.handoff!.appeal!.reason),
              Wrap(
                spacing: 8,
                children: [
                  FilledButton(onPressed: () => run(() => api.handoff(card.id, {'action': 'approve_appeal'})), child: const Text('Approve appeal')),
                  OutlinedButton(onPressed: () => run(() => api.handoff(card.id, {'action': 'reject_appeal'})), child: const Text('Reject appeal')),
                ],
              ),
            ],
            TextButton(
              onPressed: () => run(() => api.handoff(card.id, {'action': 'cancel'})),
              child: const Text('Cancel given task'),
            ),
          ],
          const SizedBox(height: 16),
          TextField(controller: description, maxLines: 4, decoration: const InputDecoration(labelText: 'Work notes', border: OutlineInputBorder())),
          TextButton(
            onPressed: () => run(() => api.updateCard(card.id, {'description': description.text})),
            child: const Text('Save notes'),
          ),
          TextField(controller: suggestions, maxLines: 3, decoration: const InputDecoration(labelText: 'Suggestions', border: OutlineInputBorder())),
          TextButton(
            onPressed: () => run(() => api.updateCard(card.id, {'suggestions': suggestions.text})),
            child: const Text('Save suggestions'),
          ),
          const SizedBox(height: 8),
          const Text('People', style: TextStyle(fontWeight: FontWeight.w700)),
          for (final member in people)
            CheckboxListTile(
              value: card.assigneeIds.contains(member.userId),
              title: Text(member.name.isEmpty ? member.email : member.name),
              onChanged: waitingApproval
                  ? null
                  : (checked) {
                      final next = [...card.assigneeIds];
                      if (checked == true) {
                        next.add(member.userId!);
                      } else {
                        next.remove(member.userId);
                      }
                      run(() => api.updateCard(card.id, {'assigneeIds': next.toSet().toList()}));
                    },
            ),
          if (card.assigneeIds.isNotEmpty && card.handoff == null)
            FilledButton(
              onPressed: () => run(() => api.handoff(card.id, {'action': 'give', 'assigneeIds': card.assigneeIds})),
              child: const Text('Give task and send email'),
            ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: card.listId,
            items: [for (final list in widget.detail.lists) DropdownMenuItem(value: list.id, child: Text(list.title))],
            onChanged: (value) {
              if (value != null) run(() => api.updateCard(card.id, {'listId': value}));
            },
            decoration: const InputDecoration(labelText: 'List', border: OutlineInputBorder()),
          ),
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(card.dueDate ?? 'No due date'),
            trailing: const Icon(Icons.schedule),
            onTap: () async {
              final next = await promptText(context, 'Due date', 'YYYY-MM-DDTHH:mm', initial: card.dueDate ?? '');
              if (next == null) return;
              await run(() => api.updateCard(card.id, {'dueDate': next.isEmpty ? null : next}));
            },
          ),
          const Text('Checklist', style: TextStyle(fontWeight: FontWeight.w700)),
          for (final item in card.checklist)
            CheckboxListTile(
              value: item.done,
              title: Text(item.text),
              onChanged: (checked) {
                final next = card.checklist
                    .map((row) => row.id == item.id ? {'id': row.id, 'text': row.text, 'done': checked == true} : row.toJson())
                    .toList();
                run(() => api.updateCard(card.id, {'checklist': next}));
              },
            ),
          TextButton(
            onPressed: () async {
              final text = await promptText(context, 'Checklist item', 'Item');
              if (text == null || text.isEmpty) return;
              final next = [
                ...card.checklist.map((item) => item.toJson()),
                {'text': text, 'done': false},
              ];
              await run(() => api.updateCard(card.id, {'checklist': next}));
            },
            child: const Text('Add checklist item'),
          ),
          const Text('Time', style: TextStyle(fontWeight: FontWeight.w700)),
          for (final log in card.timeLogs.reversed)
            ListTile(contentPadding: EdgeInsets.zero, title: Text('${log.minutes} min · ${log.userName}'), subtitle: Text(log.note)),
          Wrap(
            spacing: 8,
            children: [
              for (final minutes in [15, 30, 60])
                OutlinedButton(onPressed: () => run(() => api.addTime(card.id, minutes, '')), child: Text('+$minutes min')),
            ],
          ),
          const SizedBox(height: 12),
          const Text('Files', style: TextStyle(fontWeight: FontWeight.w700)),
          for (final file in card.attachments) ListTile(contentPadding: EdgeInsets.zero, title: Text(file.name), subtitle: Text(file.url)),
          OutlinedButton(
            onPressed: () async {
              final picked = await ImagePicker().pickImage(source: ImageSource.gallery);
              if (picked == null) return;
              try {
                final auth = await api.imageKitAuth();
                final request = http.MultipartRequest('POST', Uri.parse('https://upload.imagekit.io/api/v1/files/upload'));
                request.fields.addAll({
                  'publicKey': auth.publicKey,
                  'signature': auth.signature,
                  'token': auth.token,
                  'expire': '${auth.expire}',
                  'fileName': picked.name,
                  'folder': '/boards/${card.boardId}',
                  'useUniqueFileName': 'true',
                });
                request.files.add(await http.MultipartFile.fromPath('file', picked.path, filename: picked.name));
                final uploaded = await request.send();
                final body = jsonDecode(await uploaded.stream.bytesToString()) as Map<String, dynamic>;
                if (uploaded.statusCode >= 300) throw ApiException('${body['message'] ?? 'Upload failed.'}');
                await run(() => api.addAttachment(card.id, {
                      'name': body['name'] ?? picked.name,
                      'url': body['url'],
                      'fileId': body['fileId'],
                      'type': 'image',
                      'thumbnailUrl': body['thumbnailUrl'] ?? body['url'],
                    }));
              } catch (err) {
                if (mounted) showError(context, err);
              }
            },
            child: const Text('Attach image'),
          ),
          const SizedBox(height: 16),
          const Text('Comments', style: TextStyle(fontWeight: FontWeight.w700)),
          for (final item in comments.where((row) => row.channel != 'chat'))
            ListTile(contentPadding: EdgeInsets.zero, title: Text(item.authorName), subtitle: Text(item.text)),
          TextField(controller: comment, decoration: const InputDecoration(labelText: 'Write a comment', border: OutlineInputBorder())),
          TextButton(
            onPressed: () async {
              if (comment.text.trim().isEmpty) return;
              try {
                await api.addComment(card.id, comment.text.trim());
                comment.clear();
                await loadComments();
              } catch (err) {
                if (mounted) showError(context, err);
              }
            },
            child: const Text('Send comment'),
          ),
          const Text('History', style: TextStyle(fontWeight: FontWeight.w700)),
          for (final entry in card.history.reversed)
            ListTile(contentPadding: EdgeInsets.zero, title: Text('${entry.action} · ${entry.actorName}'), subtitle: Text(entry.detail)),
        ],
      ),
    );
  }
}
