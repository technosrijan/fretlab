import { Icon } from '../ui/icons';
import { TABS, tab } from './router';
export function TabBar() {
  return (
    <nav class="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <button class="tab" aria-current={tab.value === t.id ? 'page' : undefined} onClick={() => (tab.value = t.id)}>
          <Icon name={t.id} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
