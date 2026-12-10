import { Header } from './Header';
import { TabBar } from './TabBar';
import { Toast } from './Toast';
import { TABS, tab } from './router';

export function App() {
  const title = TABS.find((t) => t.id === tab.value)!.label;
  return (
    <div class="shell">
      <Header title={title} />
      <main class="screen">
        <p class="caption">{title}</p>
      </main>
      <TabBar />
      <Toast />
    </div>
  );
}
