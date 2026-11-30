jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialCommunityIcons: () => null }));

import React from 'react';
import { Alert, Switch, Text, TextInput } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import DiaperForm from '@/app/sharedComponents/diaper/DiaperForm';
import type { DiaperMetadata } from '@/app/utils/diapers';

/** Renders the form with real state so taps change what's shown. */
const Harness = ({ onSave, initial = {} }: { onSave: (d: DiaperMetadata) => void; initial?: DiaperMetadata }) => {
  const [details, setDetails] = React.useState<DiaperMetadata>(initial);
  return (
    <DiaperForm
      timeLabel="Now"
      onPressTime={jest.fn()}
      details={details}
      onChange={setDetails}
      onSave={() => onSave(details)}
      isSaving={false}
    />
  );
};

const render = (onSave = jest.fn(), initial?: DiaperMetadata) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(<Harness onSave={onSave} initial={initial} />);
  });
  return tree;
};

const radioGroup = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((node) => node.props.accessibilityRole === 'radiogroup' && node.props.accessibilityLabel === label);

const tap = (tree: ReactTestRenderer, group: string, option: string) => {
  const [g] = radioGroup(tree, group);
  const radio = g.find(
    (node) => node.props.accessibilityRole === 'radio' && node.props.accessibilityLabel === option && typeof node.props.onPress === 'function'
  );
  act(() => radio.props.onPress());
};

const checked = (tree: ReactTestRenderer, group: string) =>
  radioGroup(tree, group)[0]
    .findAll((node) => node.props.accessibilityRole === 'radio' && typeof node.props.onPress === 'function' && node.props.accessibilityState?.checked)
    .map((node) => node.props.accessibilityLabel);

/** The Pee / Poo / Mixed / Dry tabs at the top. */
const kindTabs = (tree: ReactTestRenderer) =>
  tree.root.findAll(
    (node) =>
      node.props.accessibilityRole === 'button' &&
      typeof node.props.onPress === 'function' &&
      ['Pee', 'Poo', 'Mixed', 'Dry'].includes(node.props.accessibilityLabel)
  );

const pickKind = (tree: ReactTestRenderer, label: string) => {
  const tab = kindTabs(tree).find((node) => node.props.accessibilityLabel === label)!;
  act(() => tab.props.onPress());
};

const selectedKind = (tree: ReactTestRenderer) =>
  kindTabs(tree).find((node) => node.props.accessibilityState?.selected)?.props.accessibilityLabel;

const saveButton = (tree: ReactTestRenderer) =>
  tree.root.find((node) => node.props.label === 'Save' && node.props.onPress);

/** A dropdown row (a button that opens a picker), e.g. 'Select pee flow'. */
const dropdownRows = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function'
  );
const peeFlowRows = (tree: ReactTestRenderer) => dropdownRows(tree, 'Select pee flow');
const pooAmountRows = (tree: ReactTestRenderer) => dropdownRows(tree, 'Select poo amount');

/** Open a dropdown and choose an option by its text. */
const pickFrom = (tree: ReactTestRenderer, label: string, option: string) => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  act(() => dropdownRows(tree, label)[0].props.onPress());
  const buttons = alert.mock.calls[alert.mock.calls.length - 1][2]!;
  act(() => buttons.find((button) => button.text === option)?.onPress?.());
  alert.mockRestore();
};
const pickPeeFlow = (tree: ReactTestRenderer, option: string) => pickFrom(tree, 'Select pee flow', option);

const pickerOptions = (tree: ReactTestRenderer) => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  act(() => peeFlowRows(tree)[0].props.onPress());
  const options = alert.mock.calls[0][2]!.map((button) => button.text);
  alert.mockRestore();
  return options;
};

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAll((node) => node.type === Text).map((node) => [node.props.children].flat().join(''));

describe('DiaperForm', () => {
  it('shows Pee, Poo, Mixed and Dry as tabs, on Pee by default, with the time row', () => {
    const tree = render();
    expect([...new Set(kindTabs(tree).map((node) => node.props.accessibilityLabel))]).toEqual([
      'Pee', 'Poo', 'Mixed', 'Dry',
    ]);
    expect(selectedKind(tree)).toBe('Pee');
    expect(saveButton(tree).props.disabled).toBe(false);
  });

  it('keeps the time row on every tab', () => {
    const tree = render();
    for (const label of ['Pee', 'Poo', 'Mixed', 'Dry']) {
      pickKind(tree, label);
      expect(selectedKind(tree)).toBe(label);
      expect(
        tree.root.findAll((node) => node.props.accessibilityLabel === 'Select diaper time').length
      ).toBeGreaterThan(0);
    }
  });

  it('pee shows only the pee amount', () => {
    const tree = render();
    pickKind(tree, 'Pee');
    expect(peeFlowRows(tree).length).toBeGreaterThan(0);
    expect(pooAmountRows(tree)).toHaveLength(0);
    expect(radioGroup(tree, 'Poo color')).toHaveLength(0);
    expect(saveButton(tree).props.disabled).toBe(false);
  });

  it('poo shows amount, color and consistency', () => {
    const tree = render();
    pickKind(tree, 'Poo');
    expect(peeFlowRows(tree)).toHaveLength(0);
    expect(pooAmountRows(tree).length).toBeGreaterThan(0);
    expect(radioGroup(tree, 'Poo color').length).toBeGreaterThan(0);
    expect(dropdownRows(tree, 'Select poo consistency').length).toBeGreaterThan(0);
  });

  it('mixed shows both amounts', () => {
    const tree = render();
    pickKind(tree, 'Mixed');
    expect(peeFlowRows(tree).length).toBeGreaterThan(0);
    expect(pooAmountRows(tree).length).toBeGreaterThan(0);
  });

  it('dry shows no amounts but still allows a rash and a note', () => {
    const tree = render();
    pickKind(tree, 'Dry');
    expect(peeFlowRows(tree)).toHaveLength(0);
    expect(pooAmountRows(tree)).toHaveLength(0);
    expect(tree.root.findAllByType(Switch).length).toBeGreaterThan(0);
    expect(tree.root.findAllByType(TextInput).length).toBeGreaterThan(0);
  });

  it('pee flow is a labeled dropdown of Little, Medium and Big', () => {
    const tree = render();
    pickKind(tree, 'Pee');
    expect(texts(tree)).toContain('Pee flow:');
    expect(texts(tree)).toContain('Select');
    expect(pickerOptions(tree)).toEqual(['Little', 'Medium', 'Big', 'Cancel']);
  });

  it('shows the chosen pee flow, and None clears it', () => {
    const tree = render();
    pickKind(tree, 'Pee');
    pickPeeFlow(tree, 'Big');
    expect(texts(tree)).toContain('Big');
    expect(pickerOptions(tree)).toEqual(['Little', 'Medium', 'Big', 'None', 'Cancel']);
    pickPeeFlow(tree, 'None');
    expect(texts(tree)).toContain('Select');
  });

  it('a second tap clears an optional choice', () => {
    const tree = render();
    pickKind(tree, 'Poo');
    tap(tree, 'Poo color', 'Green');
    expect(checked(tree, 'Poo color')).toEqual(['Green']);
    tap(tree, 'Poo color', 'Green');
    expect(checked(tree, 'Poo color')).toEqual([]);
  });

  it('consistency is a labeled dropdown, and color has a full-size label', () => {
    const tree = render();
    pickKind(tree, 'Poo');
    expect(texts(tree)).toEqual(expect.arrayContaining(['Consistency:', 'Color:']));
    pickFrom(tree, 'Select poo consistency', 'Mucusy');
    expect(texts(tree)).toContain('Mucusy');
  });

  it('poo amount is a labeled dropdown too', () => {
    const tree = render();
    pickKind(tree, 'Poo');
    expect(texts(tree)).toContain('Poo amount:');
    pickFrom(tree, 'Select poo amount', 'Little');
    expect(texts(tree)).toContain('Little');
  });

  it('saves everything that was picked', () => {
    const onSave = jest.fn();
    const tree = render(onSave);
    pickKind(tree, 'Mixed');
    pickPeeFlow(tree, 'Medium');
    pickFrom(tree, 'Select poo amount', 'Little');
    tap(tree, 'Poo color', 'Green');
    pickFrom(tree, 'Select poo consistency', 'Runny');
    act(() => tree.root.findByType(Switch).props.onValueChange(true));
    act(() => tree.root.findByType(TextInput).props.onChangeText('after bath'));

    act(() => saveButton(tree).props.onPress());

    expect(onSave).toHaveBeenCalledWith({
      kind: 'mixed', pee_size: 'medium', poo_size: 'little', color: 'green', consistency: 'runny', rash: true, notes: 'after bath',
    });
  });

  it('the note box has a fixed height, so long notes never make the card taller', () => {
    const tree = render();
    const note = tree.root.findByType(TextInput);
    act(() => note.props.onChangeText('line one\nline two\nline three\nline four'));
    const style = tree.root.findByType(TextInput).props.style;
    expect(typeof style.height).toBe('number');
    expect(style.minHeight).toBeUndefined();
    expect(style.maxHeight).toBeUndefined();
  });
});
