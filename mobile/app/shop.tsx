import { randomUUID } from 'expo-crypto';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { Button, Card, Copy, Failure, Field, Heading, LoadStatus, Row, Screen, useResource, useSave } from '../components/ui';
import { api, cents, localDate, money, qty, units } from '../services/api';
import { ShoppingItem } from '../services/types';

type Line = { name: string; price: string; quantity: string; size: string; unit: string; inventory: boolean; list_id: number | null; category: string; location: string };
const blank = (): Line => ({ name: '', price: '', quantity: '1', size: '', unit: 'each', inventory: false, list_id: null, category: 'Other', location: 'Pantry' });

export default function Shop() {
  const state = useResource(useCallback(() => api<ShoppingItem[]>('/shopping-list'), []));
  const save = useSave();
  const [manual, setManual] = useState({ name: '', amount: '', unit: 'each' });
  const [adding, setAdding] = useState(false);
  const [lines, setLines] = useState<Line[]>();
  const [key, setKey] = useState('');
  const [store, setStore] = useState("Trader Joe's");
  const [date, setDate] = useState(localDate);
  const [tax, setTax] = useState('0');
  const [discount, setDiscount] = useState('0');
  const [total, setTotal] = useState('');
  const [success, setSuccess] = useState('');
  const items = state.error ? [] : state.data ?? [];
  function startTrip() {
    const proposed = items.filter(item => item.checked).map(item => ({
      ...blank(), name: item.name, unit: item.unit, list_id: item.id, inventory: true,
    }));
    setSuccess(''); setTax('0'); setDiscount('0'); setTotal(''); setKey(randomUUID());
    setLines(proposed.length ? proposed : [blank()]);
  }
  return <Screen title="Shop" caption="Check items as you shop, then record the actual purchase.">
    {!!success && <Card tint><Copy>{success}</Copy></Card>}
    <LoadStatus {...state} />
    {!state.loading && !state.error && !items.length && <Copy muted>No outstanding grocery items. Add one below or generate your weekly list from Plan.</Copy>}
    {items.map(item => <Card key={item.id}>
      <Heading>{item.name}</Heading>
      <Copy>{qty(item.remaining)} {item.unit} left · {item.source === 'plan' ? 'From meal plan' : 'Manual'}</Copy>
      {!!item.recipes?.length && <Copy muted>{item.recipes.join(', ')}</Copy>}
      <Copy muted>{item.estimated_cents === null ? 'Price unknown' : money(item.estimated_cents) + ' estimated'}{item.packages != null ? ` · ${item.packages} packages` : ''}</Copy>
      <Button label={item.checked ? 'Checked · undo' : 'Check off'} secondary disabled={save.pending || !!lines} onPress={() => save.run(async () => {
        await api(`/shopping-list-items/${item.id}`, 'PATCH', { checked: !item.checked }); state.refresh();
      })} />
    </Card>)}
    <Row><Button label={adding ? 'Hide item form' : 'Add list item'} secondary onPress={() => setAdding(!adding)} />
      <Button label="Review manual checkout" disabled={!!lines} onPress={startTrip} /></Row>
    <Failure message={save.error} />
    {adding && <Card>
      <Field label="Item name" value={manual.name} onChange={name => setManual({ ...manual, name })} />
      <Field label="Quantity" value={manual.amount} numeric onChange={amount => setManual({ ...manual, amount })} />
      <Field label="Unit" value={manual.unit} onChange={unit => setManual({ ...manual, unit })} />
      <Button label="Save list item" disabled={save.pending} onPress={() => save.run(async () => {
        await api('/shopping-list', 'POST', manual); setManual({ name: '', amount: '', unit: 'each' }); setAdding(false); state.refresh();
      })} />
    </Card>}
    {lines && <Card tint>
      <Heading>Confirm purchases</Heading>
      <Field label="Store" value={store} onChange={setStore} />
      <Field label="Purchase date (YYYY-MM-DD)" value={date} onChange={setDate} />
      {lines.map((item, index) => {
        const update = (changes: Partial<Line>) => setLines(lines.map((other, i) => index === i ? { ...other, ...changes } : other));
        const matched = items.find(row => row.id === item.list_id);
        return <Card key={index}>
          {matched ? <Heading>{matched.name} · matched to list</Heading> : <Field label="Item name" value={item.name} onChange={name => update({ name })} />}
          <Field label="Category" value={item.category} onChange={category => update({ category })} />
          <Field label="Line price ($)" value={item.price} numeric onChange={price => update({ price })} />
          <Field label="Packages purchased" value={item.quantity} numeric onChange={quantity => update({ quantity })} />
          <Button label={item.inventory ? 'Add to stock · yes' : 'Add to stock · no'} secondary onPress={() => update({ inventory: !item.inventory })} />
          {(item.inventory || matched) && <>
            <Field label="Amount per package" value={item.size} numeric onChange={size => update({ size })} />
            <Field label="Package unit" value={item.unit} placeholder={units} onChange={unit => update({ unit })} />
          </>}
          {item.inventory && <Field label="Storage location" value={item.location} onChange={location => update({ location })} />}
          <Button label="Remove purchase row" secondary onPress={() => setLines(lines.filter((_, i) => i !== index))} />
        </Card>;
      })}
      <Button label="Add unplanned purchase" secondary onPress={() => setLines([...lines, blank()])} />
      <Field label="Tax ($)" value={tax} numeric onChange={setTax} />
      <Field label="Discount not included in line prices ($)" value={discount} numeric onChange={setDiscount} />
      <Field label="Confirmed receipt total ($)" value={total} numeric onChange={setTotal} />
      <Failure message={save.error} />
      <Button label="Confirm and save trip" disabled={save.pending || !lines.length} onPress={() => save.run(async () => {
        await api('/shopping-trips', 'POST', { key, store, date, tax_cents: cents(tax), discount_cents: cents(discount), total_cents: cents(total),
          items: lines.map(item => ({ ...item, line_cents: cents(item.price), package_size: item.size || null })) });
        setLines(undefined); setSuccess('Trip saved. Inventory, spending, and matched list items were updated.'); state.refresh();
      })} />
      <Button label="Discard checkout draft" secondary disabled={save.pending} onPress={() => Alert.alert(
        'Discard this draft?', 'Your unsaved purchase entries will be lost.',
        [{ text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: () => setLines(undefined) }],
      )} />
    </Card>}
  </Screen>;
}
