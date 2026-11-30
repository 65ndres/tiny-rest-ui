import { isNightSleepStart, timerKindLabel } from '@/app/utils/timerKindLabel';

const at = (hours: number, minutes = 0) => new Date(2026, 10, 30, hours, minutes);
const window = { startMinutes: 7 * 60, endMinutes: 20 * 60 };

describe('timerKindLabel', () => {
  it('calls sleep inside the day window napping, like Home', () => {
    expect(timerKindLabel('sleeping', at(13), window)).toBe('napping');
    expect(timerKindLabel('sleeping', at(7), window)).toBe('napping');
  });

  it('calls sleep outside the day window sleeping', () => {
    expect(timerKindLabel('sleeping', at(20), window)).toBe('sleeping');
    expect(timerKindLabel('sleeping', at(6, 59), window)).toBe('sleeping');
    expect(isNightSleepStart(at(23), window)).toBe(true);
  });

  it('names each feeding timer', () => {
    expect(timerKindLabel('nursing_left', at(13), window)).toBe('nursing left');
    expect(timerKindLabel('nursing_right', at(13), window)).toBe('nursing right');
    expect(timerKindLabel('bottle', at(13), window)).toBe('bottle feeding');
  });
});
