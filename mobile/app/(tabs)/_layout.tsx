import { Tabs } from 'expo-router';
import { ColorValue, Text } from 'react-native';
import { colors } from '../../components/ui';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) =>
  <Text style={{ color, fontSize: 20 }} accessible={false}>{glyph}</Text>;

export default function TabsLayout() {
  return <Tabs screenOptions={{ headerTitle: 'A Pinch of Planning', headerStyle: { backgroundColor: colors.softBlue },
    headerTitleStyle: { fontWeight: '700' }, headerTintColor: colors.ink, tabBarActiveTintColor: colors.accent,
    tabBarInactiveTintColor: colors.muted, tabBarActiveBackgroundColor: colors.pink,
    tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.rule } }}>
    <Tabs.Screen name="index" options={{ title: 'Budget', tabBarIcon: icon('$') }} />
    <Tabs.Screen name="kitchen" options={{ title: 'Shop', tabBarIcon: icon('▤') }} />
    <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: icon('▦') }} />
    <Tabs.Screen name="cookbook" options={{ title: 'Cookbook', tabBarIcon: icon('▧') }} />
  </Tabs>;
}
