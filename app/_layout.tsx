import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export const unstable_settings = {
  anchor: 'index',
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
      <SafeAreaProvider>
        <ThemeProvider value={DarkTheme}>
          {/* Varsayılan Android geçişi yerine yalnızca opaklık; devam geçişleri (resume) anlık */}
          <Stack
            screenOptions={({ route }) => ({
              headerShown: false,
              contentStyle: { backgroundColor: '#000' },
              animation: (route.params as { resume?: string } | undefined)?.resume ? 'none' : 'fade',
            })}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="flashcards" />
            <Stack.Screen name="matching" />
            <Stack.Screen name="success" />
            <Stack.Screen name="reading" />
            <Stack.Screen name="review" />
            <Stack.Screen name="onboarding" />
          </Stack>
          <StatusBar style="light" />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
