import 'package:flutter/material.dart';

import '../api.dart';
import '../models.dart';
import 'board_screen.dart';
import 'home_screen.dart';

class WorkspaceScreen extends StatefulWidget {
  const WorkspaceScreen({super.key, required this.workspaceId});
  final String workspaceId;

  @override
  State<WorkspaceScreen> createState() => _WorkspaceScreenState();
}

class _WorkspaceScreenState extends State<WorkspaceScreen> {
  WorkspaceDetail? detail;
  String? error;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final next = await api.workspace(widget.workspaceId);
      if (mounted) setState(() => detail = next);
    } catch (err) {
      if (mounted) setState(() => error = err.toString());
    }
  }

  Future<void> createBoard() async {
    final title = await promptText(context, 'New board', 'Board title');
    if (title == null || title.isEmpty || detail == null) return;
    final memberIds = detail!.members.where((m) => m.userId != null).map((m) => m.userId!).toList();
    try {
      final board = await api.createBoard(widget.workspaceId, title, memberIds: memberIds);
      if (!mounted) return;
      await Navigator.push(context, MaterialPageRoute(builder: (_) => BoardScreen(boardId: board.id)));
      await load();
    } catch (err) {
      if (mounted) showError(context, err);
    }
  }

  Future<void> invite() async {
    final email = await promptText(context, 'Invite member', 'Email');
    if (email == null || email.isEmpty) return;
    try {
      await api.invite(widget.workspaceId, email);
      await load();
    } catch (err) {
      if (mounted) showError(context, err);
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = detail;
    return Scaffold(
      appBar: AppBar(
        title: Text(data?.name ?? 'Workspace'),
        actions: [
          IconButton(onPressed: invite, icon: const Icon(Icons.person_add_alt)),
          IconButton(
            onPressed: () async {
              final name = await promptText(context, 'Rename workspace', 'Name', initial: data?.name ?? '');
              if (name == null || name.isEmpty) return;
              try {
                await api.renameWorkspace(widget.workspaceId, name);
                await load();
              } catch (err) {
                if (mounted) showError(context, err);
              }
            },
            icon: const Icon(Icons.edit),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: createBoard,
        icon: const Icon(Icons.add),
        label: const Text('Board'),
      ),
      body: error != null
          ? Center(child: Text(error!))
          : data == null
              ? const Center(child: CircularProgressIndicator())
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    const Text('Boards', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                    for (final board in data.boards)
                      Card(
                        child: ListTile(
                          title: Text(board.title),
                          subtitle: Text(board.closed ? 'Closed' : 'Open'),
                          onTap: () async {
                            await Navigator.push(context, MaterialPageRoute(builder: (_) => BoardScreen(boardId: board.id)));
                            await load();
                          },
                        ),
                      ),
                    const SizedBox(height: 16),
                    const Text('People', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                    for (final member in data.members)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(member.name.isEmpty ? member.email : member.name),
                        subtitle: Text('${member.email} · ${member.role} · ${member.status}'),
                        trailing: member.role == 'owner'
                            ? null
                            : PopupMenuButton<String>(
                                onSelected: (value) async {
                                  try {
                                    if (value == 'remove') {
                                      await api.removeMember(widget.workspaceId, member.id);
                                    } else {
                                      await api.setRole(widget.workspaceId, member.id, value);
                                    }
                                    await load();
                                  } catch (err) {
                                    if (mounted) showError(context, err);
                                  }
                                },
                                itemBuilder: (_) => const [
                                  PopupMenuItem(value: 'manager', child: Text('Make manager')),
                                  PopupMenuItem(value: 'member', child: Text('Make member')),
                                  PopupMenuItem(value: 'remove', child: Text('Remove')),
                                ],
                              ),
                      ),
                    const SizedBox(height: 24),
                    OutlinedButton(
                      onPressed: () async {
                        final typed = await promptText(context, 'Delete workspace', 'Type the workspace name');
                        if (typed != data.name) return;
                        try {
                          await api.deleteWorkspace(widget.workspaceId);
                          if (mounted) Navigator.pop(context);
                        } catch (err) {
                          if (mounted) showError(context, err);
                        }
                      },
                      child: const Text('Delete workspace'),
                    ),
                  ],
                ),
    );
  }
}

Future<void> openBoard(BuildContext context, String boardId) {
  return Navigator.push(context, MaterialPageRoute(builder: (_) => BoardScreen(boardId: boardId)));
}
