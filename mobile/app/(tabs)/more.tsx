import { router } from 'expo-router';
import { Button, Card, Copy, Screen } from '../../components/ui';

export default function More() {
  return <Screen title="More">
    <Card><Copy>Review your list and record a shopping trip.</Copy><Button label="Shop" onPress={() => router.push('/shop')} /></Card>
    <Card><Copy>View actual spending, trip history and grocery budgets.</Copy><Button label="Budget" onPress={() => router.push('/budget')} /></Card>
  </Screen>;
}
