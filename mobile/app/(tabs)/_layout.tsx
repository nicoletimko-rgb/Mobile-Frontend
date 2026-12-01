import { Tabs } from 'expo-router';
import { ColorValue, Text } from 'react-native';
import { colors } from '../../components/ui';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) =>
  <Text style={{ color, fontSize: 20 }} accessible={false}>{glyph}</Text>;

export default function TabsLayout() {
  return <Tabs screenOptions={{ headerTitle: 'From Scratch', headerStyle: { backgroundColor: colors.paper },
    headerTintColor: colors.ink, tabBarActiveTintColor: colors.green, tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.card } }}>
    <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('⌂') }} />
    <Tabs.Screen name="kitchen" options={{ title: 'Kitchen', tabBarIcon: icon('▤') }} />
    <Tabs.Screen name="cookbook" options={{ title: 'Cookbook', tabBarIcon: icon('▧') }} />
    <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: icon('▦') }} />
    <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('•••') }} />
  </Tabs>;
}
