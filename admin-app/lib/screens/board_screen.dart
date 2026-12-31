import 'package:flutter/material.dart';

import '../api.dart';
import '../models.dart';
import 'card_screen.dart';
import 'home_screen.dart';

class BoardScreen extends StatefulWidget {
  const BoardScreen({super.key, required this.boardId});
  final String boardId;

  @override
  State<BoardScreen> createState() => _BoardScreenState();
}

class _BoardScreenState extends State<BoardScreen> {
  BoardDetail? detail;
  String? error;
  String view = 'board';

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final next = await api.board(widget.boardId);
      if (mounted) setState(() => detail = next);
    } catch (err) {
      if (mounted) setState(() => error = err.toString());
    }
  }

  List<TaskCard> visibleCards(BoardDetail data) {
    final cards = data.allCards;
    if (view == 'review') return cards.where((card) => card.approval == 'pending' || card.approval == 'rejected').toList();
    if (view == 'approved') return cards.where((card) => card.approval == 'approved').toList();
    if (view == 'done') return cards.where((card) => card.approval == 'finalized').toList();
    return cards.where((card) => card.approval != 'pending' && card.approval != 'rejected').toList();
  }

  Future<void> addTask() async {
    final data = detail;
    if (data == null || data.lists.isEmpty) {
      final title = await promptText(context, 'New list', 'List title');
      if (title == null || title.isEmpty) return;
      await api.createList(widget.boardId, title);
      await load();
    }
    if (!mounted || detail == null || detail!.lists.isEmpty) return;
    final created = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => AddTaskScreen(detail: detail!)),
    );
    if (created == true) await load();
  }

  @override
  Widget build(BuildContext context) {
    final data = detail;
    return Scaffold(
      appBar: AppBar(
        title: Text(data?.board.title ?? 'Board'),
        actions: [
          IconButton(onPressed: load, icon: const Icon(Icons.refresh)),
          PopupMenuButton<String>(
            onSelected: (value) async {
              if (data == null) return;
              try {
                if (value == 'list') {
                  final title = await promptText(context, 'New list', 'List title');
                  if (title == null || title.isEmpty) return;
                  await api.createList(widget.boardId, title);
                } else if (value == 'rename') {
                  final title = await promptText(context, 'Rename board', 'Title', initial: data.board.title);
                  if (title == null || title.isEmpty) return;
                  await api.updateBoard(widget.boardId, {'title': title});
                } else if (value == 'access') {
                  await Navigator.push(context, MaterialPageRoute(builder: (_) => AccessScreen(detail: data)));
                } else if (value == 'invite') {
                  final email = await promptText(context, 'Invite to this board', 'Email');
                  if (email == null || email.isEmpty) return;
                  await api.invite(data.board.workspaceId, email, boardId: data.board.id);
                } else if (value == 'score') {
                  await Navigator.push(context, MaterialPageRoute(builder: (_) => ScorecardScreen(detail: data)));
                } else if (value == 'emergency') {
                  await Navigator.push(context, MaterialPageRoute(builder: (_) => EmergencyScreen(logs: data.emergencyLogs)));
                } else if (value == 'close') {
                  await api.updateBoard(widget.boardId, {'closed': !data.board.closed});
                } else if (value == 'delete') {
                  final typed = await promptText(context, 'Delete board', 'Type the board title');
                  if (typed != data.board.title) return;
                  await api.deleteBoard(widget.boardId);
                  if (mounted) Navigator.pop(context);
                  return;
                }
                await load();
              } catch (err) {
                if (mounted) showError(context, err);
              }
            },
            itemBuilder: (_) => [
              const PopupMenuItem(value: 'list', child: Text('Add list')),
              const PopupMenuItem(value: 'rename', child: Text('Rename board')),
              const PopupMenuItem(value: 'access', child: Text('Access')),
              const PopupMenuItem(value: 'invite', child: Text('Invite')),
              const PopupMenuItem(value: 'score', child: Text('Scorecard')),
              const PopupMenuItem(value: 'emergency', child: Text('Emergency')),
              PopupMenuItem(value: 'close', child: Text(data?.board.closed == true ? 'Reopen board' : 'Close board')),
              const PopupMenuItem(value: 'delete', child: Text('Delete board')),
            ],
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: addTask,
        icon: const Icon(Icons.add),
        label: const Text('Add task'),
      ),
      body: error != null
          ? Center(child: Text(error!))
          : data == null
              ? const Center(child: CircularProgressIndicator())
              : Column(
                  children: [
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                      child: Row(
                        children: [
                          for (final item in const [
                            ['board', 'Board'],
                            ['review', 'Review'],
                            ['approved', 'Approved'],
                            ['done', 'Done'],
                          ])
                            Padding(
                              padding: const EdgeInsets.only(right: 8),
                              child: ChoiceChip(
                                label: Text(item[1]),
                                selected: view == item[0],
                                onSelected: (_) => setState(() => view = item[0]),
                              ),
                            ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: RefreshIndicator(
                        onRefresh: load,
                        child: ListView(
                          padding: const EdgeInsets.all(12),
                          children: [
                            for (final list in data.lists) ...[
                              Padding(
                                padding: const EdgeInsets.only(top: 8, bottom: 4),
                                child: Text(list.title, style: const TextStyle(fontWeight: FontWeight.w700)),
                              ),
                              for (final card in list.cards.where((card) => visibleCards(data).any((item) => item.id == card.id)))
                                Card(
                                  child: ListTile(
                                    title: Text(card.title),
                                    subtitle: Text(_cardSubtitle(card, data.members)),
                                    onTap: () async {
                                      await Navigator.push(
                                        context,
                                        MaterialPageRoute(builder: (_) => CardScreen(card: card, detail: data)),
                                      );
                                      await load();
                                    },
                                  ),
                                ),
                            ],
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
    );
  }
}

String _cardSubtitle(TaskCard card, List<Membership> members) {
  final names = card.assigneeIds
      .map((id) => members.cast<Membership?>().firstWhere((m) => m?.userId == id, orElse: () => null)?.name ?? 'Member')
      .join(', ');
  final bits = <String>[
    if (card.approval != null) card.approval!,
    if (card.dueDate != null) card.dueDate!,
    if (names.isNotEmpty) names,
  ];
  return bits.isEmpty ? 'No people yet' : bits.join(' · ');
}

class AddTaskScreen extends StatefulWidget {
  const AddTaskScreen({super.key, required this.detail});
  final BoardDetail detail;

  @override
  State<AddTaskScreen> createState() => _AddTaskScreenState();
}

class _AddTaskScreenState extends State<AddTaskScreen> {
  final title = TextEditingController();
  final description = TextEditingController();
  final due = TextEditingController();
  late String listId = widget.detail.lists.first.id;
  final selected = <String>{};
  bool busy = false;

  @override
  Widget build(BuildContext context) {
    final people = widget.detail.members.where((m) => m.status == 'active' && m.userId != null && !widget.detail.board.viewerIds.contains(m.userId)).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('Add task')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: title, decoration: const InputDecoration(labelText: 'Title', border: OutlineInputBorder())),
          const SizedBox(height: 12),
          TextField(controller: description, maxLines: 4, decoration: const InputDecoration(labelText: 'Description', border: OutlineInputBorder())),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: listId,
            items: [for (final list in widget.detail.lists) DropdownMenuItem(value: list.id, child: Text(list.title))],
            onChanged: (value) => setState(() => listId = value ?? listId),
            decoration: const InputDecoration(labelText: 'List', border: OutlineInputBorder()),
          ),
          const SizedBox(height: 12),
          TextField(controller: due, decoration: const InputDecoration(labelText: 'Due YYYY-MM-DD or YYYY-MM-DDTHH:mm', border: OutlineInputBorder())),
          const SizedBox(height: 12),
          const Text('Who will do this', style: TextStyle(fontWeight: FontWeight.w700)),
          for (final member in people)
            CheckboxListTile(
              value: selected.contains(member.userId),
              title: Text(member.name.isEmpty ? member.email : member.name),
              onChanged: (checked) => setState(() {
                if (checked == true) {
                  selected.add(member.userId!);
                } else {
                  selected.remove(member.userId);
                }
              }),
            ),
          FilledButton(
            onPressed: busy
                ? null
                : () async {
                    if (title.text.trim().isEmpty) return;
                    setState(() => busy = true);
                    try {
                      if (selected.isNotEmpty) {
                        await api.giveTask(listId, {
                          'title': title.text.trim(),
                          'description': description.text.trim(),
                          'assigneeIds': selected.toList(),
                          if (due.text.trim().isNotEmpty) 'dueDate': due.text.trim(),
                        });
                      } else {
                        final card = await api.createCard(listId, title.text.trim());
                        if (description.text.trim().isNotEmpty || due.text.trim().isNotEmpty) {
                          await api.updateCard(card.id, {
                            'description': description.text.trim(),
                            if (due.text.trim().isNotEmpty) 'dueDate': due.text.trim(),
                          });
                        }
                      }
                      if (mounted) Navigator.pop(context, true);
                    } catch (err) {
                      if (mounted) showError(context, err);
                    } finally {
                      if (mounted) setState(() => busy = false);
                    }
                  },
            child: Text(busy ? 'Adding…' : 'Add task'),
          ),
        ],
      ),
    );
  }
}

class AccessScreen extends StatefulWidget {
  const AccessScreen({super.key, required this.detail});
  final BoardDetail detail;

  @override
  State<AccessScreen> createState() => _AccessScreenState();
}

class _AccessScreenState extends State<AccessScreen> {
  late final memberIds = {...widget.detail.board.memberIds};
  late final viewerIds = {...widget.detail.board.viewerIds};
  late final managerIds = {...widget.detail.board.managerIds};

  @override
  Widget build(BuildContext context) {
    final people = widget.detail.members.where((m) => m.userId != null && m.status == 'active').toList();
    return Scaffold(
      appBar: AppBar(title: Text('Access for ${widget.detail.board.title}')),
      body: ListView(
        children: [
          for (final member in people)
            ListTile(
              title: Text(member.name.isEmpty ? member.email : member.name),
              subtitle: Text(
                !memberIds.contains(member.userId)
                    ? 'No access'
                    : viewerIds.contains(member.userId)
                        ? 'View only'
                        : managerIds.contains(member.userId)
                            ? 'Manager'
                            : 'Member',
              ),
              trailing: DropdownButton<String>(
                value: !memberIds.contains(member.userId)
                    ? 'none'
                    : viewerIds.contains(member.userId)
                        ? 'viewer'
                        : managerIds.contains(member.userId)
                            ? 'manager'
                            : 'member',
                items: const [
                  DropdownMenuItem(value: 'none', child: Text('No access')),
                  DropdownMenuItem(value: 'member', child: Text('Member')),
                  DropdownMenuItem(value: 'manager', child: Text('Manager')),
                  DropdownMenuItem(value: 'viewer', child: Text('View only')),
                ],
                onChanged: (value) {
                  final id = member.userId!;
                  setState(() {
                    memberIds.remove(id);
                    viewerIds.remove(id);
                    managerIds.remove(id);
                    if (value == 'member' || value == 'manager' || value == 'viewer') memberIds.add(id);
                    if (value == 'manager') managerIds.add(id);
                    if (value == 'viewer') viewerIds.add(id);
                  });
                },
              ),
            ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: FilledButton(
              onPressed: () async {
                try {
                  await api.updateBoard(widget.detail.board.id, {
                    'memberIds': memberIds.toList(),
                    'viewerIds': viewerIds.toList(),
                    'managerIds': managerIds.toList(),
                  });
                  if (mounted) Navigator.pop(context);
                } catch (err) {
                  if (mounted) showError(context, err);
                }
              },
              child: const Text('Save access'),
            ),
          ),
        ],
      ),
    );
  }
}

class ScorecardScreen extends StatelessWidget {
  const ScorecardScreen({super.key, required this.detail});
  final BoardDetail detail;

  @override
  Widget build(BuildContext context) {
    final people = detail.members.where((m) => m.userId != null).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('Scorecard')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          for (final member in people) _scoreTile(member),
        ],
      ),
    );
  }

  Widget _scoreTile(Membership member) {
    final cards = detail.allCards.where((card) => card.assigneeIds.contains(member.userId)).toList();
    final done = cards.where((card) => card.approval == 'finalized' || card.handoff?.status == 'approved').length;
    final onTime = cards.where((card) {
      if (card.approval != 'finalized' && card.handoff?.status != 'approved') return false;
      return card.dueDate == null;
    }).length;
    final pct = cards.isEmpty ? 0 : ((done / cards.length) * 100).round();
    return Card(
      child: ListTile(
        title: Text(member.name.isEmpty ? member.email : member.name),
        subtitle: Text('${cards.length} tasks · $done done · $pct% complete · $onTime with no due date finished'),
      ),
    );
  }
}

class EmergencyScreen extends StatelessWidget {
  const EmergencyScreen({super.key, required this.logs});
  final List<EmergencyLog> logs;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Emergency work')),
      body: logs.isEmpty
          ? const Center(child: Text('No emergency work has been sent yet.'))
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                for (final log in logs.reversed)
                  Card(
                    child: ListTile(
                      title: Text('${log.userName} · ${log.minutes} min'),
                      subtitle: Text('From ${log.fromWhom}\n${log.note}\n${log.startedAt}'),
                      isThreeLine: true,
                    ),
                  ),
              ],
            ),
    );
  }
}
