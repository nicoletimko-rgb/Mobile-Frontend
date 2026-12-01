import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, colors, Copy, Failure, Field, Heading, LoadStatus, Row, Screen, useResource, useSave } from '../components/ui';
import { api, cents, localDate, money, monday, plusDays, qty } from '../services/api';
import { Spending, Trip } from '../services/types';

type PriceGroup = { store: string; unit: string; package_size: string; latest_cents: number; average_cents: number; minimum_cents: number;
  prices: { date: string; cents_per_package: number }[] };

function Bars({ values }: { values: Record<string, number> }) {
  const entries = Object.entries(values);
  const max = Math.max(1, ...entries.map(([, amount]) => Math.abs(amount)));
  if (!entries.length) return <Copy muted>No confirmed spending in this date range.</Copy>;
  return <>{entries.map(([label, amount]) => <View key={label} style={{ gap: 5 }}>
    <Copy>{label} · {money(amount)}</Copy>
    <View accessible={false} style={{ borderRadius: 4, height: 8, width: `${Math.abs(amount) / max * 100}%`, backgroundColor: amount < 0 ? colors.error : colors.green }} />
  </View>)}</>;
}

export default function Budget() {
  const today = localDate();
  const [period, setPeriod] = useState<'week' | 'month' | 'year' | 'custom'>('week');
  const [customStart, setCustomStart] = useState(monday());
  const [customEnd, setCustomEnd] = useState(today);
  const [range, setRange] = useState({ start: monday(), end: plusDays(monday(), 6) });
  const [value, setValue] = useState('');
  const [ingredient, setIngredient] = useState('');
  const [prices, setPrices] = useState<{ name: string; groups: PriceGroup[] }>();
  const [open, setOpen] = useState<number>();
  const save = useSave();
  const { start, end } = range;
  const state = useResource(useCallback(() => Promise.all([
    api<Spending>('/analytics/spending?' + new URLSearchParams({ start, end }).toString()), api<Trip[]>('/shopping-trips?' + new URLSearchParams({ start, end }).toString()),
  ]), [start, end]));
  const [data, trips] = state.error ? [undefined, []] : state.data ?? [undefined, []];
  function select(next: typeof period) {
    setPeriod(next);
    const now = new Date();
    const last = localDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    if (next === 'week') setRange({ start: monday(), end: plusDays(monday(), 6) });
    if (next === 'month') setRange({ start: today.slice(0, 7) + '-01', end: last });
    if (next === 'year') setRange({ start: today.slice(0, 4) + '-01-01', end: today.slice(0, 4) + '-12-31' });
  }
  return <Screen title="Budget" caption={`${start} – ${end}${end > today ? ' · in progress' : ''}`}>
    <Row>{(['week', 'month', 'year', 'custom'] as const).map(item => <Button key={item} label={item[0].toUpperCase() + item.slice(1)}
      secondary={period !== item} onPress={() => select(item)} />)}</Row>
    {period === 'custom' && <Card>
      <Field label="Start (YYYY-MM-DD)" value={customStart} onChange={setCustomStart} />
      <Field label="End (YYYY-MM-DD)" value={customEnd} onChange={setCustomEnd} />
      <Button label="Apply range" onPress={() => setRange({ start: customStart, end: customEnd })} />
    </Card>}
    <Failure message={save.error} />
    <LoadStatus {...state} />
    {data && <>
      <Card tint>
        <Heading>{money(data.total_cents)} spent</Heading>
        <Copy>{data.trip_count} trips{data.trip_count ? ' · ' + money(Math.round(data.total_cents / data.trip_count)) + ' average' : ''}</Copy>
        {data.remaining_cents !== null && <Copy>{money(data.budget_cents ?? 0)} budget · {money(Math.abs(data.remaining_cents))} {data.remaining_cents < 0 ? 'over' : 'remaining'}</Copy>}
        {(period === 'week' || period === 'month') && <>
          <Field label={`${period === 'week' ? 'Weekly' : 'Monthly'} budget ($)`} numeric value={value} onChange={setValue} />
          <Button label="Save budget" disabled={save.pending} onPress={() => save.run(async () => {
            await api('/budgets', 'POST', { period, date: start, cents: cents(value) }); setValue(''); state.refresh();
          })} />
        </>}
      </Card>
      <Card><Heading>Spending by date</Heading><Bars values={data.daily} /></Card>
      <Card><Heading>Spending by category</Heading><Bars values={data.categories} /></Card>
      <Card><Heading>Spending by store</Heading><Bars values={data.stores} /></Card>
      <Card>
        <Heading>Package price history</Heading>
        <Field label="Ingredient name" value={ingredient} onChange={setIngredient} />
        <Button label="Find prices" secondary disabled={save.pending || !ingredient.trim()} onPress={() => save.run(async () => {
          const groups = await api<PriceGroup[]>('/analytics/price-history?name=' + encodeURIComponent(ingredient));
          setPrices({ name: ingredient, groups });
        })} />
        {prices && <Copy>{prices.name}{prices.groups.length ? ' · before trip-level discounts and tax' : ' · no confirmed package prices'}</Copy>}
        {prices?.groups.map(group => <Card key={JSON.stringify([group.store, group.unit, group.package_size])}>
          <Heading>{group.store} · {qty(group.package_size)} {group.unit}</Heading>
          <Copy>Latest {money(group.latest_cents)} · Average {money(group.average_cents)} · Minimum {money(group.minimum_cents)}</Copy>
          {group.prices.map((price, index) => <Copy key={index}>{price.date} · {money(price.cents_per_package)}</Copy>)}
        </Card>)}
      </Card>
      <Heading>Recent trips</Heading>
      {trips.filter(trip => trip.request.date >= start && trip.request.date <= end).map(trip => <Card key={trip.id}>
        <Heading>{trip.request.store}</Heading><Copy>{trip.request.date} · {money(trip.request.total_cents)}</Copy>
        <Button label={open === trip.id ? 'Hide purchases' : 'Show purchases'} secondary onPress={() => setOpen(open === trip.id ? undefined : trip.id)} />
        {open === trip.id && trip.request.items.map((item, index) => <Copy key={index}>{item.name} · {item.quantity} packages · {money(item.line_cents)}</Copy>)}
      </Card>)}
    </>}
  </Screen>;
}
