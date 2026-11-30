import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Alert, Pressable, Switch, TextInput, View } from 'react-native';
import { Text } from '@/components/ui/text';
import {
  GLASS_ACCENT,
  GLASS_INSET_FILL,
  GLASS_TEXT,
  GLASS_TEXT_MUTED,
  layout,
  timerSectionLabelClassName,
  timerSectionLabelStyle,
} from '@/app/constants/screenLayout';
import FeedingSegmentTabs from '@/app/sharedComponents/feeding/FeedingSegmentTabs';
import TimerOutlineButton from '@/app/sharedComponents/timer/TimerOutlineButton';
import TimerSettingRow from '@/app/sharedComponents/timer/TimerSettingRow';
import {
  DIAPER_COLORS,
  DIAPER_CONSISTENCIES,
  DIAPER_KINDS,
  DIAPER_SIZES,
  diaperHasPee,
  diaperHasPoo,
  type DiaperKind,
  type DiaperMetadata,
  type DiaperSize,
} from '@/app/utils/diapers';

type DiaperFormProps = {
  timeLabel: string;
  onPressTime: () => void;
  details: DiaperMetadata;
  onChange: (details: DiaperMetadata) => void;
  onSave: () => void;
  isSaving: boolean;
};

const SWATCH_HEIGHT = layout.space36 + layout.space4;
/** Same softness as the card's corners, scaled to the swatch. */
const SWATCH_RADIUS = layout.radius12;
const SWATCH_BORDER = 'rgba(244,239,250,0.25)';

/** Time, what was in the diaper, and optional details, then Save. */
const DiaperForm: React.FC<DiaperFormProps> = ({
  timeLabel,
  onPressTime,
  details,
  onChange,
  onSave,
  isSaving,
}) => {
  const kind = details.kind;
  const set = (patch: Partial<DiaperMetadata>) => onChange({ ...details, ...patch });
  const showPee = diaperHasPee(kind);
  const showPoo = diaperHasPoo(kind);

  // Same dropdown as Bottle's Type and Unit rows; "None" clears it (it's optional).
  const pickOption = <K extends 'pee_size' | 'poo_size' | 'consistency'>(
    title: string,
    options: { value: NonNullable<DiaperMetadata[K]>; label: string }[],
    field: K,
  ) => {
    Alert.alert(title, undefined, [
      ...options.map((option) => ({
        text: option.label,
        onPress: () => set({ [field]: option.value }),
      })),
      ...(details[field] ? [{ text: 'None', onPress: () => set({ [field]: undefined }) }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };
  const optionLabel = <T extends string>(options: { value: T; label: string }[], value?: T) =>
    options.find((option) => option.value === value)?.label ?? '';
  const sizeLabel = (size?: DiaperSize) => optionLabel(DIAPER_SIZES, size);

  return (
    <View className="w-full flex-1">
      {/* Same tabs as Add feeding; the time row sits under them on every tab. */}
      <FeedingSegmentTabs<DiaperKind>
        activeTab={kind ?? 'pee'}
        onChange={(next) => set({ kind: next })}
        tabs={DIAPER_KINDS.map((option) => ({
          id: option.value,
          label: option.label,
        }))}
      />
      <TimerSettingRow
        label="Time:"
        value={timeLabel}
        placeholder="Set time"
        onPress={onPressTime}
        accessibilityLabel="Select diaper time"
        isFirst
        size="lg"
      />

      {showPee || showPoo ? (
        <View
          className="border-t border-white/10"
          style={{ paddingTop: layout.space12, marginTop: layout.space4 }}
        >
          <Text className={timerSectionLabelClassName} style={timerSectionLabelStyle}>
            Optional details
          </Text>
          {showPee ? (
            <TimerSettingRow
              label="Pee flow:"
              value={sizeLabel(details.pee_size)}
              placeholder="Select"
              onPress={() => pickOption('Pee flow', DIAPER_SIZES, 'pee_size')}
              accessibilityLabel="Select pee flow"
              isFirst
              size="lg"
            />
          ) : null}
          {showPoo ? (
            <>
              <TimerSettingRow
                label="Poo amount:"
                value={sizeLabel(details.poo_size)}
                placeholder="Select"
                onPress={() => pickOption('Poo amount', DIAPER_SIZES, 'poo_size')}
                accessibilityLabel="Select poo amount"
                isFirst={!showPee}
                size="lg"
              />
              <TimerSettingRow
                label="Consistency:"
                value={optionLabel(DIAPER_CONSISTENCIES, details.consistency)}
                placeholder="Select"
                onPress={() => pickOption('Consistency', DIAPER_CONSISTENCIES, 'consistency')}
                accessibilityLabel="Select poo consistency"
                size="lg"
              />

              {/* Same label size as the rows above; soft-cornered swatches like the card. */}
              <View
                className="border-t border-white/10"
                style={{ paddingTop: layout.space12, paddingBottom: layout.space12 }}
              >
                <Text
                  className="text-white font-semibold"
                  style={{ fontSize: layout.fontXl, marginBottom: layout.space10 }}
                >
                  Color:
                </Text>
                <View
                  className="flex-row"
                  style={{ gap: layout.space8 }}
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Poo color"
                >
                  {DIAPER_COLORS.map((color) => {
                    const selected = details.color === color.value;
                    return (
                      <Pressable
                        key={color.value}
                        onPress={() => set({ color: selected ? undefined : color.value })}
                        accessibilityRole="radio"
                        accessibilityLabel={color.label}
                        accessibilityState={{ checked: selected }}
                        hitSlop={4}
                        className="flex-1 active:opacity-80"
                        style={{
                          height: SWATCH_HEIGHT,
                          padding: 3,
                          borderRadius: SWATCH_RADIUS + 3,
                          borderWidth: 2,
                          borderColor: selected ? GLASS_ACCENT : 'transparent',
                        }}
                      >
                        <View
                          style={{
                            flex: 1,
                            borderRadius: SWATCH_RADIUS,
                            backgroundColor: color.swatch,
                            borderWidth: 1,
                            borderColor: SWATCH_BORDER,
                          }}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </>
          ) : null}
        </View>
      ) : null}

      <>
        <View
          className="flex-row items-center justify-between border-t border-white/10"
          style={{ paddingVertical: layout.space8 }}
        >
          <View className="flex-row items-center" style={{ gap: layout.space12 }}>
            <MaterialCommunityIcons name="bandage" size={layout.icon2xl} color={GLASS_TEXT_MUTED} />
            <Text className="text-white font-semibold" style={{ fontSize: layout.fontLg }}>
              Diaper rash
            </Text>
          </View>
          <Switch
            value={Boolean(details.rash)}
            onValueChange={(rash) => set({ rash })}
            trackColor={{ false: GLASS_INSET_FILL, true: GLASS_ACCENT }}
            thumbColor={GLASS_TEXT}
            ios_backgroundColor={GLASS_INSET_FILL}
            accessibilityLabel="Diaper rash"
          />
        </View>

        <TextInput
          value={details.notes ?? ''}
          onChangeText={(notes) => set({ notes })}
          placeholder="Add a note (optional)"
          placeholderTextColor={GLASS_TEXT_MUTED}
          multiline
          maxLength={280}
          accessibilityLabel="Note"
          style={{
            color: GLASS_TEXT,
            fontSize: layout.fontBase,
            backgroundColor: GLASS_INSET_FILL,
            borderRadius: layout.radius12,
            paddingHorizontal: layout.space12,
            paddingTop: layout.space10,
            paddingBottom: layout.space10,
            // Fixed height: longer notes scroll inside, so the card never grows.
            height: layout.space36 + layout.space12,
            marginBottom: layout.space16,
          }}
        />
      </>

      <TimerOutlineButton
        label="Save"
        iconName="save-sharp"
        onPress={onSave}
        disabled={isSaving}
        isLoading={isSaving}
        variant="solid"
        size="xl"
        // Sits at the bottom of the card when the card is taller than this tab.
        style={{ marginTop: 'auto' }}
      />
    </View>
  );
};

export default DiaperForm;
