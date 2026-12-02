import { randomUUID } from 'expo-crypto';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Button, Card, colors, Copy, Failure, Field, Heading, LoadStatus, Row, Screen, useResource, useSave } from '../../components/ui';
import { api, cents, localDate, plusDays, qty, units } from '../../services/api';
import { Lot, Preview, ShoppingItem } from '../../services/types';

const blankItem = { name: '', amount: '', unit: '' };
type BuildResult = Preview & {
  planned_count: number;
  meals_without_ingredients: string[];
  already_stocked: {
    name: string; unit: string; required: string; owned: string;
    display_unit?: string; display_required?: string; display_owned?: string;
  }[];
};
type GroceryItem = ShoppingItem & { display_unit?: string; display_remaining?: string };

function GroceryList({ onPurchased }: { onPurchased: () => void }) {
  const state = useResource(useCallback(() => api<GroceryItem[]>('/shopping-list'), []));
  const save = useSave();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blankItem);
  const [expirations, setExpirations] = useState<Record<number, string>>({});
  const [reviewing, setReviewing] = useState(false);
  const [prices, setPrices] = useState<Record<number, string>>({});
  const [tripTotal, setTripTotal] = useState('');
  const [notice, setNotice] = useState('');
  const [buildResult, setBuildResult] = useState<BuildResult>();
  const submission = useRef<{ signature: string; key: string; date: string }>(undefined);
  const items = state.error ? [] : state.data ?? [];
  const checked = items.filter(item => item.checked);
  const busy = save.pending || state.loading;

  async function purchaseChecked() {
    const purchases = checked.map(item => ({
      id: item.id,
      expires: expirations[item.id]?.trim() || null,
      line_cents: prices[item.id]?.trim() ? cents(prices[item.id]) : undefined,
    }));
    const details = { items: purchases, total_cents: tripTotal.trim() ? cents(tripTotal) : undefined };
    const signature = JSON.stringify(details);
    if (submission.current?.signature !== signature) {
      submission.current = { signature, key: randomUUID(), date: localDate() };
    }
    const { key, date } = submission.current;
    await api('/shopping-trips/checked', 'POST', { key, date, ...details });
    submission.current = undefined;
    setExpirations({});
    setPrices({});
    setTripTotal('');
    setReviewing(false);
    setNotice(`Added ${purchases.length} ${purchases.length === 1 ? 'item' : 'items'} to inventory.`);
    state.refresh();
    onPurchased();
  }

  function buildList() {
    const generate = () => save.run(async () => {
      const today = localDate();
      const start = plusDays(today, -new Date(today + 'T12:00:00').getDay());
      const result = await api<BuildResult>('/shopping-lists/generate', 'POST', { start, end: plusDays(start, 6), save: true });
      setBuildResult(result);
      setNotice('');
      state.refresh();
    });
    if (items.some(item => item.source === 'plan')) {
      Alert.alert("Rebuild this week's list?", 'This replaces items from the meal plan and keeps items you added by hand.',
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Rebuild', onPress: generate }]);
      return;
    }
    void generate();
  }

  return <Card>
    <Heading>Weekly grocery list</Heading>
    <LoadStatus {...state} />
    {!state.loading && !state.error && !items.length && <Copy muted>No items on the list.</Copy>}
    {buildResult?.planned_count === 0 && <Copy muted>No meals are planned for this Sunday–Saturday week.</Copy>}
    {buildResult?.meals_without_ingredients?.map(title =>
      <Copy muted key={title}>{title} has no saved ingredients on the plan. Add its ingredients here or choose a saved recipe with ingredients when planning the meal.</Copy>)}
    {!!buildResult?.unresolved.length && <Copy muted>
      Add a numeric amount to these recipe ingredients or add them directly to the list: {buildResult.unresolved.map(item => `${item.name} (${item.recipe})`).join(', ')}.
    </Copy>}
    {!!buildResult?.planned_count && !buildResult.items.length && !buildResult.unresolved.length &&
      !buildResult.meals_without_ingredients.length &&
      <Copy muted>There are no missing required ingredients for this week’s planned meals.</Copy>}
    {buildResult?.already_stocked?.map(item => {
      const { name, unit, required, owned, display_unit, display_required, display_owned } = item;
      const shownUnit = display_unit ?? unit;
      const onList = items.some(item => item.name.toLowerCase() === name.toLowerCase() && item.unit === unit);
      return <Card key={JSON.stringify([name, unit])}>
        <Copy>{name} · {qty(display_required ?? required)} {shownUnit} needed, {qty(display_owned ?? owned)} {shownUnit} in inventory.</Copy>
        {onList ? <Copy muted>Already on your list.</Copy> : <>
          <Copy muted>Add it to your list anyway?</Copy>
          <Row>
            <Button label="Add anyway" disabled={busy || reviewing} onPress={() => save.run(async () => {
              await api('/shopping-list', 'POST', { name, unit, amount: required, display_unit });
              state.refresh();
            })} />
            <Button label="No" secondary onPress={() => setBuildResult(current => current && ({
              ...current, already_stocked: current.already_stocked.filter(entry => entry !== item),
            }))} />
          </Row>
        </>}
      </Card>;
    })}
    {items.map(item => <View key={item.id} style={styles.listItem}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: item.checked, disabled: busy || reviewing }}
          accessibilityLabel={`${item.name}, quantity ${qty(item.display_remaining ?? item.remaining)} ${item.display_unit ?? item.unit}`}
          disabled={busy || reviewing} style={styles.itemRow} onPress={() => save.run(async () => {
            await api(`/shopping-list-items/${item.id}`, 'PATCH', { checked: !item.checked });
            setNotice('');
            state.refresh();
          })}>
          <View style={styles.bullet}>{item.checked && <View style={styles.filledBullet} />}</View>
          <View style={styles.itemText}>
            <Copy>{item.name}</Copy>
            <Copy muted>Quantity {qty(item.display_remaining ?? item.remaining)} {item.display_unit ?? item.unit}</Copy>
          </View>
        </Pressable>
        {item.checked && <View pointerEvents={busy ? 'none' : 'auto'} style={styles.purchaseDetails}>
          <Field label="Expiration date (optional)" placeholder="YYYY-MM-DD" value={expirations[item.id] ?? ''}
            onChange={expires => setExpirations(current => ({ ...current, [item.id]: expires }))} />
        </View>}
      </View>)}
    <Row>
      <Button label={adding ? 'Cancel' : 'Add list item'} secondary disabled={save.pending || reviewing} onPress={() => setAdding(!adding)} />
      <Button label="Build from this week’s plan" secondary disabled={busy || reviewing} onPress={buildList} />
    </Row>
    {adding && <Card>
      <Field label="Item name" value={form.name} onChange={name => setForm({ ...form, name })} />
      <Field label="Quantity" value={form.amount} numeric onChange={amount => setForm({ ...form, amount })} />
      <Field label="Unit (optional)" value={form.unit} placeholder={`e.g. ${units}`} onChange={unit => setForm({ ...form, unit })} />
      <Button label="Save list item" disabled={save.pending || reviewing} onPress={() => save.run(async () => {
        await api('/shopping-list', 'POST', form);
        setForm(blankItem);
        setAdding(false);
        setNotice('');
        state.refresh();
      })} />
    </Card>}
    {reviewing ? <Card tint>
      <Heading>Review trip</Heading>
      {checked.map(item => <Field key={item.id} label={`${item.name} price ($, optional)`} numeric
        value={prices[item.id] ?? ''} onChange={price => setPrices(current => ({ ...current, [item.id]: price }))} />)}
      <Field label="Trip total ($, optional)" numeric value={tripTotal} onChange={setTripTotal} />
      <Copy muted>If you leave the total blank, Budget uses the sum of the prices you entered.</Copy>
      <Row>
        <Button label="Save trip and update inventory" disabled={busy || !checked.length} onPress={() => save.run(purchaseChecked)} />
        <Button label="Cancel" secondary disabled={save.pending} onPress={() => setReviewing(false)} />
      </Row>
    </Card> : <Button label="Back from store" disabled={busy || !checked.length} onPress={() => setReviewing(true)} />}
    <Failure message={save.error} />
    {!!notice && <Copy>{notice}</Copy>}
  </Card>;
}

export default function Kitchen() {
  const [query, setQuery] = useState('');
  const [showEmpty, setShowEmpty] = useState(false);
  const [adjust, setAdjust] = useState<number>();
  const [amount, setAmount] = useState('');
  const state = useResource(useCallback(() => api<Lot[]>(`/inventory?q=${encodeURIComponent(query)}&include_empty=${showEmpty}`), [query, showEmpty]));
  const save = useSave();
  const lots = state.error ? [] : state.data ?? [];
  return <Screen title="Shop">
    <GroceryList onPurchased={state.refresh} />
    <Heading>Inventory</Heading>
    <Row><Button label={showEmpty ? 'Hide empty lots' : 'Show empty lots'} secondary
      onPress={() => setShowEmpty(!showEmpty)} /></Row>
    <Failure message={save.error} />
    <Field label="Search inventory" value={query} onChange={setQuery} />
    <LoadStatus {...state} />
    {!state.loading && !state.error && !lots.length && <Copy muted>No matching stock.</Copy>}
    {lots.map(lot => <Card key={lot.id}>
        <Heading>{lot.name} · {qty(lot.remaining)} {lot.unit}</Heading>
        <Copy muted>Purchased {lot.purchased}{lot.expires ? ' · Expires ' + lot.expires : ''}</Copy>
        <Button label="Adjust stock" secondary onPress={() => { setAdjust(adjust === lot.id ? undefined : lot.id); setAmount(''); }} />
        {adjust === lot.id && <>
          <Field label={`Amount to add or subtract in ${lot.unit}`} value={amount} onChange={setAmount} placeholder="Example: -1" />
          <Button label="Record adjustment" disabled={save.pending} onPress={() => save.run(async () => {
            await api(`/inventory/${lot.id}/adjustments`, 'POST', { amount });
            setAdjust(undefined); state.refresh();
          })} />
        </>}
    </Card>)}
  </Screen>;
}

const styles = StyleSheet.create({
  listItem: { borderBottomWidth: 1, borderBottomColor: colors.rule, paddingBottom: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  bullet: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.accent,
    alignItems: 'center', justifyContent: 'center' },
  filledBullet: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accent },
  itemText: { flex: 1 },
  purchaseDetails: { marginLeft: 34, marginTop: 8, gap: 8 },
});
