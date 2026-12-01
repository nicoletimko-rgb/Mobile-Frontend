import { router } from 'expo-router';
import { useCallback } from 'react';
import { Button, Card, Copy, Heading, LoadStatus, Row, Screen, useResource } from '../../components/ui';
import { api, localDate, money, qty } from '../../services/api';
import { Lot, Meal, Spending } from '../../services/types';

type Dashboard = { spending: Spending; meals: Meal[]; shopping_count: number; use_soon: Lot[] };

export default function Home() {
  const today = localDate();
  const state = useResource(useCallback(() => api<Dashboard>('/dashboard?today=' + today), [today]));
  const data = state.error ? undefined : state.data;
  return <Screen title="Your kitchen" caption={new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}>
    <LoadStatus {...state} />
    {data && <>
      <Card tint>
        <Heading>This week</Heading>
        <Copy>{money(data.spending.total_cents)} spent {data.spending.budget_cents === null ? '· Set a weekly budget' : 'of ' + money(data.spending.budget_cents)}</Copy>
        {data.spending.remaining_cents !== null && <Copy>{money(Math.abs(data.spending.remaining_cents))} {data.spending.remaining_cents < 0 ? 'over budget' : 'left'}</Copy>}
        <Row><Button label={`Shop · ${data.shopping_count} items`} onPress={() => router.push('/shop')} />
          <Button label="View budget" secondary onPress={() => router.push('/budget')} /></Row>
      </Card>
      <Card>
        <Heading>Today’s meals</Heading>
        {data.meals.length ? data.meals.map(meal => <Copy key={meal.id}>{meal.slot} · {meal.snapshot.title} · {meal.status}</Copy>) : <Copy muted>No meals planned for today.</Copy>}
        <Button label="Open meal plan" secondary onPress={() => router.push('/plan')} />
      </Card>
      <Card>
        <Heading>Use soon</Heading>
        {data.use_soon.length ? data.use_soon.map(lot => <Copy key={lot.id}>{lot.name} · {qty(lot.remaining)} {lot.unit} · {lot.expires}</Copy>) : <Copy muted>No dated stock due in the next three days.</Copy>}
        <Row><Button label="Add ingredient" secondary onPress={() => router.push({ pathname: '/kitchen', params: { add: '1' } })} />
          <Button label="Add recipe" secondary onPress={() => router.push({ pathname: '/cookbook', params: { add: '1' } })} /></Row>
      </Card>
    </>}
  </Screen>;
}
