import { randomUUID } from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Button, Card, colors, Copy, Failure, Field, Heading, LoadStatus, Row, Screen, useResource, useSave } from '../../components/ui';
import { api, cents, localDate, money, monday, plusDays } from '../../services/api';
import { Spending, Trip } from '../../services/types';

type DateRange = { start: string; end: string };
type ReceiptTrip = Trip & { has_receipt?: boolean };
type ChartBar = { label: string; amount: number };

const localNoon = (date: string) => new Date(date + 'T12:00:00');
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const shortMonth = new Intl.DateTimeFormat('en-US', { month: 'short' });
const fullDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const spending = ({ start, end }: DateRange) => api<Spending>('/analytics/spending?' + new URLSearchParams({ start, end }));
const receiptUrl = (id: number) => process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') + `/shopping-trips/${id}/receipt`;

function weeklyBars(daily: Spending['daily'], start: string, end: string): ChartBar[] {
  const bars: ChartBar[] = [];
  for (let day = start; day <= end; ) {
    const sunday = plusDays(monday(day), 6);
    const last = sunday < end ? sunday : end;
    let amount = 0;
    for (let date = day; date <= last; date = plusDays(date, 1)) amount += daily[date] ?? 0;
    bars.push({ label: shortDate.format(localNoon(day)) + ' – ' + shortDate.format(localNoon(last)), amount });
    day = plusDays(last, 1);
  }
  return bars;
}

function monthlyBars(daily: Spending['daily'], year: number): ChartBar[] {
  const totals = Array<number>(12).fill(0);
  for (const [date, amount] of Object.entries(daily)) totals[Number(date.slice(5, 7)) - 1] += amount;
  return totals.map((amount, month) => ({ label: shortMonth.format(new Date(year, month, 1)), amount }));
}

function Bars({ bars }: { bars: ChartBar[] }) {
  const max = Math.max(1, ...bars.map(bar => bar.amount));
  return <>{bars.map(({ label, amount }) => <View key={label} style={styles.barRow}>
    <View style={styles.barLabel}><Copy muted>{label}</Copy></View>
    <View style={styles.track} accessible={false}>
      <View style={[styles.bar, { width: `${amount / max * 100}%` }]} />
    </View>
    <Copy>{money(amount)}</Copy>
  </View>)}</>;
}

function ReceiptImage({ uri }: { uri: string }) {
  const [ratio, setRatio] = useState(1);
  const [failed, setFailed] = useState(false);
  if (failed) return <Failure message="Could not load the receipt photo." />;
  return <Image source={{ uri }} accessible accessibilityLabel="Receipt photo" resizeMode="contain"
    style={{ width: '100%', aspectRatio: ratio }}
    onLoad={({ nativeEvent: { source } }) => {
      if (source.width > 0 && source.height > 0) setRatio(source.width / source.height);
    }} onError={() => setFailed(true)} />;
}

async function pickReceiptPhoto() {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.7 });
  if (result.canceled) return;
  const asset = result.assets[0];
  const photo = asset?.base64;
  if (!photo) throw new Error('Could not read that receipt photo.');
  const bytes = photo.length * 3 / 4 - (photo.endsWith('==') ? 2 : photo.endsWith('=') ? 1 : 0);
  if (bytes > 5 * 1024 * 1024) throw new Error('Choose a receipt photo under 5 MB.');
  return { ...asset, base64: photo };
}

export default function Budget() {
  const today = localDate();
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const month = Number(today.slice(5, 7));
  const weekStart = monday(today);
  const weekEnd = plusDays(weekStart, 6);
  const monthStart = localDate(new Date(year, month - 1, 1));
  const monthEnd = localDate(new Date(year, month, 0));
  const start = year + '-01-01';
  const end = year + '-12-31';
  const [goal, setGoal] = useState('');
  const [tripDate, setTripDate] = useState(today);
  const [tripTotal, setTripTotal] = useState('');
  const [receipt, setReceipt] = useState<ImagePicker.ImagePickerAsset>();
  const [tripKey, setTripKey] = useState(randomUUID);
  const [open, setOpen] = useState<number>();
  const [editing, setEditing] = useState<{ id: number; total: string }>();
  const goalSave = useSave();
  const tripSave = useSave();
  const editSave = useSave();

  const weeklyGoal = useResource(useCallback(() => spending({ start: weekStart, end: weekEnd }), [weekStart, weekEnd]));
  const history = useResource(useCallback(async () => {
    const query = new URLSearchParams({ start, end }).toString();
    const [totals, trips] = await Promise.all([
      spending({ start, end }), api<ReceiptTrip[]>('/shopping-trips?' + query),
    ]);
    return { start, end, totals, trips };
  }, [start, end]));
  const currentHistory = !history.error && history.data?.start === start && history.data.end === end ? history.data : undefined;
  const savedGoal = weeklyGoal.data?.budget_cents;

  // My work: Budget Bar
  function budgetPercent(spent: number, goal: number | null | undefined){
    if (goal == null || goal <= 0){
      return null;
    }
    return spent / goal * 100;
  }

  // React component that is passed spent and goal
  function BudgetBar({spent, goal}: { spent: number; goal: number | null | undefined; }){
    // get percent of spent out of goal
    const percent = budgetPercent(spent, goal);
    // if no goal
    if (percent == null) return null;

    // only one bar so do not need map or key={label}
    // fill bar to 100 if > 100 and make red, otherwise green
    return <View style={styles.barRow}>
      <View style={styles.barLabel}><Copy muted>Used: {Math.round(percent)}%</Copy></View>
      <View style={styles.track} accessible={false}>
        <View style={[styles.bar, { width: `${Math.min(percent, 100)}%`, backgroundColor: percent > 100 ? colors.error : '#487FA5'}]} />
      </View>
      <Copy>{money(spent)}</Copy>
    </View>
  }

  // End of Budget bar

  function changeYear(offset: number) {
    setOpen(undefined);
    setEditing(undefined);
    setYear(current => current + offset);
  }

  async function chooseReceipt() {
    const asset = await pickReceiptPhoto();
    if (!asset) return;
    setReceipt(asset);
    setTripKey(randomUUID());
  }

  async function attachReceipt(id: number) {
    const asset = await pickReceiptPhoto();
    if (!asset) return;
    await api(`/shopping-trips/${id}`, 'PATCH', { receipt_base64: asset.base64 });
    setOpen(id);
    history.refresh();
  }

  async function saveReceipt() {
    const date = tripDate.trim();
    const trip = await api<ReceiptTrip>('/shopping-trips/receipts', 'POST', {
      key: tripKey, date, total_cents: cents(tripTotal), receipt_base64: receipt?.base64,
    });
    setYear(Number(trip.request.date.slice(0, 4)));
    setOpen(trip.id);
    setReceipt(undefined);
    setTripTotal('');
    setTripKey(randomUUID());
    history.refresh();
    weeklyGoal.refresh();
  }

  return <Screen title="Budget">
    <Card tint>
      <Field label="Weekly budget goal" numeric value={goal} onChange={setGoal}
        placeholder={savedGoal == null ? 'Enter amount in dollars' : money(savedGoal)} />
      <Button label="Save goal" disabled={goalSave.pending || !goal.trim()} onPress={() => goalSave.run(async () => {
        await api('/budgets', 'POST', { period: 'week', date: today, cents: cents(goal) });
        setGoal('');
        weeklyGoal.refresh();
      })} />
      {weeklyGoal.data && (
        <BudgetBar spent={weeklyGoal.data.total_cents} goal={savedGoal} />
      )}
      <Failure message={goalSave.error} />
      <Failure message={goalSave.error} />
      <LoadStatus {...weeklyGoal} />
    </Card>
    <Row>
      <Button label="Previous year" secondary disabled={tripSave.pending || editSave.pending} onPress={() => changeYear(-1)} />
      <Heading>{year}</Heading>
      <Button label="Next year" secondary disabled={tripSave.pending || editSave.pending} onPress={() => changeYear(1)} />
    </Row>
    <LoadStatus {...history} />
    {currentHistory && <>
      <Card>
        <Heading>Spending by week</Heading>
        <Copy muted>{new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(localNoon(monthStart))}</Copy>
        <Bars bars={weeklyBars(currentHistory.totals.daily, monthStart, monthEnd)} />
      </Card>
      <Card>
        <Heading>Spending by month</Heading>
        <Copy muted>{year}</Copy>
        <Bars bars={monthlyBars(currentHistory.totals.daily, year)} />
      </Card>
    </>}
    <Card>
      <Heading>Add a past trip</Heading>
      <Button label={receipt ? 'Replace receipt photo' : 'Choose receipt photo (optional)'} secondary disabled={tripSave.pending}
        onPress={() => tripSave.run(chooseReceipt)} />
      {receipt && <ReceiptImage key={receipt.uri} uri={receipt.uri} />}
      <Field label="Trip date (YYYY-MM-DD)" value={tripDate} onChange={date => { setTripDate(date); setTripKey(randomUUID()); }} />
      <Field label="Trip total ($)" numeric value={tripTotal} onChange={total => { setTripTotal(total); setTripKey(randomUUID()); }} />
      <Button label="Save trip" disabled={tripSave.pending || !tripTotal.trim() || !tripDate.trim()}
        onPress={() => tripSave.run(saveReceipt)} />
      <Failure message={tripSave.error} />
    </Card>
    <Heading>Recent trips</Heading>
    <Copy muted>{year}{currentHistory ? ' · ' + money(currentHistory.totals.total_cents) + ' spent' : ''}</Copy>
    <Failure message={editSave.error} />
    {currentHistory?.trips.length === 0 && <Copy muted>No trips this year.</Copy>}
    {currentHistory?.trips.map(trip => {
      const expanded = open === trip.id;
      const label = money(trip.request.total_cents) + ' · ' + fullDate.format(localNoon(trip.request.date));
      return <Card key={trip.id}>
        {trip.has_receipt ? <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
            onPress={() => setOpen(expanded ? undefined : trip.id)} style={styles.receiptRow}>
            <Copy>{label}</Copy>
            <Copy muted>{expanded ? 'Hide receipt' : 'View receipt'}</Copy>
          </Pressable>
          {expanded && <ReceiptImage uri={receiptUrl(trip.id)} />}
        </> : <Copy>{label}</Copy>}
        <Row>
          {editing?.id !== trip.id && <Button label="Edit total" secondary disabled={editSave.pending}
            onPress={() => setEditing({ id: trip.id, total: (trip.request.total_cents / 100).toFixed(2) })} />}
          {!trip.has_receipt && <Button label="Add receipt photo" secondary disabled={editSave.pending}
            onPress={() => editSave.run(() => attachReceipt(trip.id))} />}
        </Row>
        {editing?.id === trip.id && <>
          <Field label="Trip total ($)" numeric value={editing.total}
            onChange={total => setEditing({ id: trip.id, total })} />
          <Row>
            <Button label="Save total" disabled={editSave.pending || !editing.total.trim()}
              onPress={() => editSave.run(async () => {
                await api(`/shopping-trips/${trip.id}`, 'PATCH', { total_cents: cents(editing.total) });
                setEditing(undefined);
                history.refresh();
                weeklyGoal.refresh();
              })} />
            <Button label="Cancel" secondary disabled={editSave.pending} onPress={() => setEditing(undefined)} />
          </Row>
        </>}
      </Card>;
    })}
  </Screen>;
}

const styles = StyleSheet.create({
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { width: 116 },
  track: { height: 10, flex: 1, backgroundColor: colors.softBlue, borderRadius: 5 },
  bar: { height: 10, backgroundColor: colors.accent, borderRadius: 5 },
  receiptRow: { minHeight: 44, justifyContent: 'center', gap: 4 },
});
