import 'package:flutter/material.dart';

import '../api.dart';
import '../models.dart';
import '../push.dart';
import '../session.dart';
import 'extras.dart';
import 'workspace_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with WidgetsBindingObserver {
  List<WorkspaceSummary>? workspaces;
  String? error;
  int tab = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    load();
    pushInbox.start();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      pushInbox.check();
      load();
    }
  }

  Future<void> load() async {
    setState(() => error = null);
    try {
      final rows = await api.workspaces();
      if (mounted) setState(() => workspaces = rows);
    } catch (err) {
      if (mounted) setState(() => error = err.toString());
    }
  }

  Future<void> createWorkspace() async {
    final name = await promptText(context, 'New workspace', 'Workspace name');
    if (name == null || name.isEmpty) return;
    try {
      await api.createWorkspace(name);
      await load();
    } catch (err) {
      if (mounted) showError(context, err);
    }
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      _boardsTab(),
      const KpisScreen(),
      const NotificationsScreen(),
      const MoreScreen(),
    ];
    return Scaffold(
      body: pages[tab],
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (index) => setState(() => tab = index),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.dashboard_outlined), label: 'Boards'),
          NavigationDestination(icon: Icon(Icons.insights_outlined), label: 'KPIs'),
          NavigationDestination(icon: Icon(Icons.notifications_outlined), label: 'Alerts'),
          NavigationDestination(icon: Icon(Icons.more_horiz), label: 'More'),
        ],
      ),
    );
  }

  Widget _boardsTab() {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Boards'),
        actions: [
          IconButton(onPressed: load, icon: const Icon(Icons.refresh)),
          IconButton(onPressed: () => session.signOut(), icon: const Icon(Icons.logout)),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: createWorkspace,
        icon: const Icon(Icons.add),
        label: const Text('Workspace'),
      ),
      body: error != null
          ? Center(child: Text(error!))
          : workspaces == null
              ? const Center(child: CircularProgressIndicator())
              : RefreshIndicator(
                  onRefresh: load,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      for (final workspace in workspaces!) ...[
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(workspace.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                          subtitle: Text('${workspace.memberCount} people · ${workspace.boards.length} boards'),
                          trailing: const Icon(Icons.chevron_right),
                          onTap: () async {
                            await Navigator.push(context, MaterialPageRoute(builder: (_) => WorkspaceScreen(workspaceId: workspace.id)));
                            await load();
                          },
                        ),
                        for (final board in workspace.boards)
                          Card(
                            child: ListTile(
                              title: Text(board.title),
                              subtitle: Text(board.closed ? 'Closed' : 'Open'),
                              onTap: () => openBoard(context, board.id),
                            ),
                          ),
                        const SizedBox(height: 12),
                      ],
                    ],
                  ),
                ),
    );
  }
}

Future<String?> promptText(BuildContext context, String title, String label, {String initial = ''}) async {
  final controller = TextEditingController(text: initial);
  return showDialog<String>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: TextField(controller: controller, decoration: InputDecoration(labelText: label), autofocus: true),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
        FilledButton(onPressed: () => Navigator.pop(context, controller.text.trim()), child: const Text('Save')),
      ],
    ),
  );
}

void showError(BuildContext context, Object error) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
}
