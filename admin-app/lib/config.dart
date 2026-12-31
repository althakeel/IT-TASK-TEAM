import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

const adminEmail = 'althakeel.com@gmail.com';
const productionApiUrl = 'https://task.althakeel.com';

FirebaseOptions get firebaseOptions {
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
    return const FirebaseOptions(
      apiKey: 'AIzaSyA7lioXbmAH-hGjLrlJq4d0Ilfw9BDNBHk',
      appId: '1:995321721484:android:07b7f7de902506a5f601a9',
      messagingSenderId: '995321721484',
      projectId: 'it-team-11f9a',
      storageBucket: 'it-team-11f9a.firebasestorage.app',
    );
  }
  return const FirebaseOptions(
    apiKey: 'AIzaSyBjUXdc-blnX2RYACnlGXFSa-Vn86gzYQY',
    appId: '1:995321721484:web:3bf566f3bc470ff1f601a9',
    messagingSenderId: '995321721484',
    projectId: 'it-team-11f9a',
    authDomain: 'it-team-11f9a.firebaseapp.com',
    storageBucket: 'it-team-11f9a.firebasestorage.app',
  );
}

String defaultApiUrl() {
  if (kIsWeb) return productionApiUrl;
  switch (defaultTargetPlatform) {
    case TargetPlatform.android:
      return productionApiUrl;
    default:
      return 'http://localhost:4000';
  }
}

List<String> apiCandidates() {
  if (kIsWeb) return [productionApiUrl];
  switch (defaultTargetPlatform) {
    case TargetPlatform.android:
      return [
        productionApiUrl,
        'http://127.0.0.1:4000',
        'http://10.0.2.2:4000',
      ];
    default:
      return ['http://localhost:4000', productionApiUrl];
  }
}

class AppConfig {
  static const _apiKey = 'apiUrl';

  static Future<String> apiUrl() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_apiKey) ?? defaultApiUrl();
  }

  static Future<void> setApiUrl(String value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_apiKey, value.trim().replaceAll(RegExp(r'/$'), ''));
  }

  static Future<String> resolve() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_apiKey);
    final candidates = <String>[
      if (saved != null && saved.isNotEmpty) saved,
      ...apiCandidates(),
    ];
    final unique = <String>[];
    for (final candidate in candidates) {
      if (!unique.contains(candidate)) unique.add(candidate);
    }
    final checks = await Future.wait(unique.map((candidate) async => MapEntry(candidate, await _reachable(candidate))));
    for (final check in checks) {
      if (check.value) {
        await setApiUrl(check.key);
        return check.key;
      }
    }
    return saved ?? defaultApiUrl();
  }

  static Future<bool> _reachable(String base) async {
    try {
      final response = await http.get(Uri.parse('$base/api/health')).timeout(const Duration(seconds: 2));
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }
}
