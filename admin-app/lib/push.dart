import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'models.dart';

class PushInbox {
  final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();
  Timer? _timer;
  bool _ready = false;
  bool _primed = false;
  final Set<String> _seen = {};

  static const _seenKey = 'seenNotificationIds';

  Future<void> init() async {
    if (_ready) return;
    const android = AndroidInitializationSettings('@mipmap/ic_launcher');
    await _plugin.initialize(settings: const InitializationSettings(android: android));
    await _plugin
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
        ?.requestNotificationsPermission();
    final prefs = await SharedPreferences.getInstance();
    _seen.addAll(prefs.getStringList(_seenKey) ?? const []);
    _ready = true;
  }

  Future<void> start() async {
    await init();
    _timer?.cancel();
    await check();
    _timer = Timer.periodic(const Duration(seconds: 6), (_) => check());
  }

  Future<void> stop() async {
    _timer?.cancel();
    _timer = null;
    _primed = false;
  }

  Future<void> check() async {
    if (!_ready) return;
    try {
      final rows = await api.notifications();
      if (!_primed) {
        for (final item in rows) {
          _seen.add(item.id);
        }
        _primed = true;
        await _saveSeen();
        return;
      }
      for (final item in rows.reversed) {
        if (_seen.contains(item.id)) continue;
        _seen.add(item.id);
        if (!item.read) await _show(item);
      }
      await _saveSeen();
    } catch (err) {
      debugPrint('Notification check failed: $err');
    }
  }

  Future<void> _show(AppNotification item) async {
    final android = AndroidNotificationDetails(
      'board_updates',
      'Board updates',
      channelDescription: 'Alerts when a task or board changes',
      importance: Importance.high,
      priority: Priority.high,
    );
    await _plugin.show(
      id: item.id.hashCode & 0x7fffffff,
      title: item.title,
      body: item.body,
      notificationDetails: NotificationDetails(android: android),
      payload: item.boardId,
    );
  }

  Future<void> _saveSeen() async {
    final prefs = await SharedPreferences.getInstance();
    final ids = _seen.toList();
    if (ids.length > 200) ids.removeRange(0, ids.length - 200);
    await prefs.setStringList(_seenKey, ids);
  }
}

final pushInbox = PushInbox();
