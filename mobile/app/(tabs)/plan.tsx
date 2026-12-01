import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { Button, Card, Copy, Failure, Field, Heading, LoadStatus, Row, Screen, useResource, useSave } from '../../components/ui';
import { api, localDate, money, monday, plusDays, qty } from '../../services/api';
import { Meal, Preview, Recipe } from '../../services/types';

type Deduction = { name: string; amount: string; unit: string };
type CookingReview = { meal: Meal; servings: string; items: Deduction[]; unresolved: { name: string }[]; key: string };

export default function Plan() {
  const [week, setWeek] = useState(monday);
  const [date, setDate] = useState(localDate());
  const [title, setTitle] = useState('');
  const [slot, setSlot] = useState('Dinner');
  const [recipe, setRecipe] = useState<Recipe>();
  const [servings, setServings] = useState('2');
  const [adding, setAdding] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [cooking, setCooking] = useState<CookingReview>();
  const [suggestions, setSuggestions] = useState<{ id: number; title: string; explanation: string[] }[]>();
  const [excluded, setExcluded] = useState('');
  const [maxTime, setMaxTime] = useState('');
  const [store, setStore] = useState("Trader Joe's");
  const state = useResource(useCallback(() => Promise.all([
    api<Meal[]>('/meal-plans?week=' + week), api<Recipe[]>('/recipes'),
  ]), [week]));
  const save = useSave();
  const [meals, recipes] = state.error ? [[], []] : state.data ?? [[], []];
  const end = plusDays(week, 6);
  const range = { start: week, end, store };
  function changeWeek(next: string) { setWeek(next); setDate(next); setPreview(undefined); setSuggestions(undefined); }
  return <Screen title="Meal plan" caption={week + ' – ' + end}>
    <Row><Button label="Previous week" secondary onPress={() => changeWeek(plusDays(week, -7))} />
      <Button label="Next week" secondary onPress={() => changeWeek(plusDays(week, 7))} />
      <Button label={adding ? 'Hide meal form' : 'Add meal'} onPress={() => setAdding(!adding)} /></Row>
    <Failure message={save.error} />
    <LoadStatus {...state} />
    {adding && <Card>
      <Heading>Add to plan</Heading>
      <Field label="Meal date (YYYY-MM-DD)" value={date} onChange={setDate} />
      <Row>{['Breakfast', 'Lunch', 'Dinner', 'Snack'].map(value => <Button key={value} label={value} secondary={slot !== value} onPress={() => setSlot(value)} />)}</Row>
      <Row><Button label="Free text" secondary={!!recipe} onPress={() => setRecipe(undefined)} />
        {recipes.map(item => <Button key={item.id} label={item.title} secondary={recipe?.id !== item.id} onPress={() => { setRecipe(item); setServings(item.servings); }} />)}</Row>
      {!recipe && <Field label="Meal title" value={title} onChange={setTitle} />}
      <Field label="Servings" value={servings} onChange={setServings} numeric />
      <Button label="Save meal" disabled={save.pending} onPress={() => save.run(async () => {
        if (date < week || date > end) throw new Error('Choose a date in the displayed week.');
        await api('/planned-meals', 'POST', { date, title, slot, servings, recipe_id: recipe?.id ?? null });
        setAdding(false); setTitle(''); setRecipe(undefined); setPreview(undefined); state.refresh();
      })} />
    </Card>}
    {!state.loading && !state.error && !meals.length && <Copy muted>No meals on the plan this week.</Copy>}
    {meals.map(meal => <Card key={meal.id}>
      <Copy muted>{meal.date} · {meal.slot}</Copy>
      <Heading>{meal.snapshot.title}</Heading>
      <Copy>{meal.servings} servings · {meal.status}</Copy>
      {!!meal.snapshot.instructions && <Copy>{meal.snapshot.instructions}</Copy>}
      {meal.status === 'planned' ? <Row>
        <Button label="Review cooking" disabled={save.pending || !!cooking} onPress={() => save.run(async () => {
          const result = await api<Pick<CookingReview, 'items' | 'unresolved'>>(`/planned-meals/${meal.id}/deductions?servings=${meal.servings}`);
          setCooking({ ...result, key: randomUUID(), meal, servings: meal.servings });
        })} />
        <Button label="Remove meal" secondary disabled={save.pending || !!cooking} onPress={() => Alert.alert('Remove this meal?', meal.snapshot.title,
          [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => save.run(async () => {
            await api(`/planned-meals/${meal.id}`, 'DELETE'); setPreview(undefined); state.refresh();
          }) }])} />
      </Row> : <Button label="Undo cooking" secondary disabled={save.pending} onPress={() => Alert.alert('Undo cooking?', 'The app will restore the stock used for this meal.',
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Undo', onPress: () => save.run(async () => {
          const events = await api<{ id: number; reversed: boolean }[]>(`/cooking-events?meal_id=${meal.id}`);
          const event = events.find(item => !item.reversed);
          if (!event) throw new Error('No active cooking event found.');
          await api(`/cooking-events/${event.id}/reverse`, 'POST'); setPreview(undefined); state.refresh();
        }) }])} />}
      {cooking?.meal.id === meal.id && <Card tint>
        <Heading>Confirm actual use</Heading>
        <Field label="Actual servings" value={cooking.servings} numeric onChange={value => setCooking({ ...cooking, servings: value })} />
        <Button label="Scale amounts to servings" secondary disabled={save.pending} onPress={() => save.run(async () => {
          const result = await api<Pick<CookingReview, 'items' | 'unresolved'>>(`/planned-meals/${meal.id}/deductions?servings=${encodeURIComponent(cooking.servings)}`);
          setCooking({ ...cooking, ...result });
        })} />
        {cooking.unresolved.map((item, index) => <Copy key={index}>Review {item.name} and enter the amount used if known.</Copy>)}
        {cooking.items.map((item, index) => <Card key={index}>
          <Field label="Ingredient" value={item.name} onChange={name => setCooking({ ...cooking, items: cooking.items.map((row, i) => i === index ? { ...row, name } : row) })} />
          <Field label="Unit" value={item.unit} onChange={unit => setCooking({ ...cooking, items: cooking.items.map((row, i) => i === index ? { ...row, unit } : row) })} />
          <Field label="Amount used (0 to skip)" value={item.amount} numeric onChange={amount => setCooking({ ...cooking, items: cooking.items.map((row, i) => i === index ? { ...row, amount } : row) })} />
        </Card>)}
        <Failure message={save.error} />
        <Row><Button label="Add usage row" secondary onPress={() => setCooking({ ...cooking, items: [...cooking.items, { name: '', amount: '', unit: 'each' }] })} />
          <Button label="Confirm cooked" disabled={save.pending} onPress={() => save.run(async () => {
            await api('/cooking-events', 'POST', { key: cooking.key, meal_id: meal.id, servings: cooking.servings,
              deductions: cooking.items.filter(item => item.amount.trim() === '' || Number(item.amount) !== 0) });
            setCooking(undefined); setPreview(undefined); state.refresh();
          })} /><Button label="Cancel" secondary disabled={save.pending} onPress={() => setCooking(undefined)} /></Row>
      </Card>}
    </Card>)}
    {meals.length > 0 && <Button label="Copy meals to next week" secondary disabled={save.pending} onPress={() => save.run(async () => {
      const result = await api<{ week: string }>('/meal-plans/duplicate', 'POST', { start: week, end: plusDays(week, 7) });
      changeWeek(result.week);
    })} />}
    <Card>
      <Heading>Recipe suggestions</Heading>
      <Field label="Excluded ingredients (comma-separated)" value={excluded} onChange={setExcluded} />
      <Field label="Maximum minutes (optional)" value={maxTime} onChange={setMaxTime} numeric />
      <Button label="Rank my recipes" secondary disabled={save.pending} onPress={() => save.run(async () => {
        setSuggestions(await api('/recommendations/recipes', 'POST', { start: week, end, today: localDate(),
          excluded: excluded.split(',').map(value => value.trim()).filter(Boolean), max_minutes: maxTime || null }));
      })} />
      {suggestions && !suggestions.length && <Copy muted>No saved recipes match these filters.</Copy>}
      {suggestions?.map(item => <Card key={item.id}>
        <Heading>{item.title}</Heading>
        {item.explanation.map(reason => <Copy key={reason}>{reason}</Copy>)}
      </Card>)}
    </Card>
    <Card tint>
      <Heading>Weekly grocery needs</Heading>
      <Field label="Store for price estimates" value={store} onChange={value => { setStore(value); setPreview(undefined); }} />
      <Button label="Preview list" disabled={save.pending} onPress={() => save.run(async () => setPreview(await api<Preview>('/shopping-lists/generate', 'POST', range)))} />
      {preview && <>
        {preview.items.map(item => <Copy key={item.name + item.unit}>{item.name} · {qty(item.remaining)} {item.unit} needed · {item.estimated_cents === null ? 'Price unknown' : money(item.estimated_cents)}</Copy>)}
        {preview.unresolved.map((item, index) => <Copy key={index}>Needs review · {item.name} in {item.recipe}</Copy>)}
        <Copy>{preview.items.length ? `${money(preview.known_cents)} known · ${preview.unknown_count} unpriced` : 'No quantified shortages.'}</Copy>
        <Button label="Replace generated items" disabled={save.pending} onPress={() => Alert.alert('Refresh generated items?', 'This replaces the generated list and resets its checkmarks. Manual items are kept.',
          [{ text: 'Cancel', style: 'cancel' }, { text: 'Refresh', onPress: () => save.run(async () => {
            await api('/shopping-lists/generate', 'POST', { ...range, save: true }); setPreview(undefined); router.push('/shop');
          }) }])} />
      </>}
    </Card>
  </Screen>;
}
