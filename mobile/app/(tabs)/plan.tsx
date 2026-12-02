import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, colors, Copy, Failure, Field, Heading, LoadStatus, Row, Screen, useResource, useSave } from '../../components/ui';
import { api, localDate, plusDays } from '../../services/api';
import { Meal, Recipe } from '../../services/types';

const slots = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const;
type Slot = typeof slots[number];

const loadRecipes = () => api<Recipe[]>('/recipes');
const dayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const localNoon = (date: string) => new Date(date + 'T12:00:00');

function MealForm({ date, save, onSaved, onCancel }: {
  date: string; save: ReturnType<typeof useSave>; onSaved: () => void; onCancel: () => void;
}) {
  const recipes = useResource(loadRecipes);
  const [slot, setSlot] = useState<Slot>('Dinner');
  const [title, setTitle] = useState('');
  const [recipe, setRecipe] = useState<Recipe>();

  return <Card tint>
    <Heading>Add meal</Heading>
    <Row>{slots.map(value => <Button key={value} label={value} secondary={slot !== value}
      disabled={save.pending} onPress={() => setSlot(value)} />)}</Row>
    <Row>
      <Button label="Write my own" secondary={!!recipe} disabled={save.pending} onPress={() => setRecipe(undefined)} />
      {!recipes.error && recipes.data?.map(item => <Button key={item.id} label={item.title} secondary={recipe?.id !== item.id}
        disabled={save.pending} onPress={() => setRecipe(item)} />)}
    </Row>
    <LoadStatus {...recipes} />
    {!recipe && <Field label="Meal title" value={title} onChange={setTitle} />}
    <Failure message={save.error} />
    <Row>
      <Button label="Save meal" disabled={save.pending || (!recipe && !title.trim())}
        onPress={() => save.run(async () => {
          await api('/planned-meals', 'POST', {
            date, slot, title: title.trim(), recipe_id: recipe?.id ?? null,
            servings: recipe?.servings ?? '2',
          });
          onSaved();
        })} />
      <Button label="Cancel" secondary disabled={save.pending} onPress={onCancel} />
    </Row>
  </Card>;
}

export default function Plan() {
  const [week, setWeek] = useState(() => {
    const today = localDate();
    return plusDays(today, -localNoon(today).getDay());
  });
  const [addingDate, setAddingDate] = useState<string>();
  const state = useResource(useCallback(async () => ({
    week, meals: await api<Meal[]>('/meal-plans?week=' + week + '&sunday_first=true'),
  }), [week]));
  const save = useSave();
  const end = plusDays(week, 6);
  const meals = state.data?.week === week ? state.data.meals : [];

  function changeWeek(offset: number) {
    setAddingDate(undefined);
    setWeek(current => plusDays(current, offset));
  }

  return <Screen title="Meal plan" caption={dateFormat.format(localNoon(week)) + ' – ' + dateFormat.format(localNoon(end))}>
    <Row>
      <Button label="Previous week" secondary disabled={save.pending} onPress={() => changeWeek(-7)} />
      <Button label="Next week" secondary disabled={save.pending} onPress={() => changeWeek(7)} />
    </Row>
    <LoadStatus {...state} />
    {Array.from({ length: 7 }, (_, index) => {
      const date = plusDays(week, index);
      const dayMeals = meals.filter(meal => meal.date === date);
      return <Card key={date}>
        <Heading>{dayFormat.format(localNoon(date))}</Heading>
        {slots.map(slot => dayMeals.filter(meal => meal.slot === slot).map(meal =>
          <View key={meal.id} style={styles.meal}>
            <Copy muted>{slot}</Copy>
            <Copy>{meal.snapshot.title}</Copy>
          </View>,
        ))}
        {addingDate === date
          ? <MealForm date={date} save={save} onCancel={() => setAddingDate(undefined)}
              onSaved={() => { setAddingDate(undefined); state.refresh(); }} />
          : <Button label="Add meal" secondary disabled={save.pending} onPress={() => setAddingDate(date)} />}
      </Card>;
    })}
  </Screen>;
}

const styles = StyleSheet.create({
  meal: { borderColor: colors.rule, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 8 },
});
