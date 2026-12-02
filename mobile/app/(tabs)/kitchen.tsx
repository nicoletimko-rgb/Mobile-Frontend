import { randomUUID } from 'expo-crypto';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Button, Card, colors, Copy, Failure, Field, Heading, LoadStatus, Row, Screen, useResource, useSave } from '../../components/ui';
import { api, localDate, plusDays, qty, units } from '../../services/api';
import { Lot, Preview, ShoppingItem } from '../../services/types';

const blankItem = { name: '', amount: '', unit: '', location: '' };
type BuildResult = Preview & { planned_count: number; meals_without_ingredients: string[] };

function GroceryList({ onPurchased }: { onPurchased: () => void }) {
  const state = useResource(useCallback(() => api<ShoppingItem[]>('/shopping-list'), []));
  const save = useSave();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blankItem);
  const [expirations, setExpirations] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState('');
  const [buildResult, setBuildResult] = useState<BuildResult>();
  const submission = useRef<{ signature: string; key: string; date: string }>(undefined);
  const items = state.error ? [] : state.data ?? [];
  const checked = items.filter(item => item.checked);
  const busy = save.pending || state.loading;

  async function purchaseChecked() {
    const purchases = checked.map(item => ({ id: item.id, expires: expirations[item.id]?.trim() || null }));
    const signature = JSON.stringify(purchases);
    if (submission.current?.signature !== signature) {
      submission.current = { signature, key: randomUUID(), date: localDate() };
    }
    const { key, date } = submission.current;
    await api('/shopping-trips/checked', 'POST', { key, date, items: purchases });
    submission.current = undefined;
    setExpirations({});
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
    {items.map(item => <View key={item.id} style={styles.listItem}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: item.checked, disabled: busy }}
          accessibilityLabel={`${item.name}, quantity ${qty(item.remaining)} ${item.unit}`}
          disabled={busy} style={styles.itemRow} onPress={() => save.run(async () => {
            await api(`/shopping-list-items/${item.id}`, 'PATCH', { checked: !item.checked });
            setNotice('');
            state.refresh();
          })}>
          <View style={styles.bullet}>{item.checked && <View style={styles.filledBullet} />}</View>
          <View style={styles.itemText}>
            <Copy>{item.name}</Copy>
            <Copy muted>Quantity {qty(item.remaining)} {item.unit}</Copy>
          </View>
        </Pressable>
        {item.checked && <View pointerEvents={busy ? 'none' : 'auto'} style={styles.purchaseDetails}>
          <Field label="Expiration date (optional)" placeholder="YYYY-MM-DD" value={expirations[item.id] ?? ''}
            onChange={expires => setExpirations(current => ({ ...current, [item.id]: expires }))} />
        </View>}
      </View>)}
    <Row>
      <Button label={adding ? 'Cancel' : 'Add list item'} secondary disabled={save.pending} onPress={() => setAdding(!adding)} />
      <Button label="Build from this week’s plan" secondary disabled={busy} onPress={buildList} />
    </Row>
    {adding && <Card>
      <Field label="Item name" value={form.name} onChange={name => setForm({ ...form, name })} />
      <Field label="Quantity" value={form.amount} numeric onChange={amount => setForm({ ...form, amount })} />
      <Field label="Unit (optional)" value={form.unit} placeholder={`e.g. ${units}`} onChange={unit => setForm({ ...form, unit })} />
      <Field label="Location (optional)" value={form.location} placeholder="Pantry"
        onChange={location => setForm({ ...form, location })} />
      <Button label="Save list item" disabled={save.pending} onPress={() => save.run(async () => {
        await api('/shopping-list', 'POST', form);
        setForm(blankItem);
        setAdding(false);
        setNotice('');
        state.refresh();
      })} />
    </Card>}
    <Button label="Back from store" disabled={busy || !checked.length} onPress={() => save.run(purchaseChecked)} />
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
  const locations = [...new Set(lots.map(lot => lot.location))];
  return <Screen title="Shop">
    <GroceryList onPurchased={state.refresh} />
    <Heading>Inventory</Heading>
    <Row><Button label={showEmpty ? 'Hide empty lots' : 'Show empty lots'} secondary
      onPress={() => setShowEmpty(!showEmpty)} /></Row>
    <Failure message={save.error} />
    <Field label="Search inventory" value={query} onChange={setQuery} />
    <LoadStatus {...state} />
    {!state.loading && !state.error && !lots.length && <Copy muted>No matching stock.</Copy>}
    {locations.map(location => <Card key={location}>
      <Heading>{location}</Heading>
      {lots.filter(lot => lot.location === location).map(lot => <Card key={lot.id}>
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
    </Card>)}
  </Screen>;
}

const styles = StyleSheet.create({
  listItem: { borderBottomWidth: 1, borderBottomColor: colors.rule, paddingBottom: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  bullet: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.green,
    alignItems: 'center', justifyContent: 'center' },
  filledBullet: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.green },
  itemText: { flex: 1 },
  purchaseDetails: { marginLeft: 34, marginTop: 8, gap: 8 },
});
