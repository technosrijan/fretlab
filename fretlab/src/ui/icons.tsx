
/** Custom icons: 24px grid, 1.75px stroke, round caps and joins. No icon fonts. */
const P: Record<string, string> = {
  today: 'M4 6H20 M4 12H13 M4 18H9 M15 17A3 3 0 1 0 21 17A3 3 0 1 0 15 17 M21 17V10',
  lab: 'M6 5H18A2 2 0 0 1 18 9H6A2 2 0 0 1 6 5Z M6 11H18A2 2 0 0 1 18 15H6A2 2 0 0 1 6 11Z M6 17H13A2 2 0 0 1 13 21H6A2 2 0 0 1 6 17Z',
  neck: 'M7 3V21 M12 3V21 M17 3V21 M4 8H20 M4 13H20 M4 18H20',
  ear: 'M8 10A4 4 0 1 1 16 10C16 13 13 13.5 13 16A2.5 2.5 0 0 1 8 16 M5.5 10A6.5 6.5 0 0 1 18.5 10',
  play: 'M7 4L19 12L7 20Z',
  stop: 'M6 6H18V18H6Z',
  loop: 'M4 9H17L14 5 M20 15H7L10 19 M17 9V13 M7 15V11',
  drone: 'M2 12C5 4 8 4 12 12C16 20 19 20 22 12',
  mic: 'M9 3H15V12C15 14 13.5 15 12 15C10.5 15 9 14 9 12Z M5 11C5 15 8 18 12 18C16 18 19 15 19 11 M12 18V22',
  metronome: 'M8 21L11 3H13L16 21Z M12 17L17 6 M6 21H18',
  plus: 'M12 5V19 M5 12H19',
  minus: 'M5 12H19',
  close: 'M6 6L18 18 M18 6L6 18',
  chevron: 'M9 5L16 12L9 19',
  back: 'M15 5L8 12L15 19',
  export: 'M12 3V15 M7 8L12 3L17 8 M5 14V21H19V14',
  settings: 'M4 8H20 M4 16H20 M9 5V11 M15 13V19',
  check: 'M5 12L10 17L19 7',
  cross: 'M6 6L18 18 M18 6L6 18',
  lock: 'M6 11H18V21H6Z M9 11V7C9 5 10.5 4 12 4C13.5 4 15 5 15 7V11',
};
export type IconName = keyof typeof P;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}
