import 'package:flutter/material.dart';

import '../config.dart';
import '../session.dart';
import 'extras.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final email = TextEditingController(text: adminEmail);
  final password = TextEditingController();
  bool busy = false;
  String apiAddress = '';

  @override
  void initState() {
    super.initState();
    AppConfig.resolve().then((value) {
      if (mounted) setState(() => apiAddress = value);
    });
  }

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    setState(() => busy = true);
    await session.signIn(email.text, password.text);
    if (mounted) setState(() => busy = false);
  }

  Future<void> google() async {
    setState(() => busy = true);
    await session.signInWithGoogle();
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: session,
      builder: (context, _) {
        return Scaffold(
          body: SafeArea(
            child: ListView(
              padding: const EdgeInsets.all(24),
              children: [
                const SizedBox(height: 48),
                const Text('Althakeel Admin', style: TextStyle(fontSize: 28, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                const Text('Sign in as the super admin to manage every board from this phone.'),
                const SizedBox(height: 24),
                TextField(
                  controller: email,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(labelText: 'Email', border: OutlineInputBorder()),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: password,
                  obscureText: true,
                  decoration: const InputDecoration(labelText: 'Password', border: OutlineInputBorder()),
                  onSubmitted: (_) => submit(),
                ),
                if (session.error != null) ...[
                  const SizedBox(height: 12),
                  Text(session.error!, style: const TextStyle(color: Color(0xFFAE2E24))),
                ],
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: busy ? null : submit,
                  child: Text(busy ? 'Signing in…' : 'Sign in'),
                ),
                const SizedBox(height: 12),
                OutlinedButton(
                  onPressed: busy ? null : google,
                  child: const Text('Continue with Google'),
                ),
                const SizedBox(height: 24),
                TextButton(
                  onPressed: () async {
                    await Navigator.push(context, MaterialPageRoute(builder: (_) => const SettingsScreen()));
                    final next = await AppConfig.apiUrl();
                    if (mounted) setState(() => apiAddress = next);
                  },
                  child: Text(apiAddress.isEmpty ? 'API address' : 'API: $apiAddress'),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
