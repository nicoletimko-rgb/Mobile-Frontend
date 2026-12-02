import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Linking } from 'react-native';
import { Button, Card, Copy, Failure, Field, Heading, LoadStatus, Row, Screen, useResource, useSave } from '../../components/ui';
import { api, recipePhotoUrl, units } from '../../services/api';
import { Ingredient, Recipe } from '../../services/types';

const emptyIngredient = (): Ingredient => ({ name: '', amount: '', unit: '', optional: false });
const blank = (): Recipe => ({
  id: 0, title: '', ingredients: [emptyIngredient()], servings: '2', instructions: '', minutes: 0,
  notes: '', favorite: false, source_url: '',
});

type RecipeDraft = Recipe & { photo_base64?: string | null };

function RecipePhoto({ uri }: { uri: string }) {
  const [ratio, setRatio] = useState(1);
  const [failedUri, setFailedUri] = useState<string>();
  if (failedUri === uri) return <Copy muted>Could not load the recipe photo.</Copy>;
  return <Image source={{ uri, cache: 'reload' }} accessibilityLabel="Recipe photo" accessible
    resizeMode="contain" style={{ width: '100%', aspectRatio: ratio }}
    onLoad={({ nativeEvent: { source } }) => {
      if (source.width > 0 && source.height > 0) setRatio(source.width / source.height);
    }}
    onError={() => setFailedUri(uri)} />;
}

function RecipePhotoToggle({ id }: { id: number }) {
  const [visible, setVisible] = useState(false);
  return <>
    <Button label={visible ? 'Hide photo' : 'Show photo'} secondary onPress={() => setVisible(!visible)} />
    {visible && <RecipePhoto uri={recipePhotoUrl(id)} />}
  </>;
}

export default function Cookbook() {
  const params = useLocalSearchParams<{ add?: string }>();
  const [form, setForm] = useState<RecipeDraft>();
  const [detail, setDetail] = useState<number>();
  const [query, setQuery] = useState('');
  const [favorites, setFavorites] = useState(false);
  const state = useResource(useCallback(() => api<Recipe[]>('/recipes?q=' + encodeURIComponent(query)), [query]));
  const save = useSave();
  useEffect(() => { if (params.add) setForm(current => current ?? blank()); }, [params.add]);
  const recipes = (state.error ? [] : state.data ?? []).filter(recipe => !favorites || recipe.favorite);
  const sourceUrl = form?.source_url.trim() ?? '';
  const hasPhoto = form?.photo_base64 === undefined ? !!form?.has_photo : !!form.photo_base64;
  const draftPhoto = form?.photo_base64
    ? `data:image/${form.photo_base64.startsWith('iVBORw0KGgo') ? 'png' : 'jpeg'};base64,${form.photo_base64}`
    : hasPhoto && form ? recipePhotoUrl(form.id) : undefined;
  async function choosePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], base64: true, quality: 0.7,
    });
    if (result.canceled) return;
    const photo = result.assets[0]?.base64;
    if (!photo) throw new Error('Could not read that photo. Choose another image.');
    const bytes = photo.length * 3 / 4 - (photo.endsWith('==') ? 2 : photo.endsWith('=') ? 1 : 0);
    if (bytes > 5 * 1024 * 1024) throw new Error('Choose a recipe photo under 5 MB.');
    setForm(current => current && { ...current, photo_base64: photo });
  }

  return <Screen title="My cookbook" caption="Save the recipes you want to make again.">
    <Row><Button label="New recipe" disabled={!!form} onPress={() => setForm(blank())} />
      <Button label={favorites ? 'All recipes' : 'Favorites only'} secondary onPress={() => setFavorites(!favorites)} /></Row>
    {form && <Card>
      <Heading>{form.id ? 'Edit recipe' : 'New recipe'}</Heading>
      <Field label="Title" value={form.title} onChange={title => setForm({ ...form, title })} />
      <Field label="Recipe link (optional)" value={form.source_url} placeholder="https://"
        onChange={source_url => setForm({ ...form, source_url })} />
      <Row><Button label={hasPhoto ? 'Replace photo' : 'Add recipe photo'} secondary
        disabled={save.pending} onPress={() => save.run(choosePhoto)} />
        {hasPhoto && <Button label="Remove photo" secondary disabled={save.pending}
          onPress={() => setForm({ ...form, photo_base64: null })} />}</Row>
      {draftPhoto && <RecipePhoto key={form.photo_base64 ? 'draft' : form.id} uri={draftPhoto} />}
      <Field label="Base servings" value={form.servings} numeric onChange={servings => setForm({ ...form, servings })} />
      <Field label="Total minutes" value={form.minutes ? String(form.minutes) : ''} numeric onChange={value => setForm({ ...form, minutes: Number(value) })} />
      {form.ingredients.map((item, index) => {
        const update = (patch: Partial<Ingredient>) => setForm({ ...form, ingredients: form.ingredients.map((row, position) => position === index ? { ...row, ...patch } : row) });
        return <Card key={index}>
          <Heading>Ingredient {index + 1}</Heading>
          <Field label="Name" value={item.name} onChange={name => update({ name })} />
          <Field label="Amount" value={item.amount ?? ''} onChange={amount => update({ amount })} placeholder="1/2, 1 1/2, or to taste" />
          <Field label="Unit (optional)" value={item.unit} onChange={unit => update({ unit })} placeholder={`e.g. ${units}`} />
          <Row><Button label={item.optional ? 'Optional · tap to require' : 'Required · tap for optional'} secondary onPress={() => update({ optional: !item.optional })} />
            {form.ingredients.length > 1 && <Button label="Remove" secondary onPress={() => setForm({ ...form, ingredients: form.ingredients.filter((_, position) => position !== index) })} />}</Row>
        </Card>;
      })}
      <Button label="Add ingredient row" secondary onPress={() => setForm({ ...form, ingredients: [...form.ingredients, emptyIngredient()] })} />
      <Field label="Instructions" multiline value={form.instructions} onChange={instructions => setForm({ ...form, instructions })} />
      <Field label="Notes" multiline value={form.notes} onChange={notes => setForm({ ...form, notes })} />
      <Row><Button label="Save recipe" disabled={save.pending} onPress={() => save.run(async () => {
        const ingredients = sourceUrl || hasPhoto
          ? form.ingredients.filter(item => item.name.trim() || item.amount?.trim()) : form.ingredients;
        await api(form.id ? `/recipes/${form.id}` : '/recipes', form.id ? 'PUT' : 'POST',
          { ...form, source_url: sourceUrl, ingredients });
        if (form.photo_base64 !== undefined) setDetail(undefined);
        setForm(undefined); state.refresh();
      })} /><Button label="Discard changes" secondary disabled={save.pending} onPress={() => Alert.alert('Discard this draft?', 'Your unsaved changes will be lost.',
        [{ text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: () => setForm(undefined) }])} /></Row>
    </Card>}
    <Failure message={save.error} />
    <Field label="Search recipes" value={query} onChange={setQuery} />
    <LoadStatus {...state} />
    {!state.loading && !state.error && !recipes.length && <Copy muted>No matching recipes.</Copy>}
    {recipes.map(recipe => <Card key={recipe.id}>
      <Heading>{recipe.title}</Heading>
      <Copy muted>{recipe.servings} servings{recipe.minutes ? ' · ' + recipe.minutes + ' min' : ''}{recipe.favorite ? ' · Favorite' : ''}</Copy>
      {detail === recipe.id && <>
        {recipe.ingredients.map((item, index) => <Copy key={index}>{item.amount || 'Amount to review'} {item.unit} {item.name}{item.optional ? ' (optional)' : ''}</Copy>)}
        {!!recipe.instructions && <Copy>{recipe.instructions}</Copy>}
        {!!recipe.notes && <Copy muted>{recipe.notes}</Copy>}
        {!!recipe.source_url && (/^https?:\/\//i.test(recipe.source_url.trim())
          ? <Button label="Open recipe link" secondary onPress={() => {
            Linking.openURL(recipe.source_url.trim()).catch(() =>
              Alert.alert('Could not open recipe link', recipe.source_url));
          }} />
          : <Copy muted>{recipe.source_url}</Copy>)}
        {recipe.has_photo && <RecipePhotoToggle id={recipe.id} />}
      </>}
      <Row><Button label={detail === recipe.id ? 'Hide details' : 'View recipe'} secondary onPress={() => setDetail(detail === recipe.id ? undefined : recipe.id)} />
        <Button label="Edit" secondary disabled={!!form} onPress={() => setForm(recipe)} />
        <Button label={recipe.favorite ? 'Unfavorite' : 'Favorite'} secondary disabled={save.pending} onPress={() => save.run(async () => {
          await api(`/recipes/${recipe.id}`, 'PUT', { ...recipe, favorite: !recipe.favorite }); state.refresh();
        })} /></Row>
    </Card>)}
  </Screen>;
}
