import 'package:flutter/material.dart';

import '../api.dart';
import '../config.dart';
import '../models.dart';
import '../session.dart';
import 'board_screen.dart';
import 'home_screen.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  List<AppNotification>? rows;
  String? error;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final next = await api.notifications();
      if (mounted) setState(() => rows = next);
    } catch (err) {
      if (mounted) setState(() => error = err.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Alerts'),
        actions: [
          TextButton(
            onPressed: () async {
              await api.readAllNotifications();
              await load();
            },
            child: const Text('Read all'),
          ),
        ],
      ),
      body: error != null
          ? Center(child: Text(error!))
          : rows == null
              ? const Center(child: CircularProgressIndicator())
              : ListView(
                  children: [
                    for (final item in rows!)
                      ListTile(
                        title: Text(item.title),
                        subtitle: Text(item.body),
                        trailing: item.read ? null : const Icon(Icons.circle, size: 10, color: Color(0xFF0C66E4)),
                        onTap: () async {
                          await api.readNotification(item.id);
                          if (item.boardId != null && context.mounted) {
                            await Navigator.push(context, MaterialPageRoute(builder: (_) => BoardScreen(boardId: item.boardId!)));
                          }
                          await load();
                        },
                      ),
                  ],
                ),
    );
  }
}

class KpisScreen extends StatefulWidget {
  const KpisScreen({super.key});

  @override
  State<KpisScreen> createState() => _KpisScreenState();
}

class _KpisScreenState extends State<KpisScreen> {
  List<MemberKpis>? rows;
  String? error;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final next = await api.kpis();
      if (mounted) setState(() => rows = next);
    } catch (err) {
      if (mounted) setState(() => error = err.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('KPIs'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))]),
      body: error != null
          ? Center(child: Text(error!))
          : rows == null
              ? const Center(child: CircularProgressIndicator())
              : ListView(
                  children: [
                    for (final member in rows!)
                      ListTile(
                        title: Text(member.name.isEmpty ? member.email : member.name),
                        subtitle: Text(
                          '${member.tasks} tasks · ${member.onTime} on time · ${member.late} late · ${member.overdue} overdue · ${member.open} open',
                        ),
                      ),
                  ],
                ),
    );
  }
}

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('More')),
      body: ListView(
        children: [
          ListTile(
            title: const Text('Profile'),
            subtitle: Text(session.user?.email ?? ''),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ProfileScreen())),
          ),
          ListTile(
            title: const Text('Recently deleted'),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const TrashScreen())),
          ),
          ListTile(
            title: const Text('API address'),
            subtitle: const Text('Use production or this computer'),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const SettingsScreen())),
          ),
          ListTile(
            title: const Text('Sign out'),
            onTap: () => session.signOut(),
          ),
        ],
      ),
    );
  }
}

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late final name = TextEditingController(text: session.user?.name ?? '');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            TextField(controller: name, decoration: const InputDecoration(labelText: 'Name', border: OutlineInputBorder())),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () async {
                try {
                  await api.updateProfile(name.text.trim());
                  await session.refresh();
                  if (mounted) Navigator.pop(context);
                } catch (err) {
                  if (mounted) showError(context, err);
                }
              },
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
  }
}

class TrashScreen extends StatefulWidget {
  const TrashScreen({super.key});

  @override
  State<TrashScreen> createState() => _TrashScreenState();
}

class _TrashScreenState extends State<TrashScreen> {
  List<TrashItem>? rows;
  String? error;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final next = await api.trash();
      if (mounted) setState(() => rows = next);
    } catch (err) {
      if (mounted) setState(() => error = err.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Recently deleted')),
      body: error != null
          ? Center(child: Text(error!))
          : rows == null
              ? const Center(child: CircularProgressIndicator())
              : ListView(
                  children: [
                    for (final item in rows!)
                      ListTile(
                        title: Text(item.title),
                        subtitle: Text('${item.kind} · ${item.detail} · ${item.daysLeft} days left'),
                        trailing: TextButton(
                          onPressed: () async {
                            try {
                              await api.restoreTrash(item.kind, item.id);
                              await load();
                            } catch (err) {
                              if (mounted) showError(context, err);
                            }
                          },
                          child: const Text('Restore'),
                        ),
                      ),
                  ],
                ),
    );
  }
}

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final controller = TextEditingController();

  @override
  void initState() {
    super.initState();
    AppConfig.apiUrl().then((value) {
      if (mounted) controller.text = value;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('API address')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(controller: controller, decoration: const InputDecoration(labelText: 'API URL', border: OutlineInputBorder())),
            const SizedBox(height: 8),
            const Text('Live site: https://task.althakeel.com\nUSB debugging: http://127.0.0.1:4000\nPhone on the same Wi-Fi: http://YOUR-PC-IP:4000\nAndroid emulator: http://10.0.2.2:4000'),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () async {
                await AppConfig.setApiUrl(controller.text);
                if (mounted) Navigator.pop(context);
              },
              child: const Text('Save'),
            ),
            TextButton(
              onPressed: () => setState(() => controller.text = productionApiUrl),
              child: const Text('Use live site'),
            ),
            TextButton(
              onPressed: () => setState(() => controller.text = 'http://127.0.0.1:4000'),
              child: const Text('Use this computer'),
            ),
          ],
        ),
      ),
    );
  }
}
