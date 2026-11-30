jest.mock('@expo/vector-icons', () => ({
  Ionicons: (props: { name: string }) => {
    const { Text } = require('react-native');
    return <Text testID="icon">{props.name}</Text>;
  },
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import TimerRadioRow from '@/app/sharedComponents/timer/TimerRadioRow';

type Side = 'left' | 'right';

const render = (props: Partial<React.ComponentProps<typeof TimerRadioRow<Side>>> = {}) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <TimerRadioRow<Side>
        label="Side:"
        accessibilityLabel="Nursing side"
        value="left"
        onChange={jest.fn()}
        options={[
          { value: 'left', label: 'Left' },
          { value: 'right', label: 'Right' },
        ]}
        {...props}
      />
    );
  });
  return tree;
};

const radios = (tree: ReactTestRenderer) =>
  tree.root.findAll(
    (node) => node.props.accessibilityRole === 'radio' && typeof node.props.onPress === 'function'
  );

const icons = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((node) => node.type === Text && node.props.testID === 'icon')
    .map((node) => node.props.children);

describe('TimerRadioRow', () => {
  it('is a radio group with one radio per option', () => {
    const tree = render();
    const group = tree.root.find((node) => node.props.accessibilityRole === 'radiogroup');
    expect(group.props.accessibilityLabel).toBe('Nursing side');
    expect(radios(tree).map((radio) => radio.props.accessibilityLabel)).toEqual(['Left', 'Right']);
  });

  it('marks only the chosen option as checked', () => {
    const tree = render({ value: 'right' });
    expect(radios(tree).map((radio) => radio.props.accessibilityState.checked)).toEqual([false, true]);
    expect(icons(tree)).toEqual(['radio-button-off', 'radio-button-on']);
  });

  it('reports the tapped option', () => {
    const onChange = jest.fn();
    const tree = render({ onChange });
    act(() => radios(tree)[1].props.onPress());
    expect(onChange).toHaveBeenCalledWith('right');
  });

  it('blocks changes while disabled', () => {
    const tree = render({ disabled: true });
    for (const radio of radios(tree)) {
      expect(radio.props.disabled).toBe(true);
      expect(radio.props.accessibilityState.disabled).toBe(true);
    }
  });

  it('shows a note under an option and reads it out', () => {
    const tree = render({
      options: [
        { value: 'left', label: 'Left', note: 'last' },
        { value: 'right', label: 'Right' },
      ],
    });
    expect(radios(tree)[0].props.accessibilityLabel).toBe('Left, last');
    expect(
      tree.root.findAll((node) => node.type === Text && node.props.children === 'last')
    ).toHaveLength(1);
  });
});
