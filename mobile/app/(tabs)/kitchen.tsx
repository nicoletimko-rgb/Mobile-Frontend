import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Button, Card, Copy, Failure, Field, Heading, LoadStatus, Row, Screen, useResource, useSave } from '../../components/ui';
import { api, localDate, qty, units } from '../../services/api';
import { Lot } from '../../services/types';

const empty = { name: '', amount: '', unit: 'each', location: 'Pantry', purchased: '', expires: '' };

export default function Kitchen() {
  const params = useLocalSearchParams<{ add?: string }>();
  const [form, setForm] = useState(empty);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [showEmpty, setShowEmpty] = useState(false);
  const [adjust, setAdjust] = useState<number>();
  const [amount, setAmount] = useState('');
  const state = useResource(useCallback(() => api<Lot[]>(`/inventory?q=${encodeURIComponent(query)}&include_empty=${showEmpty}`), [query, showEmpty]));
  const save = useSave();
  useEffect(() => { if (params.add) setAdding(true); }, [params.add]);
  const lots = state.error ? [] : state.data ?? [];
  const locations = [...new Set(lots.map(lot => lot.location))];
  return <Screen title="My kitchen" caption="Track what you already have before you shop.">
    <Row><Button label={adding ? 'Hide form' : 'Add ingredient'} onPress={() => setAdding(!adding)} />
      <Button label={showEmpty ? 'Hide empty lots' : 'Show empty lots'} secondary onPress={() => setShowEmpty(!showEmpty)} /></Row>
    {adding && <Card>
      <Heading>New inventory lot</Heading>
      {([
        ['name', 'Ingredient', 'Spinach'], ['amount', 'Quantity', '8'], ['unit', 'Unit', units],
        ['location', 'Location', 'Pantry'], ['purchased', 'Purchase date', localDate()], ['expires', 'Expiration date (optional)', 'YYYY-MM-DD'],
      ] as const).map(([key, label, placeholder]) => <Field key={key} label={label} value={form[key]} placeholder={placeholder}
        onChange={value => setForm({ ...form, [key]: value })} numeric={key === 'amount'} />)}
      <Button label="Save ingredient" disabled={save.pending} onPress={() => save.run(async () => {
        await api('/inventory', 'POST', { ...form, purchased: form.purchased || localDate(), expires: form.expires || null });
        setForm(empty); setAdding(false); state.refresh();
      })} />
    </Card>}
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
