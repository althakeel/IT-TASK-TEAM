import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'config.dart';
import 'models.dart';
import 'push.dart';

class Session extends ChangeNotifier {
  AppUser? user;
  String? error;
  bool loading = true;

  static const _userKey = 'cachedAdminUser';

  Future<void> start() async {
    await _restoreCache();
    FirebaseAuth.instance.authStateChanges().listen((firebaseUser) async {
      if (firebaseUser == null) {
        user = null;
        loading = false;
        await _clearCache();
        await pushInbox.stop();
        notifyListeners();
        return;
      }
      await refresh();
    });
  }

  Future<void> refresh() async {
    if (user == null) loading = true;
    error = null;
    notifyListeners();
    try {
      final next = await api.session();
      if (!next.isAdmin) {
        await FirebaseAuth.instance.signOut();
        user = null;
        error = 'This app is only for the super admin.';
        await _clearCache();
        await pushInbox.stop();
      } else {
        user = next;
        await _saveCache(next);
        await pushInbox.start();
      }
    } catch (err) {
      error = err.toString();
      final firebaseUser = FirebaseAuth.instance.currentUser;
      if (firebaseUser == null) {
        user = null;
        await pushInbox.stop();
      } else if (user == null) {
        await _restoreCache();
        if (user != null) await pushInbox.start();
      }
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> signIn(String email, String password) async {
    error = null;
    notifyListeners();
    try {
      await FirebaseAuth.instance.signInWithEmailAndPassword(email: email.trim(), password: password);
      await refresh();
    } on FirebaseAuthException catch (err) {
      error = err.message ?? 'Could not sign in.';
      notifyListeners();
    }
  }

  Future<void> signInWithGoogle() async {
    error = null;
    notifyListeners();
    try {
      final provider = GoogleAuthProvider();
      provider.addScope('email');
      provider.setCustomParameters({'prompt': 'select_account'});
      await FirebaseAuth.instance.signInWithProvider(provider);
      await refresh();
    } on FirebaseAuthException catch (err) {
      final raw = '${err.code} ${err.message}';
      error = raw.contains('INVALID_APP_ID') || raw.contains('invalid-app')
          ? 'Google sign-in is not registered for this phone yet. Use the email and password for now.'
          : (err.message ?? 'Google sign-in failed.');
      notifyListeners();
    } catch (err) {
      error = err.toString();
      notifyListeners();
    }
  }

  Future<void> signOut() async {
    await pushInbox.stop();
    await FirebaseAuth.instance.signOut();
    user = null;
    await _clearCache();
    notifyListeners();
  }

  Future<void> _restoreCache() async {
    final firebaseUser = FirebaseAuth.instance.currentUser;
    if (firebaseUser == null) return;
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_userKey);
    if (raw == null || raw.isEmpty) return;
    try {
      final cached = AppUser.fromJson(Map<String, dynamic>.from(jsonDecode(raw) as Map));
      if (cached.isAdmin && cached.email.toLowerCase() == adminEmail) {
        user = cached;
        loading = false;
        notifyListeners();
      }
    } catch (_) {}
  }

  Future<void> _saveCache(AppUser next) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _userKey,
      jsonEncode({
        'id': next.id,
        'email': next.email,
        'name': next.name,
        'photo': next.photo,
        'isAdmin': next.isAdmin,
      }),
    );
  }

  Future<void> _clearCache() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_userKey);
  }
}

final session = Session();
