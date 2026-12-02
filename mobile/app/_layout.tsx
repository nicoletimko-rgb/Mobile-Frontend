import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../components/ui';

export default function Layout() {
  return <>
    <StatusBar style="dark" />
    <Stack screenOptions={{ headerStyle: { backgroundColor: colors.softBlue }, headerTintColor: colors.accent, contentStyle: { backgroundColor: colors.paper } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="shop" options={{ title: 'Shopping list' }} />
      <Stack.Screen name="budget" options={{ title: 'Grocery spending' }} />
    </Stack>
  </>;
}
