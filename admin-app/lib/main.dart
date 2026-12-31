import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';

import 'config.dart';
import 'push.dart';
import 'screens/home_screen.dart';
import 'screens/login_screen.dart';
import 'session.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(options: firebaseOptions);
  runApp(const AdminApp());
  unawaited(_bootstrap());
}

Future<void> _bootstrap() async {
  await AppConfig.resolve();
  await pushInbox.init();
  await session.start();
}

class AdminApp extends StatelessWidget {
  const AdminApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Althakeel Admin',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF0C66E4)),
        useMaterial3: true,
      ),
      home: AnimatedBuilder(
        animation: session,
        builder: (context, _) {
          if (session.loading && session.user == null) {
            return const Scaffold(body: Center(child: CircularProgressIndicator()));
          }
          if (session.user == null) return const LoginScreen();
          return const HomeScreen();
        },
      ),
    );
  }
}
